/* Compras: el registro de facturas de compra de las hojas COMPRAS ALEX y COMPRAS-LEXSAN. Solo oficina.
   Dos pestañas, según el RUC que compra, y las mismas 20 columnas de la hoja, con su nombre y su orden.
   Cada línea es { id, b: "alex" | "lexsan", v: [20 valores] }. El historial del Excel es un solo documento que no se
   modifica; lo nuevo y lo editado va aparte y lo reemplaza por id, igual que en Seguimiento. */
const rcBooks = { alex: "Alex Neyra", lexsan: "LEXSAN Radiadores" };
const rcLexsanRuc = "20614867443";
const rcColumns = ["FECHA DE EMISION", "FACTURA", "GUI R", "N.CREDITO", "FACTURA DE TRANSPORTES", "EMPRESA", "COD", "ARTICULO", "CANT", "P.UNITARIO", "SUB TOTAL", "1.18", "IGV 18%", "TOTAL", "IMPORTE TOTAL", "ESTADO", "F.PAGO", "M.PAGO", "COD OPERACIÓN", "OBSERVACION"];
const rcAt = Object.fromEntries(rcColumns.map((c, i) => [c, i]));
const rcDates = new Set(["FECHA DE EMISION", "F.PAGO"]), rcLong = new Set(["ARTICULO", "OBSERVACION"]);
const rcAmounts = new Set(["P.UNITARIO", "SUB TOTAL", "1.18", "IGV 18%", "TOTAL", "IMPORTE TOTAL"]);
const rcHead = ["FECHA DE EMISION", "FACTURA", "GUI R", "N.CREDITO", "FACTURA DE TRANSPORTES", "EMPRESA"], rcPay = ["ESTADO", "F.PAGO", "M.PAGO", "COD OPERACIÓN"];
const rcLocalKey = "lexsan_compras_local", rcLocalHistory = "lexsan_compras_historial";
const rc = { active: false, book: "lexsan", search: "", month: "", due: false, limit: 100, history: null, edited: new Map(), revisions: new Map(), rows: [], draft: null, busy: false, reading: false, watching: null, loading: null };
const rcGet = (x, column) => x.v[rcAt[column]] ?? "";
const rcIsDate = s => /^\d{4}-\d\d-\d\d$/.test(s);
const rcOwes = x => /^(P\.? ?PAG|PENDIENTE|REVISAR|FALTA)/.test(rcGet(x, "ESTADO"));
const rcRound = (n, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;
const rcNumber = text => { const s = String(text).replace(/S\/\.?|\s|,(?=\d{3}(\D|$))/g, "").replace(",", "."); return s === "" ? "" : /^-?\d*\.?\d+$/.test(s) ? rcRound(Number(s), 6) : NaN; };
/* Las filas de solo un monto son sumas que la hoja llevaba al pie: se ven, pero no se vuelven a sumar. */
const rcTotal = x => (rcGet(x, "ARTICULO") || rcGet(x, "FACTURA")) && typeof rcGet(x, "TOTAL") === "number" ? rcGet(x, "TOTAL") : 0;
/* Los mismos cálculos de la hoja: el precio ya incluye IGV; «1.18» es la base sin IGV. */
const rcAmountsOf = (qty, price) => { const sub = typeof qty === "number" && typeof price === "number" ? qty * price : ""; return sub === "" ? ["", "", "", ""] : [rcRound(sub), rcRound(sub / 1.18), rcRound(sub - rcRound(sub / 1.18)), rcRound(sub)]; };

/* ---------- Datos ---------- */
function rcWatch() {
  return rc.watching ||= (async () => {
    if (LexStore.mode === "local") for (const x of JSON.parse(localStorage.getItem(rcLocalKey) || "[]")) rc.edited.set(x.id, x);
    else await new Promise((resolve, reject) => {
      LexStore.adapter.watchPurchases(list => {
        for (const { payload, revision } of list) if (revision > (rc.revisions.get(payload.id) || 0)) { rc.edited.set(payload.id, payload); rc.revisions.set(payload.id, revision); }
        rcMerge(); resolve();
        if (rc.active && !rc.draft && !rc.busy) rcList();
      }, reject);
    });
  })().catch(error => { rc.watching = null; throw error; });
}
function rcLoad() {
  return rc.loading ||= (async () => {
    const [history] = await Promise.all([LexStore.mode === "local" ? JSON.parse(localStorage.getItem(rcLocalHistory) || "null") : LexStore.adapter.purchaseHistory(), rcWatch(), provLoad().catch(error => console.error(error))]);
    rc.history = history?.records || null; rcMerge();
  })().catch(error => { rc.loading = null; throw error; });
}
/* De la más reciente a la más antigua, con las líneas de una factura juntas y en su orden.
   Una línea sin fecha, o con fecha futura por error, queda junto a la anterior de la hoja. */
function rcMerge() {
  const limit = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), valid = f => rcIsDate(f) && f <= limit, all = [], known = new Set();
  const last = {};
  (rc.history || []).forEach((old, i) => {
    const x = rc.edited.get(old.id) || old, f = valid(rcGet(x, "FECHA DE EMISION")) ? rcGet(x, "FECHA DE EMISION") : ""; known.add(x.id);
    last[x.b] = f || last[x.b] || ""; all.push({ x, key: last[x.b], at: "", n: i });
  });
  for (const x of rc.edited.values()) if (!known.has(x.id)) all.push({ x, key: valid(rcGet(x, "FECHA DE EMISION")) ? rcGet(x, "FECHA DE EMISION") : String(x.at).slice(0, 10), at: x.at || "", n: x.n || 0 });
  all.sort((a, b) => b.key.localeCompare(a.key) || b.at.localeCompare(a.at) || a.n - b.n);
  rc.rows = all.map(r => r.x); rc.finder = new Map(all.map(r => [r.x.id, { month: r.key.slice(0, 7), text: segFold(r.x.v.join(" ")) }]));
}
async function rcStore(list) {
  if (LexStore.mode === "local") localStorage.setItem(rcLocalKey, JSON.stringify([...new Map([...rc.edited, ...list.map(x => [x.id, x])]).values()]));
  else {
    const sent = list.map(payload => ({ payload, revision: rc.revisions.get(payload.id) || 0 }));
    await LexStore.adapter.savePurchases(sent);
    for (const { payload, revision } of sent) rc.revisions.set(payload.id, Math.max(rc.revisions.get(payload.id) || 0, revision + 1));
  }
  for (const x of list) rc.edited.set(x.id, x);
  rcMerge();
}
/* Carga única del historial del Excel (archivo privado, fuera del repositorio). */
async function rcImport(file) {
  if (!file || rc.busy) return;
  const status = document.getElementById("rc-import"); rc.busy = true;
  try {
    const data = JSON.parse(await file.text());
    if (data.tipo !== "lexsan-compras" || !Array.isArray(data.records) || data.records.some(x => !rcBooks[x.b] || x.v?.length !== rcColumns.length)) throw Error("Ese archivo no es el historial de compras.");
    status.textContent = "Cargando…";
    if (LexStore.mode === "local") localStorage.setItem(rcLocalHistory, JSON.stringify(data)); else await LexStore.adapter.savePurchaseHistory(data);
    rc.loading = null; rc.busy = false; await rcLoad(); toast(`${provCount(data.records.length, "línea cargada", "líneas cargadas")}.`); rcRender();
  } catch (error) { console.error(error); status.textContent = error instanceof SyntaxError ? "Ese archivo no es el historial de compras." : error.code ? "Firebase no permitió cargar el historial." : error.message; }
  finally { rc.busy = false; }
}

/* ---------- Lista ---------- */
function rcGo() {
  if (!invCanEdit() || inv.busy || inv.photoBusy || rc.busy) return;
  if (rc.active) return rcBack();
  if (invDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?")) return;
  if (!compraLeave() || !provLeave() || !segLeave()) return;
  czLeave(); inv.draft = null; inv.active = false; cz.view = "home"; cz.id = null; modal = null; rc.active = true;
  rcRender();
}
/* Al pasar a otra sección. Devuelve false si se decide seguir en la ficha. */
function rcLeave() {
  if (rc.busy || (rcDirty() && !confirm("¿Salir sin guardar la compra?"))) return false;
  rc.active = false; rcClear(); return true;
}
function rcClear() { if (rc.draft?.preview) URL.revokeObjectURL(rc.draft.preview); rc.draft = null; }
function rcBack() {
  if (rc.busy || (rcDirty() && !confirm("¿Salir sin guardar la compra?"))) return;
  rcClear(); rcRender();
}
async function rcRender() {
  invNavigation();
  const page = document.getElementById("page"), shell = html => { page.innerHTML = `<section class="inv seg rc">${html}</section>`; };
  if (!rc.loading) shell("<h1>Compras</h1><p>Cargando compras…</p>");
  try { await rcLoad(); } catch (error) {
    console.error(error);
    if (rc.active) shell('<h1>Compras</h1><p class="inv-error" role="alert">No se pudieron cargar las compras. Revisa la conexión.</p><button class="button" onclick="rcRender()">Reintentar</button>');
    return;
  }
  if (!rc.active || rc.draft) return;
  shell(`<div class="inv-head"><div><h1>Compras</h1><p id="rc-count"></p></div><div class="seg-headbuttons"><button class="button outline" onclick="rcExcel()">Descargar Excel</button><button class="button" onclick="rcEdit()">Registrar compra</button></div></div>
    <div class="cz-tabs" role="tablist" id="rc-tabs"></div>
    ${rc.history ? "" : '<div class="inv-panel"><h2>Falta cargar el historial</h2><p>Carga una sola vez las compras de tu Excel (archivo compras-historial.json).</p><label class="button">Cargar historial<input type="file" accept=".json,application/json" hidden onchange="rcImport(this.files[0])"></label><p id="rc-import" role="status"></p></div>'}
    <div class="seg-filters"><div class="seg-row"><input id="rc-search" class="seg-find" aria-label="Buscar en compras" placeholder="Buscar factura, empresa, artículo o cualquier dato" value="${esc(rc.search)}" oninput="rcFilter('search',this.value)"><select id="rc-month" aria-label="Mes" onchange="rcFilter('month',this.value)"></select><label><input type="checkbox" id="rc-due" ${rc.due ? "checked" : ""} onchange="rcFilter('due',this.checked)"> Solo por pagar</label></div></div><div id="rc-list"></div>`);
  rcList();
}
function rcFilter(key, value) { rc[key] = value; rc.limit = 100; rcList(); }
const rcMonthName = m => m ? segMonths[Number(m.slice(5)) - 1] + " " + m.slice(0, 4) : "Sin fecha";
const rcShow = (x, c) => { const v = rcGet(x, c); return rcDates.has(c) && rcIsDate(v) ? czDate(v) : rcAmounts.has(c) && typeof v === "number" ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: c === "P.UNITARIO" ? 4 : 2 }) : v; };
const rcTitle = (c, book = rc.book) => c === "COD OPERACIÓN" && book === "lexsan" ? "NO.OPE" : c;
function rcList() {
  const list = document.getElementById("rc-list"); if (!list) return;
  document.getElementById("rc-tabs").innerHTML = Object.entries(rcBooks).map(([b, name]) => `<button role="tab" aria-selected="${rc.book === b}" class="${rc.book === b ? "on" : ""}" onclick="rc.month='';rcFilter('book','${b}')">${name} <small>${rc.rows.filter(x => x.b === b).length}</small></button>`).join("");
  const words = segFold(rc.search).split(/\s+/).filter(Boolean), month = x => rc.finder.get(x.id).month, mine = rc.rows.filter(x => x.b === rc.book);
  document.getElementById("rc-month").innerHTML = '<option value="">Todos los meses</option>' + [...new Set(mine.map(month))].map(m => `<option value="${m}" ${m === rc.month && m ? "selected" : ""}>${rcMonthName(m)}</option>`).join("");
  const rows = mine.filter(x => (!rc.month || month(x) === rc.month) && (!rc.due || rcOwes(x)) && words.every(w => rc.finder.get(x.id).text.includes(w))), shown = rows.slice(0, rc.limit);
  rc.shown = rows;
  document.getElementById("rc-count").textContent = `${provCount(rows.length, "línea", "líneas")} · ${czMoney(rows.reduce((sum, x) => sum + rcTotal(x), 0))}` + (LexStore.mode === "local" ? " · Prueba local en este navegador" : "");
  const kind = c => c === "EMPRESA" ? "seg-company" : rcLong.has(c) ? "seg-long" : rcAmounts.has(c) || c === "CANT" ? "num" : ""; let last = null;
  const cell = (x, c) => { const text = esc(rcShow(x, c)); return `<td class="${kind(c)}">${c === "ESTADO" && text ? `<span class="seg-state ${rcOwes(x) ? "due" : /^CAN/.test(rcGet(x, c)) ? "paid" : ""}">${text}</span>` : rcLong.has(c) && text ? `<div title="${text}">${text}</div>` : text}</td>`; };
  const left = list.querySelector(".seg-table")?.scrollLeft || 0;
  list.innerHTML = rows.length ? `<div class="seg-table" tabindex="0" aria-label="Compras"><table><thead><tr>${rcColumns.map(c => `<th class="${kind(c)}" ${c === "1.18" ? 'title="Base sin IGV"' : ""}>${esc(rcTitle(c))}</th>`).join("")}</tr></thead><tbody>${shown.map(x => { const m = month(x), head = m === last ? "" : `<tr class="seg-month"><th colspan="${rcColumns.length}"><span>${rcMonthName(m)}</span></th></tr>`; last = m; return `${head}<tr class="seg-item" onclick="rcEdit('${esc(x.id)}')">${rcColumns.map(c => cell(x, c)).join("")}</tr>`; }).join("")}</tbody></table></div>${rows.length > shown.length ? `<button class="button outline seg-more" onclick="rc.limit+=200;rcList()">Ver más (${(rows.length - shown.length).toLocaleString("en-US")})</button>` : ""}`
    : '<p class="cz-empty">No hay compras con esos filtros.</p>';
  const table = list.querySelector(".seg-table"); if (table) table.scrollLeft = left;
}
function rcExcel() {
  if (!rc.shown?.length) return toast("No hay compras para descargar.");
  const columns = rcColumns.map(c => rcTitle(c)), name = `Compras ${rcBooks[rc.book]} ${rc.month ? rcMonthName(rc.month) + " " : ""}${iso()}.xlsx`;
  pdfDownload(new Blob([segXlsx(rc.shown, { columns, dates: rcDates, amounts: rcAmounts, long: rcLong, name: "Compras" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name);
  toast(`Excel descargado con ${provCount(rc.shown.length, "línea", "líneas")}.`);
}

/* ---------- Ficha: una factura nueva con sus líneas, o una línea ya registrada ---------- */
const rcRef = x => provRef(rcGet(x, "FACTURA")), rcSame = x => !/\d/.test(rcRef(x)) ? [x] : rc.rows.filter(r => r.b === x.b && rcRef(r) === rcRef(x) && provKey(rcGet(r, "EMPRESA")) === provKey(rcGet(x, "EMPRESA")));
const rcInput = c => document.getElementById("rc-" + rcAt[c]);
const rcCell = (id, field) => document.getElementById(`rc-${field}-${id}`);
const rcNewLine = (values = {}) => ({ key: (rc.seq = (rc.seq || 0) + 1), ...values });
const rcState = () => [...document.querySelectorAll(".rc-form input:not([type=file]), .rc-form select")].map(e => e.type === "checkbox" || e.type === "radio" ? e.checked : e.value).join("\u0001");
const rcDirty = () => !!rc.draft && !!document.querySelector(".rc-form") && (!!rc.draft.file || rcState() !== rc.draft.start);
function rcEdit(id) {
  const old = id && rc.rows.find(x => x.id === id); if (id && !old) return;
  const x = old || { b: rc.book, v: rcColumns.map(c => c === "FECHA DE EMISION" ? iso() : c === "ESTADO" ? "P.PAGO" : "") }, same = old ? rcSame(old).length : 0;
  rc.draft = { old, x, lines: [rcNewLine({ cod: rcGet(x, "COD"), articulo: rcGet(x, "ARTICULO"), cant: old ? rcGet(x, "CANT") : 1, precio: rcGet(x, "P.UNITARIO") })], file: null, preview: "", ruc: x.ruc || "", total: 0, auto: "" };
  const options = { EMPRESA: [...new Set([...[...prov.rows.values()].map(p => p.name), ...rc.rows.map(r => rcGet(r, "EMPRESA"))])].filter(Boolean), ESTADO: ["CANCELADO", "P.PAGO"], "M.PAGO": ["EFECTIVO", "YAPE", "TRANSFERENCIA", "TARJETA"] };
  const field = c => {
    const i = rcAt[c], value = rcGet(x, c), attrs = `id="rc-${i}" ${c === "ESTADO" ? 'onchange="rcPaid()"' : c === "EMPRESA" ? "required" : ""}`;
    return `<label class="${c === "EMPRESA" || c === "OBSERVACION" ? "seg-wide" : ""}">${esc(rcTitle(c, x.b))}${rcDates.has(c) && (value === "" || rcIsDate(value)) ? `<input type="date" ${attrs} value="${esc(value)}">` : `<input ${attrs} ${c === "IMPORTE TOTAL" ? 'inputmode="decimal"' : ""} ${options[c] ? `list="rc-list-${i}" autocomplete="off"` : ""} value="${esc(value)}">`}${options[c] ? `<datalist id="rc-list-${i}">${options[c].map(o => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : ""}</label>`;
  };
  document.getElementById("page").innerHTML = `<section class="inv seg rc"><div class="inv-head"><div><h1>${old ? "Línea de compra" : "Registrar compra"}</h1>${old ? "" : "<p>Adjunta la factura y el portal llena los campos. Revísalos antes de guardar.</p>"}</div><button class="button outline" onclick="rcBack()">Volver</button></div>
  <form class="inv-form seg-form rc-form" autocomplete="off" onsubmit="event.preventDefault();rcSave()">
    ${old ? "" : `<div class="rc-attach"><label class="button outline">Tomar foto<input type="file" accept="image/*" capture="environment" hidden onchange="rcRead(this)"></label><label class="button">Elegir foto o PDF de la factura<input type="file" id="rc-file" accept="image/*,.pdf,application/pdf" hidden onchange="rcRead(this)"></label></div>`}
    <p id="rc-status" role="status"></p><div id="rc-doc">${x.doc ? `<img data-inv-image="${esc(x.doc)}" alt="Comprobante" onclick="window.open(this.src)">` : ""}</div>
    <fieldset class="rc-book"><legend>Compra a nombre de</legend>${Object.entries(rcBooks).map(([b, name]) => `<label><input type="radio" name="rc-book" value="${b}" ${x.b === b ? "checked" : ""} ${old ? "disabled" : ""}> ${name}</label>`).join("")}</fieldset>
    <div class="inv-fields">${rcHead.map(field).join("")}</div>
    <div class="rc-lines"><table><thead><tr>${["COD", "ARTICULO", "CANT", "P.UNITARIO", "SUB TOTAL", "1.18", "IGV 18%", "TOTAL"].map(c => `<th>${c}</th>`).join("")}<th></th></tr></thead><tbody id="rc-lines"></tbody></table></div>
    ${old ? "" : '<button type="button" class="button outline" onclick="rcAdd()">＋ Agregar línea</button>'}<p id="rc-sum" role="status"></p>
    <div class="inv-fields">${["IMPORTE TOTAL", ...rcPay, "OBSERVACION"].map(field).join("")}</div>
    ${same > 1 ? `<label class="rc-all"><input type="checkbox" id="rc-all" checked> Si cambio el pago, aplicarlo a las ${same} líneas de esta factura</label>` : ""}
    <div class="inv-actions"><button class="button" id="rc-save">Guardar</button></div><p id="rc-error" class="inv-error" role="alert"></p>
  </form></section>`;
  rcLines(); rc.draft.start = rcState(); invLoadImages(); window.scrollTo(0, 0);
}
/* Redibuja las líneas conservando lo escrito. */
function rcKeep() { for (const l of rc.draft.lines) for (const f of ["cod", "articulo", "cant", "precio"]) { const box = rcCell(l.key, f); if (box) l[f] = box.value; } }
function rcLines() {
  document.getElementById("rc-lines").innerHTML = rc.draft.lines.map(l => `<tr>${[["cod", "COD"], ["articulo", "ARTICULO"], ["cant", "CANT"], ["precio", "P.UNITARIO"]].map(([f, c]) => `<td data-label="${c}"><input id="rc-${f}-${l.key}" aria-label="${c}" ${f === "cant" || f === "precio" ? 'inputmode="decimal" oninput="rcCalc()"' : ""} value="${esc(l[f] ?? "")}"></td>`).join("")}${["SUB TOTAL", "1.18", "IGV 18%", "TOTAL"].map((c, i) => `<td class="num" data-label="${c}" id="rc-calc${i}-${l.key}"></td>`).join("")}<td>${rc.draft.lines.length > 1 ? `<button type="button" class="cz-x" aria-label="Quitar línea" onclick="rcDrop(${l.key})">✕</button>` : ""}</td></tr>`).join("");
  rcCalc();
}
function rcAdd() { rcKeep(); rc.draft.lines.push(rcNewLine({ cant: 1 })); rcLines(); rcCell(rc.draft.lines.at(-1).key, "articulo").focus(); }
function rcDrop(key) { rcKeep(); rc.draft.lines = rc.draft.lines.filter(l => l.key !== key); rcLines(); }
/* Una línea del Excel conserva sus montos mientras no cambien la cantidad ni el precio. */
function rcLineAmounts(l) {
  const { old } = rc.draft, qty = rcCell(l.key, "cant").value, price = rcCell(l.key, "precio").value;
  if (old && qty === String(rcGet(old, "CANT")) && price === String(rcGet(old, "P.UNITARIO"))) return old.v.slice(rcAt["SUB TOTAL"], rcAt.TOTAL + 1);
  return rcAmountsOf(rcNumber(qty), rcNumber(price));
}
function rcCalc() {
  let sum = 0;
  for (const l of rc.draft.lines) rcLineAmounts(l).forEach((n, i) => { rcCell(l.key, "calc" + i).textContent = typeof n === "number" ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n; if (i === 3 && typeof n === "number") sum += n; });
  sum = rcRound(sum); if (rc.draft.old) return;
  // El importe se llena solo, salvo que se haya escrito otro a mano.
  const box = rcInput("IMPORTE TOTAL"), printed = rc.draft.total;
  if (!box.value || box.value === rc.draft.auto) box.value = rc.draft.auto = sum || printed ? String(printed || sum) : "";
  const total = rcNumber(box.value), off = printed && Math.abs(sum - printed) > Math.max(.1, rc.draft.lines.length * .02);
  const note = document.getElementById("rc-sum"); note.classList.toggle("inv-error", !!off);
  note.textContent = off ? `Las líneas suman ${czMoney(sum)}, pero la factura dice ${czMoney(printed)}. Revisa cantidades y precios (con IGV).` : sum ? `Las líneas suman ${czMoney(sum)} con IGV${typeof total === "number" && printed ? ", igual que la factura" : ""}.` : "";
}
function rcPaid() { if (/^CAN/i.test(rcInput("ESTADO").value.trim()) && !rcInput("F.PAGO").value) rcInput("F.PAGO").value = iso(); }

/* ---------- Lectura de la factura: QR de SUNAT y lector con IA ---------- */
async function rcRead(input) {
  const file = input.files?.[0]; input.value = ""; if (!file || rc.reading || rc.busy) return;
  const draft = rc.draft, status = document.getElementById("rc-status"), save = document.getElementById("rc-save"); rc.reading = true; save.disabled = true;
  const here = () => rc.draft === draft;
  try {
    status.textContent = "Leyendo la factura…";
    const canvas = await compraCanvas(file), small = await compraShrink(canvas); if (!here()) return;
    if (draft.preview) URL.revokeObjectURL(draft.preview);
    draft.file = small; draft.preview = URL.createObjectURL(small); draft.total = 0;
    document.getElementById("rc-doc").innerHTML = `<img src="${draft.preview}" alt="Comprobante" onclick="window.open(this.src)">`;
    const text = await compraDecode(canvas) || "", qr = compraQR(text); let data = null, failed = "";
    try { data = await compraLeerIA(await compraShrink(canvas, 2200, 900000)); } catch (error) { console.error(error); failed = error.message; }
    if (!here()) return;
    // El QR es exacto: manda sobre lo leído de la imagen.
    const buyer = String(text).split("|").map(s => s.trim()).slice(6).find(s => /^\d{11}$/.test(s) && s !== qr?.ruc) || data?.comprador || "";
    rcFill({ ...data, ruc: qr?.ruc || data?.ruc || "", numero: qr?.numero || data?.numero || "", fecha: qr?.fecha || data?.fecha || "", total: Number(qr?.total) || data?.total || 0, comprador: buyer });
    const book = rcBookOf(buyer), who = book ? ` Va en ${rcBooks[book]}.` : buyer ? ` Ojo: está a nombre del RUC ${buyer}, que no es LEXSAN. Revisa a quién corresponde.` : " No se leyó a nombre de quién está: elígelo.";
    status.textContent = data ? `Factura leída.${who} Revisa los campos antes de guardar.` : qr ? `Se leyó el QR de SUNAT.${who} Escribe los artículos${failed ? ` (${failed})` : ""}.` : `No se pudo leer la factura${failed ? ` (${failed})` : ""}. Llena los campos a mano; la imagen igual se guarda.`;
  } catch (error) { console.error(error); if (here()) status.textContent = error.message || "No se pudo leer el archivo."; }
  finally { rc.reading = false; if (here()) save.disabled = false; }
}
/* LEXSAN compra con su RUC 20; Alex Neyra, con su RUC 10 de persona natural. */
const rcBookOf = ruc => ruc === rcLexsanRuc ? "lexsan" : /^10\d{9}$/.test(ruc) ? "alex" : "";
function rcFill(d) {
  const draft = rc.draft, set = (c, value) => { if (value) rcInput(c).value = value; };
  const known = [...prov.rows.values()].find(p => (d.ruc && p.ruc === d.ruc) || (d.proveedor && [p.name, ...(p.aka || [])].some(n => provKey(n) === provKey(d.proveedor)))) || null;
  const before = rc.rows.find(x => d.ruc && x.ruc === d.ruc);
  draft.ruc = d.ruc; draft.total = d.total;
  set("FECHA DE EMISION", d.fecha); set("FACTURA", d.numero); set("GUI R", d.guia); set("EMPRESA", known?.name || (before && rcGet(before, "EMPRESA")) || d.proveedor);
  const book = rcBookOf(d.comprador); if (book) document.querySelector(`[name=rc-book][value=${book}]`).checked = true;
  rcKeep();
  // No pisa las líneas que ya se escribieron.
  if (d.lineas?.length && !draft.lines.some(l => String(l.articulo || "").trim())) draft.lines = rcReadLines(d.lineas, d.total).map(rcNewLine);
  rcLines();
}
/* La hoja lleva el precio unitario con IGV. Si la factura imprime los importes sin IGV, se le suma para que cuadre con el total. */
function rcReadLines(lines, total) {
  const rows = lines.map(l => { const cant = l.cantidadExacta || l.cantidad || 1, amount = l.importe || (l.precio || 0) * cant; return { cod: l.codigo || "", articulo: String(l.descripcion || "").toUpperCase(), cant, amount }; });
  const sum = rows.reduce((n, r) => n + r.amount, 0), net = sum && total && Math.abs(sum * 1.18 - total) <= Math.max(.1, total * .005);
  return rows.map(({ amount, ...r }) => ({ ...r, precio: amount ? rcRound(amount * (net ? 1.18 : 1) / r.cant, 4) : "" }));
}

/* ---------- Guardado ---------- */
async function rcSave() {
  if (rc.busy || rc.reading) return;
  const draft = rc.draft, { old } = draft, error = document.getElementById("rc-error"), button = document.getElementById("rc-save");
  error.textContent = "";
  try {
    const book = old ? old.b : document.querySelector("[name=rc-book]:checked").value;
    // Lo que no se tocó se guarda tal como estaba en la hoja.
    const read = c => {
      const text = rcInput(c).value; if (old && text === String(rcGet(old, c))) return rcGet(old, c);
      if (c !== "IMPORTE TOTAL") return rcDates.has(c) ? text : text.trim().toUpperCase();
      const n = rcNumber(text); if (Number.isNaN(n)) throw Error("Revisa el IMPORTE TOTAL."); return n;
    };
    const common = Object.fromEntries([...rcHead, "IMPORTE TOTAL", ...rcPay, "OBSERVACION"].map(c => [c, read(c)]));
    if (!common.EMPRESA) throw Error("Escribe la empresa a la que se compró.");
    if (!old && !common["FECHA DE EMISION"]) throw Error("Indica la fecha de emisión.");
    const at = new Date().toISOString(), used = draft.lines.filter(l => old || rcCell(l.key, "articulo").value.trim());
    if (!used.length) throw Error("Escribe al menos un artículo.");
    if (used.length > 60) throw Error("Registra como máximo 60 líneas por factura.");
    const records = used.map((l, n) => {
      const text = f => rcCell(l.key, f).value, keep = (f, c, value) => old && text(f) === String(rcGet(old, c)) ? rcGet(old, c) : value;
      const qty = keep("cant", "CANT", rcNumber(text("cant"))), price = keep("precio", "P.UNITARIO", rcNumber(text("precio")));
      if (Number.isNaN(qty) || Number.isNaN(price)) throw Error(`Revisa la cantidad y el precio de «${text("articulo")}».`);
      if (!old && (qty === "" || price === "")) throw Error(`Falta la cantidad o el precio de «${text("articulo")}».`);
      const [sub, base, igv, total] = rcLineAmounts(l);
      const values = { ...common, COD: keep("cod", "COD", text("cod").trim().toUpperCase()), ARTICULO: keep("articulo", "ARTICULO", text("articulo").trim().toUpperCase()), CANT: qty, "P.UNITARIO": price, "SUB TOTAL": sub, "1.18": base, "IGV 18%": igv, TOTAL: total };
      // Como en la hoja, el importe de la factura va solo en su primera línea.
      if (n) values["IMPORTE TOTAL"] = "";
      const v = rcColumns.map(c => values[c] ?? "");
      return old ? { ...old, v } : { id: "c" + crypto.randomUUID(), b: book, v, at, n, ...(draft.ruc ? { ruc: draft.ruc } : {}) };
    });
    if (!old && /\d/.test(rcRef(records[0]))) {
      const twin = rc.rows.find(x => rcRef(x) === rcRef(records[0]) && (provKey(rcGet(x, "EMPRESA")) === provKey(common.EMPRESA) || (draft.ruc && x.ruc === draft.ruc)));
      if (twin && !confirm(`La factura ${common.FACTURA} de ${common.EMPRESA} ya está registrada en ${rcBooks[twin.b]}. ¿Guardarla otra vez?`)) return;
    }
    // El pago cambiado pasa a las demás líneas de la misma factura.
    const paid = old ? rcPay.filter(c => common[c] !== rcGet(old, c)) : [];
    if (paid.length && document.getElementById("rc-all")?.checked) for (const x of rcSame(old)) if (x.id !== old.id) records.push({ ...x, v: x.v.map((value, i) => paid.includes(rcColumns[i]) ? common[rcColumns[i]] : value) });
    rc.busy = true; button.disabled = true;
    if (draft.file) { draft.path ||= await invSavePhoto(draft.file); records.forEach(x => { x.doc = draft.path; }); }
    await rcStore(records);
    rcClear(); rc.busy = false;
    if (!old) Object.assign(rc, { book, search: "", month: "", due: false });
    toast(old ? "Compra guardada" : `Compra registrada en ${rcBooks[book]}: ${provCount(records.length, "línea", "líneas")}.`);
    if (rc.active) rcRender();
  } catch (e) { error.textContent = e.message; }
  finally { rc.busy = false; button.disabled = false; }
}

/* ---------- Proveedores: también muestra lo registrado aquí, con su precio ---------- */
const rcBaseProvLoad = provLoad;
provLoad = async function () { await Promise.all([rcBaseProvLoad(), rcWatch().catch(error => console.error(error))]); };
const rcBaseProvBuys = provBuys;
provBuys = function (x) {
  const names = new Set([x.name, ...(x.aka || [])].map(provKey)), known = new Set(x.buys.map(b => provRef(b.f)));
  const mine = [...rc.edited.values()].filter(r => r.at && (names.has(provKey(rcGet(r, "EMPRESA"))) || (x.ruc && r.ruc === x.ruc)) && !known.has(rcRef(r)))
    .map(r => ({ d: rcGet(r, "FECHA DE EMISION"), f: rcGet(r, "FACTURA"), a: rcGet(r, "ARTICULO"), q: rcGet(r, "CANT"), p: rcGet(r, "P.UNITARIO"), s: rcOwes(r) ? "Por pagar" : "Pagado", m: rcGet(r, "M.PAGO") }));
  const refs = new Set(mine.map(b => provRef(b.f)));
  return [...rcBaseProvBuys(x).filter(b => b.p || !refs.has(provRef(b.f))), ...mine].sort((a, b) => (b.d || "").localeCompare(a.d || ""));
};

/* ---------- Navegación ---------- */
const rcBaseNavigation = invNavigation;
invNavigation = function () {
  rcBaseNavigation();
  if (!invCanEdit()) return;
  const links = document.querySelector(".portal-nav-links"), icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6"/></svg>';
  if (rc.active) {
    links.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const brand = document.querySelector(".cz-brand span"); if (brand) brand.innerHTML = "<b>LEXSAN</b> Compras";
  }
  links.insertAdjacentHTML("beforeend", `<button aria-label="Compras" ${rc.active ? 'aria-current="page"' : ""} onclick="rcGo()">${icon}<span>Compras</span></button>`);
};
const rcBaseInv = invGo;
invGo = function (active) { if (rcLeave()) rcBaseInv(active); };
const rcBaseSeg = segGo;
segGo = function () { if (rcLeave()) rcBaseSeg(); };
const rcBaseProv = provGo;
provGo = function () { if (rcLeave()) rcBaseProv(); };
const rcBaseGo = go;
go = function (destination) { if (rcLeave()) rcBaseGo(destination); };
const rcBaseRender = render;
render = function () { if (rc.active) { if (!rc.draft && !rc.busy && !document.getElementById("rc-list")) rcRender(); } else rcBaseRender(); };
window.addEventListener("beforeunload", e => { if (rcDirty() || rc.busy) { e.preventDefault(); e.returnValue = ""; } });
if (LexSession.ready) invNavigation();
