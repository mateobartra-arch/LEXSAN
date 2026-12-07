/* Seguimiento de servicios: el registro de Excel por empresas, en una sola tabla.
   Conserva las 34 columnas con su nombre y su orden. Cada registro es { id, v: [34 valores] }:
   fechas AAAA-MM-DD, montos como número y lo demás como texto.
   El historial es un solo documento que no se modifica; lo nuevo y lo editado va aparte y lo reemplaza por id.
   Marcas del traslado: r = pago o taller por revisar, d = fecha dudosa. Se quitan al guardar la ficha. */
const segColumns = ["CUENTA", "FECHA EMISION", "EMPRESA", "RUC", "N° FACTURA", "PROFORMA / COTIZACION", "GUIA REMISION LEXSAN", "GUIA REMISION CLIENTE", "O.C. / O.S. / PEDIDO", "NOTA DE CREDITO", "CANT", "DESCRIPCION", "PLACA", "PLACA - DATO ORIGINAL NO ESTANDAR", "COD", "SUBTOTAL SIN IGV", "PRECIO", "TOTAL", "PRECIO CON DESCUENTO", "ESTADO", "FECHA ENVIO FACTURA", "FECHA PAGO", "MEDIO PAGO", "N° OPERACION", "RECEPCION", "CELULAR", "FECHA ENTREGA", "HORA ENTREGA", "ESTADO EQUIPO", "REF. TALLER", "COMISION", "RECOMENDACION", "OBSERVACIONES", "DATOS ADICIONALES"];
const segAt = Object.fromEntries(segColumns.map((c, i) => [c, i]));
const segDates = new Set(["FECHA EMISION", "FECHA ENVIO FACTURA", "FECHA PAGO", "FECHA ENTREGA"]);
const segAmounts = new Set(["SUBTOTAL SIN IGV", "PRECIO", "TOTAL", "PRECIO CON DESCUENTO", "COMISION"]);
const segLong = new Set(["DESCRIPCION", "RECOMENDACION", "OBSERVACIONES", "DATOS ADICIONALES"]);
const segSuggest = new Set(["CUENTA", "EMPRESA", "ESTADO", "MEDIO PAGO", "ESTADO EQUIPO", "REF. TALLER"]);
// Hojas generales del Excel: no son de una sola empresa.
const segGeneral = /^(INGRESOS?(-LEXSAN)?|VENTA .*|CLIENTES OTROS)$/;
const segTabs = { all: "Todos", shop: "En taller", due: "Por cobrar", review: "Por revisar" };
const seg = { active: false, tab: "all", account: "", search: "", limit: 100, history: null, edited: new Map(), revisions: new Map(), rows: [], draft: null, busy: false, stop: null, loading: null, error: "" };
const segGet = (x, column) => x.v[segAt[column]] ?? "";
const segLetters = (x, column) => String(segGet(x, column)).toUpperCase().replace(/[^A-Z]/g, "");
const segOwes = x => /^(P\.? ?PAGO|PENDIENTE|VENCIDO)/.test(segGet(x, "ESTADO"));
const segInShop = x => !segGet(x, "FECHA ENTREGA") && (/TLR|TALLER|^ETL/.test(segLetters(x, "ESTADO EQUIPO")) || /^(ETL|ENT?TL)/.test(segLetters(x, "ESTADO")));
const segIn = { all: () => true, shop: x => !x.r && segInShop(x), due: x => !x.r && segOwes(x), review: x => !!x.r };
const segAmount = x => ["PRECIO CON DESCUENTO", "TOTAL", "PRECIO", "SUBTOTAL SIN IGV"].map(c => segGet(x, c)).find(n => typeof n === "number" && n > 0) || 0;
const segFold = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---------- Datos ---------- */
const segLocalKey = "lexsan_seguimiento_local";
function segLoad() {
  return seg.loading ||= (async () => {
    if (LexStore.mode === "local") {
      const response = await fetch("seguimiento-local.json").catch(() => null);
      seg.history = response?.ok ? (await response.json()).records : [];
      for (const x of JSON.parse(localStorage.getItem(segLocalKey) || "[]")) seg.edited.set(x.id, x);
    } else {
      seg.history = (await LexStore.adapter.serviceHistory())?.records || [];
      await new Promise((resolve, reject) => {
        seg.stop = LexStore.adapter.watchServices(list => {
          for (const { payload, revision } of list) if (revision > (seg.revisions.get(payload.id) || 0)) { seg.edited.set(payload.id, payload); seg.revisions.set(payload.id, revision); }
          segMerge(); resolve();
          if (seg.active && !seg.draft) segList();
        }, reject);
      });
    }
    segMerge();
  })().catch(error => { seg.loading = null; throw error; });
}
function segMerge() {
  const all = new Map((seg.history || []).map(x => [x.id, x]));
  for (const [id, x] of seg.edited) all.set(id, x);
  // Una fecha futura por error no debe quedar siempre primera.
  const limit = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), key = x => { const f = segGet(x, "FECHA EMISION"); return f > limit ? "" : f; };
  seg.rows = [...all.values()].sort((a, b) => key(b).localeCompare(key(a)) || String(b.at || b.id).localeCompare(String(a.at || a.id)));
  // Misma factura y RUC en hojas distintas: puede ser el mismo servicio anotado dos veces.
  const seen = new Map();
  seg.names = new Map(); // RUC → empresa, para las filas que solo tienen el RUC
  for (const x of seg.rows) {
    x.find = segFold(x.v.join(" ")); x.twice = false;
    if (segGet(x, "EMPRESA") && segGet(x, "RUC").length === 11 && !seg.names.has(segGet(x, "RUC"))) seg.names.set(segGet(x, "RUC"), segGet(x, "EMPRESA"));
    const invoice = String(segGet(x, "N° FACTURA")), ruc = segGet(x, "RUC");
    if (!/^[EFB]\w*-?\d/.test(invoice) || !ruc) continue;
    const k = invoice + "|" + ruc; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(x);
  }
  for (const list of seen.values()) if (new Set(list.map(x => segGet(x, "CUENTA"))).size > 1) list.forEach(x => { x.twice = true; });
}
async function segStore(x) {
  if (LexStore.mode === "local") {
    const next = new Map(seg.edited).set(x.id, x);
    localStorage.setItem(segLocalKey, JSON.stringify([...next.values()].map(({ find, twice, ...rest }) => rest)));
  } else seg.revisions.set(x.id, await LexStore.adapter.saveService(x, seg.draft.revision));
  seg.edited.set(x.id, x);
}

/* ---------- Tabla ---------- */
function segGo() {
  if (seg.active && !seg.draft) return;
  if (inv.busy || inv.photoBusy || seg.busy) return;
  if ((invDirty() || segDirty()) && !confirm("¿Salir de la ficha sin guardar los cambios?")) return;
  czLeave(); inv.draft = null; inv.active = false; seg.draft = null; seg.active = true; cz.view = "home"; cz.id = null; modal = null;
  segRender();
}
/* Al pasar a otra sección. Devuelve false si se decide seguir en la ficha. */
function segLeave() {
  if (seg.busy || (segDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return false;
  seg.active = false; seg.draft = null; return true;
}
async function segRender() {
  invNavigation();
  const page = document.getElementById("page");
  if (!seg.loading) page.innerHTML = '<section class="inv seg"><h1>Seguimiento</h1><p>Cargando registros…</p></section>';
  try { await segLoad(); } catch (error) {
    console.error(error);
    if (seg.active) page.innerHTML = '<section class="inv seg"><h1>Seguimiento</h1><p class="inv-error" role="alert">No se pudieron cargar los registros. Revisa la conexión.</p><button class="button" onclick="segRender()">Reintentar</button></section>';
    return;
  }
  if (!seg.active || seg.draft) return;
  const accounts = [...new Set(seg.rows.map(x => segGet(x, "CUENTA")))].filter(Boolean).sort((a, b) => a.localeCompare(b));
  page.innerHTML = `<section class="inv seg"><div class="inv-head"><div><h1>Seguimiento</h1><p id="seg-count"></p></div><button class="button" onclick="segEdit()">Registrar servicio</button></div>
    <div class="inv-tools"><input id="seg-search" aria-label="Buscar en seguimiento" placeholder="Buscar por empresa, placa, factura, cotización o cualquier dato" value="${esc(seg.search)}" oninput="seg.search=this.value;seg.limit=100;segList()"><select aria-label="Hoja o empresa" onchange="seg.account=this.value;seg.limit=100;segList()"><option value="">Todas las hojas</option>${accounts.map(a => `<option ${a === seg.account ? "selected" : ""}>${esc(a)}</option>`).join("")}</select></div>
    <div class="cz-tabs" role="tablist" id="seg-tabs"></div><div id="seg-list"></div></section>`;
  segList();
}
// Solo para mostrar: si la empresa está vacía, se usa su RUC, su hoja o quien lo recibió.
const segWho = x => seg.names.get(segGet(x, "RUC")) || (!segGeneral.test(segGet(x, "CUENTA")) && segGet(x, "CUENTA")) || segGet(x, "RECEPCION") || "Sin empresa";
const segShow = (x, column) => {
  const value = segGet(x, column);
  if (value === "") return "";
  if (segDates.has(column)) return /^\d{4}-\d\d-\d\d$/.test(value) ? czDate(value) : value;
  return segAmounts.has(column) && typeof value === "number" ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : value;
};
function segList() {
  const list = document.getElementById("seg-list"); if (!list) return;
  const words = segFold(seg.search).split(/\s+/).filter(Boolean);
  const found = seg.rows.filter(x => (!seg.account || segGet(x, "CUENTA") === seg.account) && words.every(w => x.find.includes(w)));
  document.getElementById("seg-tabs").innerHTML = Object.entries(segTabs).map(([id, label]) => `<button role="tab" aria-selected="${seg.tab === id}" class="${seg.tab === id ? "on" : ""}" onclick="seg.tab='${id}';seg.limit=100;segList()">${label} <small>${found.filter(segIn[id]).length}</small></button>`).join("");
  const rows = found.filter(segIn[seg.tab]), shown = rows.slice(0, seg.limit);
  document.getElementById("seg-count").textContent = `${rows.length.toLocaleString("en-US")} registros` + (seg.tab === "due" ? ` · ${czMoney(rows.reduce((sum, x) => sum + segAmount(x), 0))} según los montos anotados` : seg.tab === "review" ? " · pendientes antiguos del Excel: ábrelos, corrige el estado y guarda" : "");
  const left = list.querySelector(".seg-table")?.scrollLeft || 0;
  list.innerHTML = rows.length ? `<div class="seg-table" tabindex="0" aria-label="Registros"><table><thead><tr>${segColumns.map(c => `<th class="${segClass(c)}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${shown.map(x => `<tr onclick="segEdit('${esc(x.id)}')">${segColumns.map(c => {
    if (c === "EMPRESA") return `<td class="seg-company"><button class="${segGet(x, c) ? "" : "seg-guess"}">${esc(segGet(x, c) || segWho(x))}</button>${x.twice ? "<small>¿Repetido en otra hoja?</small>" : ""}${x.d ? "<small>Revisar fecha</small>" : ""}</td>`;
    const text = esc(segShow(x, c));
    return `<td class="${segClass(c)}">${c === "ESTADO" && text ? `<span class="seg-state ${segOwes(x) ? "due" : segGet(x, c) === "CANCELADO" ? "paid" : ""}">${text}</span>` : segLong.has(c) && text ? `<div title="${text}">${text}</div>` : text}</td>`;
  }).join("")}</tr>`).join("")}</tbody></table></div>${rows.length > shown.length ? `<button class="button outline seg-more" onclick="seg.limit+=200;segList()">Ver más (${(rows.length - shown.length).toLocaleString("en-US")})</button>` : ""}` : '<p class="cz-empty">No hay registros que coincidan.</p>';
  const table = list.querySelector(".seg-table"); if (table) table.scrollLeft = left;
}
const segClass = c => c === "EMPRESA" ? "seg-company" : segLong.has(c) ? "seg-long" : segAmounts.has(c) ? "num" : "";

/* ---------- Ficha ---------- */
const segNew = values => ({ id: "n" + crypto.randomUUID(), at: new Date().toISOString(), v: segColumns.map(c => values[c] ?? "") });
function segEdit(id, record) {
  const old = id && seg.rows.find(x => x.id === id);
  if (id && !old) return;
  const x = old || record || segNew({ CUENTA: seg.account || "INGRESOS-LEXSAN", "FECHA EMISION": iso(), ESTADO: "P.PAGO", "ESTADO EQUIPO": "EN T.L.R." });
  seg.draft = { x, isNew: !old, revision: seg.revisions.get(x.id) || 0, autoAccount: !old && !seg.account && !record };
  const options = c => [...new Set(seg.rows.map(r => segGet(r, c)).filter(Boolean))];
  const field = (c, i) => {
    const value = segGet(x, c), attrs = `id="seg-${i}" ${c === "EMPRESA" || c === "RUC" ? `onchange="segCompany('${c}')"` : c === "SUBTOTAL SIN IGV" ? 'oninput="segIgv()"' : ""}`;
    return `<label class="${segLong.has(c) ? "seg-wide" : ""}">${esc(c)}${segLong.has(c) ? `<textarea ${attrs}>${esc(value)}</textarea>`
      : segDates.has(c) && /^(\d{4}-\d\d-\d\d)?$/.test(value) ? `<input type="date" ${attrs} value="${esc(value)}">`
      : `<input ${attrs} ${segAmounts.has(c) ? 'inputmode="decimal"' : ""} ${segSuggest.has(c) ? `list="seg-list-${i}" autocomplete="off"` : ""} value="${esc(value)}">`}${segSuggest.has(c) ? `<datalist id="seg-list-${i}">${options(c).map(o => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : ""}</label>`;
  };
  document.getElementById("page").innerHTML = `<section class="inv seg"><div class="inv-head"><h1>${old ? "Ficha de servicio" : "Registrar servicio"}</h1><button class="button outline" onclick="segBack()">Volver</button></div>
    <form class="inv-form seg-form" autocomplete="off" onsubmit="event.preventDefault();segSave()"><div class="seg-bar"><button type="button" class="button outline" onclick="segMark('delivered')">Entregado hoy</button><button type="button" class="button outline" onclick="segMark('paid')">Pagado hoy</button><button class="button" id="seg-save">Guardar</button><p id="seg-error" class="inv-error" role="alert"></p></div><div class="inv-fields">${segColumns.map(field).join("")}</div></form></section>`;
  seg.draft.start = segValues().join("\u0001"); window.scrollTo(0, 0);
  if (!old) segInput("EMPRESA").focus({ preventScroll: true });
}
const segInput = column => document.getElementById("seg-" + segAt[column]);
const segValues = () => segColumns.map((c, i) => document.getElementById("seg-" + i)?.value ?? "");
const segDirty = () => !!seg.draft && !!document.querySelector(".seg-form") && segValues().join("\u0001") !== seg.draft.start;
function segBack() {
  if (seg.busy || (segDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return;
  seg.draft = null; segRender();
}
/* Al elegir una empresa conocida se completan el RUC y su hoja. */
function segCompany(column) {
  const value = segInput(column).value.trim().toUpperCase(), other = column === "RUC" ? "EMPRESA" : "RUC"; if (!value) return;
  const same = seg.rows.filter(x => String(segGet(x, column)).toUpperCase() === value), known = same.find(x => segGet(x, other));
  if (known && !segInput(other).value.trim()) segInput(other).value = segGet(known, other);
  const own = same.find(x => !segGeneral.test(segGet(x, "CUENTA")));
  if (own && seg.draft.autoAccount) segInput("CUENTA").value = segGet(own, "CUENTA");
}
const segRound = n => Math.round((n + Number.EPSILON) * 100) / 100;
const segNumber = text => { const s = String(text).replace(/S\/\.?|\s|,(?=\d{3}(\D|$))/g, "").replace(",", "."); return s === "" ? "" : /^-?\d+(\.\d+)?$/.test(s) ? segRound(Number(s)) : NaN; };
/* El total con IGV se calcula solo, salvo que se haya escrito otro a mano. */
function segIgv() {
  const total = segInput("TOTAL"), base = segNumber(segInput("SUBTOTAL SIN IGV").value);
  if (total.value && total.value !== seg.draft.igv) return;
  total.value = seg.draft.igv = typeof base === "number" && base > 0 ? String(segRound(base * 1.18)) : "";
}
function segMark(what) {
  const set = (c, v) => { segInput(c).value = v; };
  if (what === "paid") { set("ESTADO", "CANCELADO"); set("FECHA PAGO", iso()); segInput("MEDIO PAGO").focus(); }
  else {
    set("ESTADO EQUIPO", "ENTREGADO"); set("FECHA ENTREGA", iso());
    set("HORA ENTREGA", new Date().toLocaleTimeString("en-GB", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" }));
  }
  toast("Revisa y pulsa Guardar.");
}
async function segSave() {
  if (seg.busy) return;
  const { x, isNew, start } = seg.draft, before = start.split("\u0001"), error = document.getElementById("seg-error"), button = document.getElementById("seg-save");
  error.textContent = "";
  try {
    // Lo que no se tocó se guarda tal como vino del Excel.
    const v = segValues().map((text, i) => {
      const c = segColumns[i];
      if (!isNew && text === before[i]) return x.v[i] ?? "";
      if (segAmounts.has(c)) { const n = segNumber(text); if (Number.isNaN(n)) throw Error("Revisa el monto de " + c + "."); return n; }
      return segDates.has(c) ? text : text.trim().toUpperCase();
    });
    if (!v[segAt.EMPRESA] && !v[segAt.DESCRIPCION]) throw Error("Escribe la empresa o la descripción.");
    if (!v[segAt.CUENTA]) throw Error("Elige la hoja en CUENTA.");
    const next = { id: x.id, v }; if (x.at) next.at = x.at; if (x.q) next.q = x.q;
    seg.busy = true; button.disabled = true;
    await segStore(next);
    segMerge(); seg.draft = null; seg.busy = false;
    toast(LexStore.mode === "local" ? "Guardado en este navegador de prueba" : "Registro guardado");
    if (seg.active) segRender();
  } catch (e) { error.textContent = e.message; }
  finally { seg.busy = false; button.disabled = false; }
}

/* ---------- Desde una cotización ---------- */
async function segFromQuote(id) {
  const t = ticket(id); if (!t) return;
  segGo(); if (!seg.active) return;
  try { await segLoad(); } catch { return; }
  const known = seg.rows.find(x => x.q === id); if (known) return segEdit(known.id);
  const ruc = /^\d{11}$/.test(t.clientId) ? t.clientId : "", own = ruc && seg.rows.find(x => segGet(x, "RUC") === ruc && !segGeneral.test(segGet(x, "CUENTA")));
  const lines = t.quote.lines.filter(l => l.desc), supermix = czTypeOf(t) === "supermix", total = calc(t), plate = /\b[A-Z0-9]{3}-\d{3}\b/i.exec(t.serial || "")?.[0] || "";
  const record = segNew({
    CUENTA: own ? segGet(own, "CUENTA") : quoteIssuer(t).id === "sac" ? "INGRESOS-LEXSAN" : "INGRESO",
    "FECHA EMISION": iso(), EMPRESA: czCompany(t).toUpperCase(), RUC: ruc, "PROFORMA / COTIZACION": t.quote.number,
    CANT: supermix || lines.length !== 1 ? "1" : String(lines[0].qty || 1),
    DESCRIPCION: (supermix || !lines.length ? t.equipment : lines.map(l => l.desc).join(" / ")).toUpperCase(),
    PLACA: plate.toUpperCase(), COD: plate ? "" : String(t.serial || "").toUpperCase(), "SUBTOTAL SIN IGV": segRound(total.base), TOTAL: segRound(total.gross),
    ESTADO: "P.PAGO", RECEPCION: czPerson(t).toUpperCase(), CELULAR: t.quote.customer?.phone || "", "ESTADO EQUIPO": czTypeOf(t) === "venta" ? "" : "EN T.L.R.",
  });
  record.q = id; segEdit(null, record);
}

const segBaseRender = render;
render = function () { if (seg.active) { if (!seg.draft && !document.getElementById("seg-list")) segRender(); } else segBaseRender(); };
const segBaseGo = go;
go = function (destination) { if (segLeave()) segBaseGo(destination); };
window.addEventListener("beforeunload", e => { if (segDirty() || seg.busy) { e.preventDefault(); e.returnValue = ""; } });
if (LexSession.ready) invNavigation();
