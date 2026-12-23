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
const segTabs = { all: "Todos", shop: "En taller", due: "Por cobrar", paid: "Pagados", review: "Por revisar" };
// Grupos de hojas, en el orden en que se prueban.
const segGroups = { supermix: ["Supermix", /SUPERMIX/], raciemsa: ["Raciemsa", /RACIEMSA/], venta: ["Ventas", /^VENTA /], ingreso: ["Ingresos", /^INGRESOS?(-LEXSAN)?$/], taller: ["Talleres", /TALLER/], empresa: ["Otras empresas", /./] };
const segGroup = x => x.group ||= Object.keys(segGroups).find(k => segGroups[k][1].test(segGet(x, "CUENTA"))) || "empresa";
const segMain = ["FECHA EMISION", "EMPRESA", "DESCRIPCION", "PLACA", "COD", "PROFORMA / COTIZACION", "N° FACTURA", "SUBTOTAL SIN IGV", "TOTAL", "ESTADO", "FECHA PAGO", "ESTADO EQUIPO", "FECHA ENTREGA"];
const segMonths = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const seg = { active: false, tab: "all", group: "", account: "", period: "", from: "", to: "", search: "", view: "svc", co: "", pay: "due", focus: null, more: {}, sel: new Set(), coOpen: new Set(), brief: localStorage.getItem("lexsan_seguimiento_vista") === "principales", pick: null, limit: 100, history: null, edited: new Map(), revisions: new Map(), rows: [], draft: null, busy: false, stop: null, loading: null, error: "" };
const segGet = (x, column) => x.v[segAt[column]] ?? "";
const segLetters = (x, column) => String(segGet(x, column)).toUpperCase().replace(/[^A-Z]/g, "");
const segOwes = x => /^(P\.? ?PAGO|PENDIENTE|VENCIDO)/.test(segGet(x, "ESTADO"));
const segInShop = x => !segGet(x, "FECHA ENTREGA") && (/TLR|TALLER|^ETL/.test(segLetters(x, "ESTADO EQUIPO")) || /^(ETL|ENT?TL)/.test(segLetters(x, "ESTADO")));
const segIn = { all: () => true, shop: x => !x.r && segInShop(x), due: x => !x.r && segOwes(x), paid: x => /^CANCELADO/.test(segGet(x, "ESTADO")), review: x => !!x.r };
/* Pedido del 23/12/2026: diciembre de 2026 queda como ejemplo para explicar el flujo y desde el 1 de enero se llenan datos reales.
   Se ven solo los registros desde diciembre, lo pendiente de pago y lo editado en el portal. El historial completo
   sigue guardado y se usa para reconocer cotizaciones y sugerir datos: solo se oculta. */
const segSince = "2026-12-01";
const segShown = x => seg.edited.has(x.id) || segOwes(x) || String(segGet(x, "FECHA EMISION")) >= segSince;
const segAmount = x => ["PRECIO CON DESCUENTO", "TOTAL", "PRECIO", "SUBTOTAL SIN IGV"].map(c => segGet(x, c)).find(n => typeof n === "number" && n > 0) || 0;
// Un monto de 10 000 o más que ninguna otra columna respalda suele ser un error de digitación: no se suma.
const segOdd = x => { const n = segAmount(x); return n >= 1e4 && ["PRECIO CON DESCUENTO", "TOTAL", "PRECIO", "SUBTOTAL SIN IGV"].map(c => segGet(x, c)).filter(v => typeof v === "number" && v / n > .75 && v / n < 1.25).length < 2; };
const segCounted = x => x.odd || x.skip ? 0 : segAmount(x);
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
          if (seg.active && !seg.draft) seg.pick ? segPickList() : seg.focus ? segFocusRender() : segList();
        }, reject);
      });
      // La copia del taller se mantiene desde la oficina (si las reglas aún no la permiten, solo queda en la consola).
      seg.shopStop ||= LexStore.adapter.watchWorkshop(list => { seg.shop = new Map(list.map(d => [d.id, d])); seg.shopReady = true; segShopSync(); }, error => console.error(error));
    }
    segMerge();
  })().catch(error => { seg.loading = null; throw error; });
}
function segMerge() {
  const all = new Map((seg.history || []).map(x => [x.id, x]));
  for (const [id, x] of seg.edited) all.set(id, x);
  // Una fecha futura por error no debe quedar siempre primera.
  const limit = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), key = x => { const f = segGet(x, "FECHA EMISION"); x.late = f > limit; return x.late ? "" : f; };
  seg.all = [...all.values()].sort((a, b) => key(b).localeCompare(key(a)) || String(b.at || b.id).localeCompare(String(a.at || a.id)));
  // Misma factura y RUC en hojas distintas: puede ser el mismo servicio anotado dos veces.
  const seen = new Map();
  seg.names = new Map(); // RUC → empresa, para las filas que solo tienen el RUC
  for (const x of seg.all) {
    x.find = segFold(x.v.join(" ")); x.twice = x.skip = false; x.odd = segOdd(x);
    if (segGet(x, "EMPRESA") && segGet(x, "RUC").length === 11 && !seg.names.has(segGet(x, "RUC"))) seg.names.set(segGet(x, "RUC"), segGet(x, "EMPRESA"));
    const invoice = String(segGet(x, "N° FACTURA")), ruc = segGet(x, "RUC");
    if (!/^[EFB]\w*-?\d/.test(invoice) || !ruc) continue;
    const k = invoice + "|" + ruc; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(x);
  }
  for (const list of seen.values()) {
    const sheets = new Map(); for (const x of list) sheets.set(segGet(x, "CUENTA"), (sheets.get(segGet(x, "CUENTA")) || 0) + (x.odd ? 0 : segAmount(x)));
    if (sheets.size < 2) continue;
    // En las sumas cuenta una sola hoja: la que tiene el monto más completo.
    const [keep] = [...sheets].sort((a, b) => b[1] - a[1])[0];
    list.forEach(x => { x.twice = true; x.skip = segGet(x, "CUENTA") !== keep; });
  }
  seg.rows = seg.all.filter(segShown);
  if (typeof segShopSync === "function") segShopSync();
}
async function segStore(x) {
  if (LexStore.mode === "local") {
    const next = new Map(seg.edited).set(x.id, x);
    localStorage.setItem(segLocalKey, JSON.stringify([...next.values()].map(({ find, twice, group, late, odd, skip, ...rest }) => rest)));
  } else seg.revisions.set(x.id, await LexStore.adapter.saveService(x, seg.draft.revision));
  seg.edited.set(x.id, x);
}

/* ---------- Tabla ---------- */
function segGo() {
  if (seg.active && !seg.draft && !seg.pick && !seg.focus && (invCanEdit() === !document.querySelector(".seg-shop"))) return;
  if (inv.busy || inv.photoBusy || seg.busy) return;
  if ((invDirty() || segDirty()) && !confirm("¿Salir de la ficha sin guardar los cambios?")) return;
  czLeave(); inv.draft = null; inv.active = false; seg.draft = null; seg.pick = null; seg.focus = null; seg.active = true; cz.view = "home"; cz.id = null; modal = null;
  segRender();
}
/* Al pasar a otra sección. Devuelve false si se decide seguir en la ficha. */
function segLeave() {
  if (seg.busy || (segDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return false;
  seg.active = false; seg.draft = null; seg.pick = null; seg.focus = null; return true;
}
async function segRender() {
  if (!invCanEdit()) return segShopRender();
  invNavigation();
  const page = document.getElementById("page");
  if (!seg.loading) page.innerHTML = '<section class="inv seg"><h1>Seguimiento</h1><p>Cargando registros…</p></section>';
  try { await segLoad(); } catch (error) {
    console.error(error);
    if (seg.active) page.innerHTML = '<section class="inv seg"><h1>Seguimiento</h1><p class="inv-error" role="alert">No se pudieron cargar los registros. Revisa la conexión.</p><button class="button" onclick="segRender()">Reintentar</button></section>';
    return;
  }
  if (!seg.active || seg.draft || seg.pick) return;
  if (seg.focus) return segFocusRender();
  const years = [...new Set(seg.rows.map(x => segGet(x, "FECHA EMISION").slice(0, 4)))].filter(y => y >= "2019" && y <= iso().slice(0, 4)).sort().reverse();
  seg.periods = { "": "Todas", day: "Un día", range: "Rango de fechas", today: "Hoy", week: "Últimos 7 días", month: "Este mes", last: "Mes pasado", ...Object.fromEntries(years.map(y => ["y" + y, y])) };
  const board = seg.view === "board", views = { svc: "Servicios", todo: "Pendientes", list: "Registros", board: "Tablero" }, svc = seg.view === "svc";
  page.innerHTML = `<section class="inv seg seg-${seg.view} ${board ? "seg-glass" : ""}"><div class="inv-head"><div><h1>${board ? "Tablero" : "Seguimiento"}</h1><p id="seg-count"></p></div><div class="seg-headbuttons"><div class="seg-switch" role="group" aria-label="Vista">${Object.entries(views).map(([k, label]) => `<button aria-pressed="${seg.view === k}" onclick="segView('${k}')">${label}</button>`).join("")}</div>${seg.view === "list" ? '<button class="button outline" onclick="segExcel()">Descargar Excel</button>' : ""}<button class="button" onclick="segPick()">Registrar servicio</button></div></div>
    ${svc ? segSvcFilters() : `<div class="seg-filters"><div class="seg-chips" id="seg-groups"></div>
      <div class="seg-row"><input id="seg-search" class="seg-find" aria-label="Buscar en seguimiento" placeholder="Buscar empresa, placa, factura, cotización o cualquier dato" value="${esc(seg.search)}" oninput="segFilter('search',this.value)">
      <select id="seg-account" aria-label="Hoja o empresa" onchange="segFilter('account',this.value)"></select>
      <button class="button outline" id="seg-clear" onclick="segClear()">Limpiar</button></div>
      <div class="seg-row"><b class="seg-label">Fecha</b><div class="seg-chips" id="seg-periods"></div><span id="seg-range"><label><span id="seg-from-label"></span><input type="date" id="seg-from" aria-label="Fecha inicial" value="${seg.from}" onchange="segFilter('from',this.value)"></label><label id="seg-to-box">Hasta <input type="date" id="seg-to" aria-label="Fecha final" value="${seg.to}" onchange="segFilter('to',this.value)"></label></span></div></div>
    <div class="seg-view"><div class="cz-tabs" role="tablist" id="seg-tabs"></div><select aria-label="Columnas" onchange="segColumnsView(this.value)"><option value="">Todas las columnas</option><option value="principales" ${seg.brief ? "selected" : ""}>Solo principales</option></select></div>`}<div id="seg-list"></div></section>`;
  segList();
}
function segFilter(key, value) {
  seg[key] = value; seg.limit = 100;
  if (key === "group") seg.account = "";
  if (value === "day" && key === "period" && !seg.from) document.getElementById("seg-from").value = seg.from = iso();
  segList();
  if (key === "period" && /^(day|range)$/.test(value)) document.getElementById("seg-from").focus();
}
function segClear() { Object.assign(seg, { group: "", account: "", period: "", from: "", to: "", search: "", tab: "all", limit: 100 }); segRender(); }
function segColumnsView(value) { seg.brief = !!value; localStorage.setItem("lexsan_seguimiento_vista", value); segList(); }
/* Fechas de inicio y fin del periodo elegido, según el día de Lima. */
function segSpan() {
  const today = iso(), month = today.slice(0, 7), shift = days => { const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  const last = shift(-Number(today.slice(8))).slice(0, 7);
  if (seg.period === "day") return seg.from && [seg.from, seg.from];
  if (seg.period === "range") return (seg.from || seg.to) && [seg.from || "0", seg.to || "9"].sort();
  if (seg.period[0] === "y") return [seg.period.slice(1) + "-01-01", seg.period.slice(1) + "-12-31"];
  return { today: [today, today], week: [shift(-6), today], month: [month + "-01", month + "-31"], last: [last + "-01", last + "-31"] }[seg.period];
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
  if (seg.view === "svc") return segSvcList(list);
  const words = segFold(seg.search).split(/\s+/).filter(Boolean), span = segSpan();
  const dated = seg.rows.filter(x => (!span || (segGet(x, "FECHA EMISION") >= span[0] && segGet(x, "FECHA EMISION") <= span[1] && segGet(x, "FECHA EMISION"))) && words.every(w => x.find.includes(w)));
  const inGroup = dated.filter(x => !seg.group || segGroup(x) === seg.group), found = inGroup.filter(x => !seg.account || segGet(x, "CUENTA") === seg.account);
  // Cada filtro muestra cuántos registros hay con los demás ya aplicados.
  const tally = (rows, key) => { const n = new Map(); for (const x of rows) n.set(key(x), (n.get(key(x)) || 0) + 1); return n; };
  const groups = tally(dated, segGroup), accounts = tally(inGroup, x => segGet(x, "CUENTA"));
  if (seg.account && !accounts.has(seg.account)) accounts.set(seg.account, 0);
  document.getElementById("seg-groups").innerHTML = [["", "Todas", dated.length], ...Object.entries(segGroups).map(([k, [label]]) => [k, label, groups.get(k) || 0])].map(([k, label, n]) => `<button aria-pressed="${seg.group === k}" onclick="segFilter('group','${k}')">${label} <small>${n}</small></button>`).join("");
  document.getElementById("seg-periods").innerHTML = Object.entries(seg.periods).map(([k, label]) => `<button aria-pressed="${seg.period === k}" onclick="segFilter('period','${k}')">${label}</button>`).join("");
  document.getElementById("seg-range").hidden = !/^(day|range)$/.test(seg.period);
  document.getElementById("seg-to-box").hidden = seg.period !== "range";
  document.getElementById("seg-from-label").textContent = seg.period === "range" ? "Desde" : "Día";
  document.getElementById("seg-account").innerHTML = `<option value="">Todas las hojas</option>${[...accounts].sort((a, b) => a[0].localeCompare(b[0])).map(([a, n]) => `<option value="${esc(a)}" ${a === seg.account ? "selected" : ""}>${esc(a)} (${n})</option>`).join("")}`;
  document.getElementById("seg-clear").hidden = !(seg.group || seg.account || seg.period || seg.search || seg.tab !== "all");
  document.getElementById("seg-tabs").innerHTML = Object.entries(segTabs).map(([id, label]) => `<button role="tab" aria-selected="${seg.tab === id}" class="${seg.tab === id ? "on" : ""}" onclick="seg.tab='${id}';seg.limit=100;segList()">${label} <small>${found.filter(segIn[id]).length}</small></button>`).join("");
  const rows = found.filter(segIn[seg.tab]), shown = rows.slice(0, seg.limit);
  document.getElementById("seg-count").textContent = `${rows.length.toLocaleString("en-US")} registros` + (seg.tab === "due" ? ` · ${czMoney(rows.reduce((sum, x) => sum + segCounted(x), 0))} según los montos anotados` : seg.tab === "review" ? " · pendientes antiguos del Excel: ábrelos, corrige el estado y guarda" : "");
  seg.shown = rows;
  if (seg.view === "board") { document.getElementById("seg-count").textContent = "Pulsa un indicador o una barra para ver el detalle."; return boardRender(list, found, span); }
  if (seg.view === "todo") return segTodo(list, found);
  const left = list.querySelector(".seg-table")?.scrollLeft || 0;
  const columns = seg.brief ? segMain : segColumns, months = tally(rows, segMonth); let month = null;
  const cell = (x, c) => {
    if (c === "EMPRESA") return `<td class="seg-company"><button class="${segGet(x, c) ? "" : "seg-guess"}" title="Ver la empresa" onclick="event.stopPropagation();segOpen('empresa',${esc(JSON.stringify(boardKey(x)))})">${esc(segGet(x, c) || segWho(x))}</button>${x.twice ? "<small>¿Repetido en otra hoja?</small>" : ""}${x.d ? "<small>Revisar fecha</small>" : ""}${x.odd ? "<small>Revisar monto</small>" : ""}</td>`;
    const text = esc(segShow(x, c));
    if (c === "PLACA" && segPlate(x)) return `<td><button class="seg-link" title="Ver el historial de la placa" onclick="event.stopPropagation();segOpen('placa','${esc(segPlate(x))}')">${text}</button></td>`;
    return `<td class="${segClass(c)}">${c === "ESTADO" && text ? `<span class="seg-state ${segOwes(x) ? "due" : segGet(x, c) === "CANCELADO" ? "paid" : ""}">${text}</span>` : segLong.has(c) && text ? `<div title="${text}">${text}</div>` : text}</td>`;
  };
  const line = x => {
    const m = segMonth(x), head = m === month ? "" : `<tr class="seg-month"><th colspan="${columns.length}"><span>${m} · ${months.get(m)}</span></th></tr>`;
    month = m; return `${head}<tr class="seg-item" onclick="segEdit('${esc(x.id)}')">${columns.map(c => cell(x, c)).join("")}</tr>`;
  };
  list.innerHTML = rows.length ? `<div class="seg-table ${seg.brief ? "seg-brief" : ""}" tabindex="0" aria-label="Registros"><table><thead><tr>${columns.map(c => `<th class="${segClass(c)}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${shown.map(line).join("")}</tbody></table></div>${rows.length > shown.length ? `<button class="button outline seg-more" onclick="seg.limit+=200;segList()">Ver más (${(rows.length - shown.length).toLocaleString("en-US")})</button>` : ""}` : '<p class="cz-empty">No hay registros con esos filtros.</p>';
  const table = list.querySelector(".seg-table"); if (table) table.scrollLeft = left;
}
const segMonth = x => { const f = x.late ? "" : segGet(x, "FECHA EMISION"); return f ? segMonths[Number(f.slice(5, 7)) - 1] + " " + f.slice(0, 4) : "Sin fecha o por corregir"; };
const segClass = c => c === "EMPRESA" ? "seg-company" : segLong.has(c) ? "seg-long" : segAmounts.has(c) ? "num" : "";

/* ---------- Ficha ---------- */
/* La ficha responde primero «¿en qué va?»: entrega, factura y pago, cada uno con sus pocos campos y un botón rápido.
   Debajo, los datos del servicio y el monto. El resto del Excel queda plegado. Siguen las 34 columnas: solo cambia
   el nombre que se ve en pantalla (el del Excel queda en la ayuda del campo y en la tabla y la descarga). */
const segParts = [
  ["Servicio", ["EMPRESA", "RUC", "FECHA EMISION", "PROFORMA / COTIZACION", "DESCRIPCION", "CANT", "PLACA", "COD", "RECEPCION", "CELULAR"]],
  ["Monto", ["SUBTOTAL SIN IGV", "TOTAL", "PRECIO CON DESCUENTO"]],
];
const segSteps = [
  { key: "entrega", title: "Entrega", cols: ["FECHA ENTREGA", "HORA ENTREGA", "ESTADO EQUIPO"], quick: ["delivered", "Entregado hoy"] },
  { key: "factura", title: "Factura", cols: ["N° FACTURA", "FECHA ENVIO FACTURA"], quick: ["sent", "Enviada hoy"] },
  { key: "pago", title: "Pago", cols: ["FECHA PAGO", "MEDIO PAGO", "N° OPERACION", "ESTADO"], quick: ["paid", "Pagado hoy"] },
];
const segLabels = {
  CUENTA: "Hoja del Excel", "FECHA EMISION": "Fecha de ingreso", "PROFORMA / COTIZACION": "N° de cotización", CANT: "Cantidad", DESCRIPCION: "Trabajo",
  COD: "Código o serie", RECEPCION: "Quién lo trajo", "SUBTOTAL SIN IGV": "Monto sin IGV", TOTAL: "Total con IGV", "PRECIO CON DESCUENTO": "Con descuento (si hubo)",
  "FECHA ENTREGA": "Fecha de entrega", "HORA ENTREGA": "Hora", "ESTADO EQUIPO": "Estado del equipo", "N° FACTURA": "N° de factura", "FECHA ENVIO FACTURA": "Enviada al cliente el",
  "FECHA PAGO": "Fecha de pago", "MEDIO PAGO": "Medio de pago", "N° OPERACION": "N° de operación", ESTADO: "Estado de pago",
  "GUIA REMISION LEXSAN": "Guía de remisión LEXSAN", "GUIA REMISION CLIENTE": "Guía de remisión del cliente", "O.C. / O.S. / PEDIDO": "O.C. / O.S. / pedido", "NOTA DE CREDITO": "Nota de crédito",
  "PLACA - DATO ORIGINAL NO ESTANDAR": "Placa (como se anotó)", "REF. TALLER": "Ref. taller", COMISION: "Comisión", RECOMENDACION: "Recomendación",
};
const segLabel = c => segLabels[c] || (c.length <= 4 ? c : c[0] + c.slice(1).toLowerCase());
const segOthers = segColumns.filter(c => !segParts.some(([, cols]) => cols.includes(c)) && !segSteps.some(s => s.cols.includes(c)));
const segNew = values => ({ id: "n" + crypto.randomUUID(), at: new Date().toISOString(), v: segColumns.map(c => values[c] ?? "") });
function segEdit(id, record) {
  const old = id && seg.all.find(x => x.id === id);
  if (id && !old) return;
  const x = old || record || segNew({ CUENTA: seg.account || "INGRESOS-LEXSAN", "FECHA EMISION": iso(), ESTADO: "P.PAGO", "ESTADO EQUIPO": "EN T.L.R." });
  seg.draft = { x, isNew: !old, revision: seg.revisions.get(x.id) || 0, autoAccount: !old && !seg.account && !record };
  const options = c => [...new Set(seg.all.map(r => segGet(r, c)).filter(Boolean))];
  const field = (c, i) => {
    const value = segGet(x, c), attrs = `id="seg-${i}" ${c === "EMPRESA" || c === "RUC" ? `onchange="segCompany('${c}')"` : c === "SUBTOTAL SIN IGV" ? 'oninput="segIgv()"' : ""}`;
    return `<label class="${segLong.has(c) ? "seg-wide" : ""}" title="En el Excel: ${esc(c)}">${esc(segLabel(c))}${segLong.has(c) ? `<textarea rows="2" ${attrs}>${esc(value)}</textarea>`
      : segDates.has(c) && /^(\d{4}-\d\d-\d\d)?$/.test(value) ? `<input type="date" ${attrs} value="${esc(value)}">`
      : `<input ${attrs} ${segAmounts.has(c) ? 'inputmode="decimal"' : ""} ${segSuggest.has(c) ? `list="seg-list-${i}" autocomplete="off"` : ""} value="${esc(value)}">`}${segSuggest.has(c) ? `<datalist id="seg-list-${i}">${options(c).map(o => `<option value="${esc(o)}"></option>`).join("")}</datalist>` : ""}</label>`;
  };
  const fields = cols => cols.map(c => field(c, segAt[c])).join("");
  const steps = segSteps.map((s, n) => `<div class="seg-step" id="seg-step-${s.key}"><header><span class="seg-dot">${n + 2}</span><div><b>${s.title}</b><small id="seg-say-${s.key}"></small></div></header><button type="button" class="button outline seg-quick" onclick="segMark('${s.quick[0]}')">${s.quick[1]}</button><div class="seg-step-fields">${fields(s.cols)}</div></div>`).join("");
  document.getElementById("page").innerHTML = `<section class="inv seg seg-ficha"><form class="seg-form" autocomplete="off" onsubmit="event.preventDefault();segSave()" oninput="segSummary()" onchange="segSummary()">
    <div class="seg-bar"><button type="button" class="button outline" onclick="segBack()">Volver</button><h1>${old ? "Ficha de servicio" : "Registrar servicio"}</h1>${old ? segFormLinks(x) : ""}<button class="button" id="seg-save">Guardar</button><p id="seg-error" class="inv-error" role="alert"></p></div>
    <div class="seg-hero"><div><b id="seg-hero-name"></b><p id="seg-hero-what"></p><small id="seg-hero-meta"></small></div><div class="seg-hero-money"><b id="seg-hero-total"></b><small>total con IGV</small></div></div>
    <p class="seg-closed" id="seg-closed" hidden></p>
    <h2 class="seg-part">¿En qué va?</h2>
    <div class="seg-steps"><div class="seg-step seg-step-in" id="seg-step-taller"><header><span class="seg-dot">1</span><div><b>Ingresó</b><small id="seg-say-taller"></small></div></header></div>${steps}</div>
    ${segParts.map(([title, cols]) => `<h2 class="seg-part">${title}</h2><div class="seg-card"><div class="inv-fields">${fields(cols)}</div></div>`).join("")}
    <details class="seg-others" id="seg-others" ${segOthers.some(c => c !== "CUENTA" && segGet(x, c) !== "") ? "open" : ""}><summary>Más datos del Excel <small>hoja, guías, O.C., comisión, observaciones…</small></summary><div class="inv-fields">${fields(segOthers)}</div></details></form></section>`;
  seg.draft.start = segValues().join("\u0001"); window.scrollTo(0, 0); segSummary();
  if (!old) segInput("EMPRESA").focus({ preventScroll: true });
}
/* Resumen de arriba y estado de cada paso, según lo que está escrito en la ficha (aún sin guardar). */
function segSummary() {
  if (!document.getElementById("seg-hero-name")) return;
  const val = c => (segInput(c)?.value || "").trim(), up = c => val(c).toUpperCase(), day = c => /^\d{4}-\d\d-\d\d$/.test(val(c)) ? czDate(val(c)) : val(c);
  const set = (id, text) => { document.getElementById(id).textContent = text; };
  set("seg-hero-name", up("EMPRESA") || up("RECEPCION") || "Sin empresa");
  set("seg-hero-what", up("DESCRIPCION") || "Sin descripción");
  set("seg-hero-meta", [val("PROFORMA / COTIZACION") && "Cot. " + val("PROFORMA / COTIZACION"), up("PLACA") && "Placa " + up("PLACA"), up("COD") && "Cód. " + up("COD"), val("FECHA EMISION") && "Ingresó " + day("FECHA EMISION")].filter(Boolean).join(" · "));
  const amount = ["PRECIO CON DESCUENTO", "TOTAL"].map(c => segNumber(val(c))).find(n => typeof n === "number" && n > 0);
  set("seg-hero-total", amount ? czMoney(amount) : "—");
  const delivered = !!val("FECHA ENTREGA") || /ENTREG/.test(up("ESTADO EQUIPO")), invoice = /^([EFB][0-9O]{2,3}|\d{3})-?\d/.test(up("N° FACTURA").replace(/\s/g, "")), paid = /^CANCELADO/.test(up("ESTADO"));
  const closed = segClosed.test(up("ESTADO")) && !paid, box = document.getElementById("seg-closed");
  box.hidden = !closed; box.textContent = closed ? "Este servicio figura como «" + up("ESTADO") + "» en el estado de pago." : "";
  const done = { taller: true, entrega: delivered, factura: invoice, pago: paid };
  const say = {
    taller: val("FECHA EMISION") ? day("FECHA EMISION") + (delivered ? "" : " · " + segDays(Math.max(0, Math.floor((Date.parse(iso()) - Date.parse(val("FECHA EMISION"))) / 864e5))) + " en taller") : "Sin fecha",
    entrega: delivered ? "Entregado" + (val("FECHA ENTREGA") ? " el " + day("FECHA ENTREGA") : "") : "Aún en taller",
    factura: invoice ? up("N° FACTURA") + (val("FECHA ENVIO FACTURA") ? " · enviada el " + day("FECHA ENVIO FACTURA") : " · falta enviarla") : "Sin factura",
    pago: paid ? "Pagado" + (val("FECHA PAGO") ? " el " + day("FECHA PAGO") : "") + (val("MEDIO PAGO") ? " · " + up("MEDIO PAGO") : "") : closed ? "No se cobra" : "Por cobrar",
  };
  // El siguiente paso pendiente se resalta; los anteriores, en verde.
  const next = ["entrega", "factura", "pago"].find(k => !done[k] && !(k === "pago" && closed));
  for (const k of Object.keys(done)) {
    const step = document.getElementById("seg-step-" + k); set("seg-say-" + k, say[k]);
    const half = k === "factura" && invoice && !val("FECHA ENVIO FACTURA");
    step.classList.toggle("done", done[k] && !half); step.classList.toggle("half", half);
    step.classList.toggle("next", k === next);
  }
}
const segInput = column => document.getElementById("seg-" + segAt[column]);
const segValues = () => segColumns.map((c, i) => document.getElementById("seg-" + i)?.value ?? "");
const segDirty = () => !!seg.draft && !!document.querySelector(".seg-form") && segValues().join("\u0001") !== seg.draft.start;
function segBack() {
  if (seg.busy || (segDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return;
  seg.draft = null; seg.pick = null; segRender();
}
/* Al elegir una empresa conocida se completan el RUC y su hoja. */
function segCompany(column) {
  const value = segInput(column).value.trim().toUpperCase(), other = column === "RUC" ? "EMPRESA" : "RUC"; if (!value) return;
  const same = seg.all.filter(x => String(segGet(x, column)).toUpperCase() === value), known = same.find(x => segGet(x, other));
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
  else if (what === "sent") { set("FECHA ENVIO FACTURA", iso()); if (!segInput("N° FACTURA").value.trim()) segInput("N° FACTURA").focus(); }
  else {
    set("ESTADO EQUIPO", "ENTREGADO"); set("FECHA ENTREGA", iso());
    set("HORA ENTREGA", new Date().toLocaleTimeString("en-GB", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" }));
  }
  segSummary(); toast("Revisa y pulsa Guardar.");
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
    if (!v[segAt.CUENTA]) { document.getElementById("seg-others").open = true; segInput("CUENTA").focus(); throw Error("Elige la hoja del Excel (en «Más datos del Excel»)."); }
    const next = { id: x.id, v }; if (x.at) next.at = x.at; if (x.q) next.q = x.q;
    seg.busy = true; button.disabled = true;
    await segStore(next);
    segMerge(); seg.draft = null; seg.pick = null; seg.busy = false;
    toast(LexStore.mode === "local" ? "Guardado en este navegador de prueba" : "Registro guardado");
    if (seg.active) segRender();
  } catch (e) { error.textContent = e.message; }
  finally { seg.busy = false; button.disabled = false; }
}

/* ---------- Desde una cotización ---------- */
/* Al registrar se elige primero la cotización: las últimas, agrupadas por día. */
function segPick() {
  seg.pick = { type: "", search: "", day: "", limit: 40 };
  document.getElementById("page").innerHTML = `<section class="inv seg"><div class="inv-head"><div><h1>Registrar servicio</h1><p>Elige la cotización y sus datos pasan a la ficha.</p></div><button class="button outline" onclick="segBack()">Volver</button></div>
    <div class="seg-filters"><div class="seg-chips" id="seg-types"></div><div class="seg-row"><input id="seg-quote" class="seg-find" aria-label="Buscar cotización" placeholder="Buscar por número, empresa, equipo o placa" oninput="segPickSet('search',this.value)"><label>Día <input type="date" id="seg-day" onchange="segPickSet('day',this.value)"></label><button class="button outline" onclick="segEdit()">Sin cotización</button></div></div><div id="seg-quotes"></div></section>`;
  segPickList(); window.scrollTo(0, 0);
}
function segPickSet(key, value) { seg.pick[key] = value; seg.pick.limit = 40; segPickList(); }
const segQuoteDate = t => t.quote.date || t.received || "";
function segPickList() {
  const list = document.getElementById("seg-quotes"); if (!list) return;
  const { type, search, day, limit } = seg.pick, words = segFold(search).split(/\s+/).filter(Boolean);
  const all = db.tickets.filter(t => t.quote?.number && !t.report && (!day || segQuoteDate(t) === day)).filter(t => { const text = segFold([t.quote.number, czClientLabel(t), czPerson(t), t.equipment, t.serial, ...t.quote.lines.map(l => l.desc)].join(" ")); return words.every(w => text.includes(w)); })
    .sort((a, b) => segQuoteDate(b).localeCompare(segQuoteDate(a)) || parseInt(b.quote.number) - parseInt(a.quote.number) || b.id - a.id);
  document.getElementById("seg-types").innerHTML = ["", "supermix", "raciemsa", "general", "venta"].map(k => `<button aria-pressed="${type === k}" onclick="segPickSet('type','${k}')">${k ? czTypes[k].short : "Todas"} <small>${all.filter(t => !k || czTypeOf(t) === k).length}</small></button>`).join("");
  const rows = all.filter(t => !type || czTypeOf(t) === type), today = iso(); let last = null;
  list.innerHTML = rows.slice(0, limit).map(t => {
    const d = segQuoteDate(t), head = d === last ? "" : `<h2>${d === today ? "Hoy · " : ""}${d ? czDate(d) : "Sin fecha"}</h2>`, total = calc(t), base = t.quote.presentation === "base"; last = d;
    return `${head}<button class="seg-quote" onclick="segFromQuote(${t.id})"><b class="cz-no">${esc(t.quote.number)}</b><span><b>${esc(czClientLabel(t))}</b><small>${esc([t.equipment, t.serial].filter(Boolean).join(" · "))}</small></span><span class="seg-type">${esc(czTypes[czTypeOf(t)]?.short || "")}</span><span class="num">${czMoney(base ? total.base : total.gross)}<small>${base ? "sin IGV" : "con IGV"}</small></span><em>${segMatch(t) ? "Ya registrada · ver" : "Registrar →"}</em></button>`;
  }).join("") + (rows.length > limit ? `<button class="button outline seg-more" onclick="seg.pick.limit+=80;segPickList()">Ver más (${rows.length - limit})</button>` : "") || '<p class="cz-empty">No hay cotizaciones con esos filtros. Usa «Sin cotización» para llenarlo a mano.</p>';
}
/* Registro que ya corresponde a esta cotización. Los del Excel se reconocen por número, RUC y fecha cercana. */
function segMatch(t) {
  const own = seg.all.find(x => x.q === t.id); if (own) return own;
  const number = parseInt(t.quote.number), date = Date.parse(segQuoteDate(t)); if (!number || !date) return null;
  return seg.all.find(x => {
    if (x.q || !/^\d+(-\d{2,4})?$/.test(segGet(x, "PROFORMA / COTIZACION")) || parseInt(segGet(x, "PROFORMA / COTIZACION")) !== number) return false;
    const days = (Date.parse(segGet(x, "FECHA EMISION")) - date) / 864e5, ruc = segGet(x, "RUC");
    return days > -60 && days < 180 && (!/^\d{11}$/.test(ruc) || !/^\d{11}$/.test(t.clientId) || ruc === t.clientId);
  }) || null;
}
async function segFromQuote(id) {
  const t = ticket(id); if (!t) return;
  if (!seg.active) segGo();
  if (!seg.active) return;
  try { await segLoad(); } catch { return; }
  const known = segMatch(t); if (known) return segEdit(known.id);
  const ruc = /^\d{11}$/.test(t.clientId) ? t.clientId : "", own = ruc && seg.all.find(x => segGet(x, "RUC") === ruc && !segGeneral.test(segGet(x, "CUENTA")));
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
render = function () { if (seg.active) { if (seg.pick && !seg.draft) segPickList(); else if (!seg.draft && !document.getElementById("seg-list")) segRender(); } else segBaseRender(); };
const segBaseGo = go;
go = function (destination) { if (segLeave()) segBaseGo(destination); };
window.addEventListener("beforeunload", e => { if (segDirty() || seg.busy) { e.preventDefault(); e.returnValue = ""; } });
if (LexSession.ready) invNavigation();
