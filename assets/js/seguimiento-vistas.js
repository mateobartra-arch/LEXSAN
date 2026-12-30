/* Seguimiento: vistas que responden preguntas sin tocar columnas ni datos.
   Pendientes del día, ficha de una empresa (con estado de cuenta en PDF), historial de una placa y descarga a Excel. */
const segClosed = /^(CANCELADO|ANULADO|SIN COSTO|S\/C|NO ?SE REALIZO|NO APROBADO|SE LO LLEVO|COTIZACION|DESCARTAR)/;
// Un número de factura de verdad (E001-123, F001-5, 001-9); no «P. PAGO», «PEND» ni «S/F».
const segInvoice = x => /^([EFB][0-9O]{2,3}|\d{3})-?\d/.test(String(segGet(x, "N° FACTURA")).replace(/\s/g, ""));
// Placa en su forma corta para agrupar: «ABC-123», «abc 123» y «ABC123» son la misma.
const segPlate = x => { const p = String(segGet(x, "PLACA")).toUpperCase().replace(/[^A-Z0-9]/g, ""); return p.length >= 5 && p.length <= 7 && /\d/.test(p) && /[A-Z]/.test(p) ? p : ""; };
const segAge = x => { const f = segGet(x, "FECHA EMISION"); return x.late || !/^\d{4}-\d\d-\d\d$/.test(f) ? null : Math.max(0, Math.floor((Date.parse(iso()) - Date.parse(f)) / 864e5)); };
const segDays = n => n === null ? "sin fecha" : n === 0 ? "hoy" : n === 1 ? "1 día" : boardCount(n) + " días";
const segName = x => segGet(x, "EMPRESA") || segWho(x);

function segView(view) { seg.view = view; seg.tab = "all"; seg.limit = 100; segRender(); window.scrollTo(0, 0); }

/* ---------- Servicios: lo primero que se ve ---------- */
/* Pedido del 21/12/2026: el primer filtro es la empresa y luego si deben, ya pagaron o la cotización aún no se registró. */
const segPays = { due: "P. PAGO", paid: "CANCELADO", none: "No registrado", all: "Todos" };
// Cotizaciones del portal que todavía no tienen su ficha en Seguimiento.
const segUnregistered = () => (typeof db === "object" && db.tickets || []).filter(t => t.quote?.number && !t.report && !segMatch(t)).sort((a, b) => segQuoteDate(b).localeCompare(segQuoteDate(a)));
function segSvcFilters() {
  const names = new Set(seg.rows.filter(x => !x.skip).map(segName)); for (const t of segUnregistered()) if (czCompany(t)) names.add(czCompany(t).toUpperCase());
  return `<div class="seg-chips seg-sheets" role="group" aria-label="Hoja" id="seg-sheets"></div><div class="seg-svc-filters"><label class="seg-svc-co"><b>Empresa</b><span><input id="seg-co" list="seg-co-list" placeholder="Escribe la empresa… (también sirve código, proveedor, placa, factura o cotización)" value="${esc(seg.co)}" oninput="segSvcSet('co',this.value)" autocomplete="off"><button type="button" class="seg-co-x" id="seg-co-x" aria-label="Quitar empresa" onclick="document.getElementById('seg-co').value='';segSvcSet('co','');document.getElementById('seg-co').focus()" ${seg.co ? "" : "hidden"}>×</button></span><datalist id="seg-co-list">${[...names].sort().map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist></label>
    <div class="seg-pays" role="group" aria-label="Estado de pago" id="seg-pays"></div></div>`;
}
function segSvcSet(key, value) { seg[key] = value; seg.limit = 100; seg.keep.clear(); if (key !== "sheet") seg.recent.clear(); segList(); }
/* Lo que hay en la hoja abierta con lo escrito en Empresa. `keep` y `recent`: lo recién editado sigue en su sitio, y lo recién
   agregado arriba, aunque ya no cumplan el filtro. */
function segSvcData() {
  const words = segFold(seg.co).split(/\s+/).filter(Boolean), hit = text => words.every(w => text.includes(w));
  const found = seg.rows.filter(x => !x.skip && hit(x.find + " " + segFold(segName(x)))), sheets = new Map(found.map(x => [x, segSheetOf(x)]));
  const open = segUnregistered().filter(t => hit(segFold([t.quote.number, czClientLabel(t), czPerson(t), t.equipment, t.serial].join(" "))));
  const rows = found.filter(x => sheets.get(x) === seg.sheet), quotes = open.filter(t => segQuoteSheets(t).has(seg.sheet));
  return { found, sheets, rows, groups: { due: rows.filter(x => !x.r && segOwes(x)), paid: rows.filter(x => /^CANCELADO/.test(segGet(x, "ESTADO"))), none: quotes, all: rows } };
}
/* Hojas, conteos y la empresa elegida. Se actualiza solo, sin rehacer la tabla, al guardar una celda. */
function segSvcTotals(data = segSvcData()) {
  if (!document.getElementById("seg-pays")) return;
  const { found, sheets, groups } = data, sum = set => set.reduce((n, x) => n + segCounted(x), 0), money = { due: sum(groups.due), paid: sum(groups.paid) };
  document.getElementById("seg-co-x").hidden = !seg.co;
  document.getElementById("seg-sheets").innerHTML = segSheetTabs(seg.sheet, k => found.filter(x => sheets.get(x) === k).length, k => `segSvcSet('sheet','${k}')`);
  document.getElementById("seg-pays").innerHTML = Object.entries(segPays).map(([k, label]) => `<button class="seg-pay seg-pay-${k}" aria-pressed="${seg.pay === k}" onclick="segSvcSet('pay','${k}')"><b>${label}</b><span>${boardCount(groups[k].length)} ${k === "none" ? (groups[k].length === 1 ? "cotización" : "cotizaciones") : groups[k].length === 1 ? "registro" : "registros"}</span>${money[k] ? `<em>${czMoney(money[k])}</em>` : ""}</button>`).join("");
  // Si lo escrito es una sola empresa, se ofrece su ficha con el estado de cuenta. Su deuda es la de todas las hojas.
  const keys = new Set(found.map(boardKey)), one = seg.co && keys.size === 1 ? found[0] : null, due = one ? sum(found.filter(x => !x.r && segOwes(x))) : 0, head = document.getElementById("seg-co-head");
  if (head) head.innerHTML = one ? `<div class="seg-svc-co-head"><b>${esc(segName(one))}</b><span>${due ? "Debe " + czMoney(due) : "No debe nada"}</span><button class="button outline" onclick="segOpen('empresa',${esc(JSON.stringify(boardKey(one)))})">Ver empresa y estado de cuenta</button></div>` : "";
}
function segSvcList(list) {
  // Si se está escribiendo en una celda, la lista se rehace al terminar.
  if (segEditing()) { seg.stale = true; return; }
  seg.stale = false;
  document.getElementById("seg-count").textContent = "Elige la hoja y la empresa. Escribe directo en la tabla: cada celda se guarda sola.";
  const data = segSvcData(), { found, groups } = data, none = seg.pay === "none", age = x => segAge(x) ?? -1;
  const picked = new Set(groups[seg.pay]), items = none ? groups.none : found.filter(x => picked.has(x) || seg.keep.has(x.id) || (seg.recent.has(x.id) && data.sheets.get(x) === seg.sheet));
  if (seg.pay === "due") items.sort((a, b) => age(b) - age(a));
  if (seg.recent.size && !none) items.sort((a, b) => seg.recent.has(b.id) - seg.recent.has(a.id));
  const shown = items.slice(0, seg.limit);
  const quote = t => { const total = calc(t), base = t.quote.presentation === "base"; return `<button class="seg-svc-item" onclick="segFromQuote(${t.id})"><span class="seg-svc-date">${segQuoteDate(t) ? czDate(segQuoteDate(t)) : "Sin fecha"}</span><span class="seg-svc-main"><b>${esc(czClientLabel(t).toUpperCase())}</b><small>${esc(["Cot. " + t.quote.number, t.equipment, t.serial].filter(Boolean).join(" · "))}</small></span><i class="seg-badge none">Registrar →</i><span class="seg-svc-money">${czMoney(base ? total.base : total.gross)}</span></button>`; };
  const note = { due: "Lo pendiente de pago, primero lo más antiguo.", paid: "Lo ya cobrado, del más reciente al más antiguo.", none: "Cotizaciones del portal que aún no están en la tabla. Tócala cuando el cliente apruebe y sus datos pasan solos.", all: "Todo lo registrado en esta hoja." }[seg.pay];
  const old = list.querySelector(".seg-grid"), at = old?.dataset.sheet === seg.sheet && [old.scrollLeft, old.scrollTop];
  const body = none ? (shown.length ? `<div class="seg-svcs">${shown.map(quote).join("")}</div>` : "") : shown.length || seg.fresh.length ? segGridHTML(seg.sheet, shown) : "";
  list.innerHTML = `<div id="seg-co-head"></div><div class="seg-grid-bar"><p class="seg-svc-note">${note}</p>${segIsSale(seg.sheet) || none ? "" : `<select aria-label="Columnas" onchange="segColumnsView(this.value)"><option value="">Todas las columnas</option><option value="principales" ${seg.brief ? "selected" : ""}>Solo principales</option></select>`}${none ? "" : `<button class="button outline" onclick="segAddRow(seg.sheet)">+ Agregar fila</button>`}</div>${body || `<p class="cz-empty">${seg.co ? "Nada aquí para «" + esc(seg.co) + "»." : "Nada aquí."}</p>`}${items.length > shown.length ? `<button class="button outline seg-more" onclick="seg.limit+=100;segList()">Ver más (${boardCount(items.length - shown.length)})</button>` : ""}`;
  segSvcTotals(data);
  const grid = list.querySelector(".seg-grid"); if (grid && at) [grid.scrollLeft, grid.scrollTop] = at;
}

/* ---------- Taller: los técnicos ven qué servicios están activos ---------- */
/* Apagado al publicar el 26/12/2026: Mateo pidió publicar solo el seguimiento. Para encenderlo, desplegar antes la regla
   `workshop` de firestore.rules y poner esto en true. */
let segShopOn = false;
/* Pedido del 21/12/2026. Sin montos ni datos de cobro: los técnicos leen una copia aparte (workshop), nunca los servicios. */
const segShopItem = x => ({ id: x.id, active: true, company: String(segName(x)), work: String(segGet(x, "DESCRIPCION")), plate: String(segGet(x, "PLACA")), code: String(segGet(x, "COD")), qty: String(segGet(x, "CANT")), since: String(segGet(x, "FECHA EMISION")), status: String(segGet(x, "ESTADO EQUIPO")), who: String(segGet(x, "RECEPCION")), quote: String(segGet(x, "PROFORMA / COTIZACION")), notes: String(segGet(x, "RECOMENDACION")) });
const segShopKeys = ["active", "company", "work", "plate", "code", "qty", "since", "status", "who", "quote", "notes"];
const segShopNow = () => seg.rows.filter(x => !x.skip && segIn.shop(x));
/* Desde la oficina: escribe solo lo que cambió y pasa a inactivo lo que ya salió del taller. */
function segShopSync() {
  if (!seg.shopReady || !invCanEdit() || LexStore.mode === "local" || seg.shopBusy) return;
  clearTimeout(seg.shopTimer);
  seg.shopTimer = setTimeout(async () => {
    const want = new Map(segShopNow().map(x => [x.id, segShopItem(x)])), writes = [];
    for (const [id, item] of want) { const old = seg.shop.get(id); if (!old || segShopKeys.some(k => old[k] !== item[k])) writes.push(item); }
    for (const [id, old] of seg.shop) if (old.active && !want.has(id)) writes.push({ ...Object.fromEntries(segShopKeys.map(k => [k, old[k] ?? ""])), id, active: false });
    if (!writes.length) return;
    seg.shopBusy = true;
    try { for (const item of writes) { await LexStore.adapter.saveWorkshop(item); seg.shop.set(item.id, item); } } catch (error) { console.error(error); }
    finally { seg.shopBusy = false; }
  }, 1500);
}
async function segShopRender() {
  invNavigation();
  const page = document.getElementById("page");
  page.innerHTML = `<section class="inv seg seg-shop"><div class="inv-head"><div><h1>Equipos en taller</h1><p id="seg-count">Cargando…</p></div></div>
    <div class="seg-svc-filters"><label class="seg-svc-co"><b>Buscar</b><span><input id="seg-shop-find" placeholder="Empresa, placa, código o trabajo" value="${esc(seg.shopFind || "")}" oninput="seg.shopFind=this.value;segShopList()" autocomplete="off"></span></label></div><div id="seg-list"></div></section>`;
  if (LexStore.mode === "local") {
    try { await segLoad(); } catch { return; }
    seg.shop = new Map(segShopNow().map(x => [x.id, segShopItem(x)]));
  } else if (!seg.shopStop) {
    seg.shopStop = LexStore.adapter.watchWorkshop(list => { seg.shop = new Map(list.map(d => [d.id, d])); if (seg.active) segShopList(); }, error => {
      console.error(error); const count = document.getElementById("seg-count"); if (count) count.textContent = "No se pudo cargar el taller. Revisa la conexión.";
    });
    return;
  }
  segShopList();
}
function segShopList() {
  const list = document.getElementById("seg-list"); if (!list || !seg.shop) return;
  const words = segFold(seg.shopFind || "").split(/\s+/).filter(Boolean), today = Date.parse(iso());
  const days = d => /^\d{4}-\d\d-\d\d$/.test(d) ? Math.max(0, Math.floor((today - Date.parse(d)) / 864e5)) : null;
  const items = [...seg.shop.values()].filter(t => t.active && words.every(w => segFold([t.company, t.work, t.plate, t.code, t.quote, t.who].join(" ")).includes(w))).sort((a, b) => (days(b.since) ?? -1) - (days(a.since) ?? -1));
  const total = [...seg.shop.values()].filter(t => t.active).length;
  document.getElementById("seg-count").textContent = `${boardCount(total)} ${total === 1 ? "equipo activo" : "equipos activos"}. Primero los que llevan más tiempo.`;
  list.innerHTML = items.length ? `<div class="seg-svcs">${items.map(t => `<div class="seg-svc-item seg-shop-item"><span class="seg-svc-date">${t.since ? czDate(t.since) : "Sin fecha"}<b>${segDays(days(t.since))}</b></span><span class="seg-svc-main"><b>${esc(t.company || "Sin empresa")}</b><span class="seg-shop-work">${esc(t.work || "Sin descripción")}</span><small>${esc([t.plate && "Placa " + t.plate, t.code && "Cód. " + t.code, t.qty && t.qty !== "1" && "Cant. " + t.qty, t.quote && "Cot. " + t.quote, t.who && "Lo trajo " + t.who].filter(Boolean).join(" · "))}</small>${t.notes ? `<small class="seg-shop-notes">${esc(t.notes)}</small>` : ""}</span>${t.status ? `<i class="seg-badge">${esc(t.status)}</i>` : ""}</div>`).join("")}</div>` : `<p class="cz-empty">${total ? "Nada con esa búsqueda." : "No hay equipos en taller."}</p>`;
}

/* ---------- Pendientes ---------- */
function segTodo(list, found) {
  document.getElementById("seg-count").textContent = "Lo que falta atender. Toca una tarjeta para ver su lista y un registro para abrir su ficha.";
  const rows = found.filter(x => !x.r && !x.skip), oldest = (a, b) => (segAge(b) ?? -1) - (segAge(a) ?? -1);
  // Las fechas de envío se anotan desde hace poco: antes de eso no se pide.
  const since = seg.rows.filter(x => segGet(x, "FECHA ENVIO FACTURA")).map(x => segGet(x, "FECHA EMISION")).filter(Boolean).sort()[0] || "9";
  const groups = [
    { key: "shop", tile: "En taller", title: "Equipos en taller", note: "Sin fecha de entrega. Primero los que llevan más tiempo.", rows: rows.filter(segIn.shop).sort(oldest) },
    { key: "bill", tile: "Sin factura", title: "Entregados sin factura", note: "Ya se entregaron y aún no tienen número de factura.", rows: rows.filter(x => segGet(x, "FECHA ENTREGA") && !segInvoice(x) && !segClosed.test(segGet(x, "ESTADO"))).sort(oldest) },
    { key: "send", tile: "Por enviar", title: "Facturas sin enviar", note: "Facturas por cobrar sin fecha de envío al cliente.", rows: rows.filter(x => segInvoice(x) && segOwes(x) && !segGet(x, "FECHA ENVIO FACTURA") && segGet(x, "FECHA EMISION") >= since).sort(oldest) },
    { key: "owe", tile: "Por cobrar", title: "Por cobrar, por empresa", note: "Todo lo que falta pagar. Primero la empresa que más debe; tócala para ver sus servicios. Marca servicios para sumarlos.", rows: rows.filter(segOwes).sort(oldest), money: true },
  ];
  const item = x => `<div class="seg-todo-item"><button class="seg-link" onclick="segOpen('empresa',${esc(JSON.stringify(boardKey(x)))})">${esc(segName(x))}</button><button class="seg-todo-open" onclick="segEdit('${esc(x.id)}')"><span>${esc([segGet(x, "DESCRIPCION"), segGet(x, "PLACA"), segInvoice(x) ? segGet(x, "N° FACTURA") : "", segGet(x, "PROFORMA / COTIZACION") && "Cot. " + segGet(x, "PROFORMA / COTIZACION")].filter(Boolean).join(" · ") || "Sin descripción")}</span><em>${segDays(segAge(x))}</em><b>${segAmount(x) ? czMoney(segAmount(x)) : ""}</b></button></div>`;
  // Cuatro tarjetas con el número de cada pendiente; abajo, solo la lista de la tarjeta elegida.
  const pick = groups.find(g => g.key === seg.todo) || groups.find(g => g.rows.length) || groups[0];
  const open = seg.more[pick.key], shown = open ? pick.rows : pick.rows.slice(0, 8);
  const total = pick.money ? pick.rows.reduce((n, x) => n + segCounted(x), 0) : 0;
  const tiles = groups.map(g => {
    const money = g.money ? g.rows.reduce((n, x) => n + segCounted(x), 0) : 0;
    return `<button class="seg-tile ${g.key === pick.key ? "on" : ""}" onclick="seg.todo='${g.key}';segList()"><b>${boardCount(g.rows.length)}</b><span>${g.tile}</span><em>${money ? czMoney(money) : ""}</em></button>`;
  }).join("");
  const body = pick.key === "owe" ? segOweBody(pick.rows, open)
    : (pick.rows.length ? shown.map(item).join("") : '<p class="seg-todo-none">Nada pendiente aquí. Elige otra tarjeta.</p>') + (pick.rows.length > 8 ? `<button class="button outline seg-todo-more" onclick="seg.more.${pick.key}=${!open};segList()">${open ? "Ver menos" : "Ver los " + boardCount(pick.rows.length)}</button>` : "");
  list.innerHTML = `<div class="seg-todos"><div class="seg-todo-tiles">${tiles}</div>
  <section class="seg-todo-box"><header><h2>${pick.title} <small>${boardCount(pick.rows.length)}</small></h2>${total ? `<b>${czMoney(total)}</b>` : ""}</header><p>${pick.note}</p>${body}</section>${pick.key === "owe" ? '<div id="seg-selbar"></div>' : ""}</div>`;
  if (pick.key === "owe") segSelBar();
}

/* Por cobrar agrupado por empresa: cuántos servicios, cuánto debe y desde cuándo; al tocarla se ven sus servicios. */
function segOweBody(rows, all) {
  seg.oweRows = rows;
  if (!rows.length) return '<p class="seg-todo-none">Nadie debe nada con estos filtros.</p>';
  const map = new Map();
  for (const x of rows) { const k = boardKey(x); if (!map.has(k)) map.set(k, { k, name: segName(x), rows: [] }); map.get(k).rows.push(x); }
  const companies = [...map.values()].map(g => ({ ...g, total: g.rows.reduce((n, x) => n + segCounted(x), 0), age: Math.max(-1, ...g.rows.map(x => segAge(x) ?? -1)) }))
    .sort((a, b) => b.total - a.total || b.age - a.age);
  const shown = all ? companies : companies.slice(0, 15);
  const row = x => `<div class="seg-todo-item seg-owe-item"><input type="checkbox" class="seg-check" aria-label="Marcar para sumar" data-id="${esc(x.id)}" ${seg.sel.has(x.id) ? "checked" : ""} onchange="segOweCheck('${esc(x.id)}',this.checked)"><button class="seg-todo-open" onclick="segEdit('${esc(x.id)}')"><span>${esc([segGet(x, "DESCRIPCION"), segGet(x, "PLACA"), segInvoice(x) ? segGet(x, "N° FACTURA") : "", segGet(x, "PROFORMA / COTIZACION") && "Cot. " + segGet(x, "PROFORMA / COTIZACION")].filter(Boolean).join(" · ") || "Sin descripción")}</span><em>${segDays(segAge(x))}</em><b>${segAmount(x) ? czMoney(segAmount(x)) : ""}</b></button></div>`;
  return shown.map(g => {
    const openCo = seg.coOpen.has(g.k), all = g.rows.every(x => seg.sel.has(x.id)), key = esc(JSON.stringify(g.k));
    return `<div class="seg-co ${openCo ? "open" : ""}"><div class="seg-co-head"><input type="checkbox" class="seg-check" aria-label="Marcar todos los servicios de ${esc(g.name)}" ${all ? "checked" : ""} onchange="segOweCheckCo(${key},this.checked)"><button class="seg-co-btn" onclick="segToggleCo(${key})" aria-expanded="${openCo}"><b>${esc(g.name)}</b><span>${g.rows.length} ${g.rows.length === 1 ? "servicio" : "servicios"}${g.age >= 0 ? ` · el más antiguo: <em class="${g.age > 30 ? "late" : ""}">${segDays(g.age)}</em>` : ""}</span></button><b class="seg-co-total">${czMoney(g.total)}</b></div>${openCo ? `<div class="seg-co-rows">${g.rows.map(row).join("")}<button class="seg-link seg-co-ficha" onclick="segOpen('empresa',${key})">Ver la ficha y el estado de cuenta de ${esc(g.name)} →</button></div>` : ""}</div>`;
  }).join("") + (companies.length > 15 ? `<button class="button outline seg-todo-more" onclick="seg.more.owe=${!all};segList()">${all ? "Ver menos" : "Ver las " + boardCount(companies.length) + " empresas"}</button>` : "");
}
function segToggleCo(k) { seg.coOpen.has(k) ? seg.coOpen.delete(k) : seg.coOpen.add(k); segList(); }
function segOweCheck(id, on) {
  on ? seg.sel.add(id) : seg.sel.delete(id); segSelBar();
  // La casilla de la empresa queda marcada cuando todos sus servicios lo están.
  const co = document.querySelector(`.seg-owe-item input[data-id="${CSS.escape(id)}"]`)?.closest(".seg-co");
  const head = co?.querySelector(".seg-co-head input");
  if (head) head.checked = [...co.querySelectorAll(".seg-owe-item input")].every(b => b.checked);
}
function segOweCheckCo(k, on) {
  for (const x of (seg.oweRows || []).filter(x => boardKey(x) === k)) on ? seg.sel.add(x.id) : seg.sel.delete(x.id);
  segList();
}
function segOweClear() { seg.sel.clear(); segList(); }
/* La suma de lo marcado, como al seleccionar celdas en Excel. */
function segSelBar() {
  const bar = document.getElementById("seg-selbar"); if (!bar) return;
  const marked = seg.rows.filter(x => seg.sel.has(x.id)), sum = marked.reduce((n, x) => n + segAmount(x), 0);
  bar.className = marked.length ? "seg-selbar on" : "seg-selbar";
  bar.innerHTML = marked.length ? `<span><b>${marked.length}</b> ${marked.length === 1 ? "servicio marcado" : "servicios marcados"}${new Set(marked.map(boardKey)).size > 1 ? ` de ${new Set(marked.map(boardKey)).size} empresas` : ""}</span><b class="seg-selsum">${czMoney(sum)}</b><button class="button outline sm" onclick="segOweClear()">Quitar marcas</button>` : "";
}

/* ---------- Ficha de empresa e historial de placa ---------- */
function segOpen(kind, key) {
  if (seg.busy || (segDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return;
  seg.draft = null; seg.pick = null; seg.focus = { kind, key, limit: 30 };
  segFocusRender(); window.scrollTo(0, 0);
}
function segFocusBack() { seg.focus = null; segRender(); }
const segFocusRows = () => seg.rows.filter(seg.focus.kind === "empresa" ? x => boardKey(x) === seg.focus.key : x => segPlate(x) === seg.focus.key);
const segFocusName = rows => {
  if (seg.focus.kind === "placa") return segGet(rows[0], "PLACA") || seg.focus.key;
  const names = new Map(); for (const x of rows) if (segGet(x, "EMPRESA")) names.set(segGet(x, "EMPRESA"), (names.get(segGet(x, "EMPRESA")) || 0) + 1);
  return [...names].sort((a, b) => b[1] - a[1])[0]?.[0] || segWho(rows[0]);
};
const segFormLinks = x => `<button type="button" class="button outline" onclick="segOpen('empresa',${esc(JSON.stringify(boardKey(x)))})">Ver empresa</button>${segPlate(x) ? `<button type="button" class="button outline" onclick="segOpen('placa','${esc(segPlate(x))}')">Historial de la placa</button>` : ""}`;
// Tabla corta: cada fila abre su ficha.
const segMini = (rows, columns) => `<div class="seg-table seg-mini"><table><thead><tr>${columns.map(c => `<th class="${c === "Importe" || c === "Días" ? "num" : segLong.has(c) ? "seg-long" : ""}">${esc(c === "PROFORMA / COTIZACION" ? "COTIZACIÓN" : c)}</th>`).join("")}</tr></thead><tbody>${rows.map(x => `<tr class="seg-item" onclick="segEdit('${esc(x.id)}')">${columns.map(c => c === "Importe" ? `<td class="num">${segAmount(x) ? czMoney(segAmount(x)) : ""}</td>` : c === "Días" ? `<td class="num">${segDays(segAge(x))}</td>` : c === "ESTADO" ? `<td>${segGet(x, c) ? `<span class="seg-state ${segOwes(x) ? "due" : /^CANCELADO/.test(segGet(x, c)) ? "paid" : ""}">${esc(segGet(x, c))}</span>` : ""}</td>` : `<td class="${segLong.has(c) ? "seg-long" : ""}">${segLong.has(c) ? `<div>${esc(segShow(x, c))}</div>` : esc(segShow(x, c))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const segTile = (label, value, note) => `<div class="seg-tile"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;

function segFocusRender() {
  invNavigation();
  const page = document.getElementById("page"), rows = segFocusRows(), { kind } = seg.focus;
  if (!rows.length) { seg.focus = null; return segRender(); }
  const name = segFocusName(rows), sum = set => set.reduce((n, x) => n + segCounted(x), 0), dates = rows.map(x => segGet(x, "FECHA EMISION")).filter(f => /^\d{4}/.test(f)).sort();
  const due = rows.filter(segIn.due), paid = rows.filter(segIn.paid), shop = rows.filter(x => !x.r && segInShop(x)), more = rows.length > seg.focus.limit;
  const head = (title, sub, extra) => `<div class="inv-head"><div><h1>${esc(title)}</h1><p>${sub}</p></div><div class="seg-headbuttons"><button class="button outline" onclick="segFocusBack()">← Volver</button>${extra}<button class="button outline" onclick="segExcel()">Descargar Excel</button></div></div>`;
  const list = `${segMini(rows.slice(0, seg.focus.limit), kind === "empresa" ? ["FECHA EMISION", "PROFORMA / COTIZACION", "N° FACTURA", "PLACA", "DESCRIPCION", "ESTADO", "ESTADO EQUIPO", "FECHA ENTREGA", "Importe"] : ["FECHA EMISION", "EMPRESA", "PROFORMA / COTIZACION", "N° FACTURA", "DESCRIPCION", "ESTADO", "FECHA ENTREGA", "Importe"])}${more ? `<button class="button outline seg-more" onclick="seg.focus.limit+=100;segFocusRender()">Ver más (${boardCount(rows.length - seg.focus.limit)})</button>` : ""}`;
  if (kind === "empresa") {
    const ruc = rows.map(x => segGet(x, "RUC")).find(r => /^\d{11}$/.test(r)) || "", sheets = [...new Set(rows.map(x => segGet(x, "CUENTA")))];
    const plates = new Map(); for (const x of rows) if (segPlate(x)) plates.set(segPlate(x), [segGet(x, "PLACA"), (plates.get(segPlate(x))?.[1] || 0) + 1]);
    page.innerHTML = `<section class="inv seg seg-focus">${head(name, [ruc && "RUC " + ruc, (sheets.length > 1 ? "Hojas: " : "Hoja: ") + sheets.join(", ")].filter(Boolean).map(esc).join(" · "), "")}
      <div class="seg-tiles">${segTile("Por cobrar", czMoney(sum(due)), `${boardCount(due.length)} registros`)}${segTile("Cobrado", czMoney(sum(paid)), `${boardCount(paid.length)} registros`)}${segTile("Servicios", boardCount(rows.length), dates.length ? "último: " + czDate(dates.at(-1)) : "sin fecha")}${segTile("En taller", boardCount(shop.length), shop.length ? "el más antiguo: " + segDays(Math.max(...shop.map(x => segAge(x) ?? 0))) : "ninguno")}</div>
      ${segStatementBar()}
      ${due.length ? `<h2 class="seg-sub">Por cobrar</h2>${segMini(due.sort((a, b) => (segAge(b) ?? -1) - (segAge(a) ?? -1)), ["FECHA EMISION", "N° FACTURA", "PROFORMA / COTIZACION", "O.C. / O.S. / PEDIDO", "PLACA", "DESCRIPCION", "FECHA ENVIO FACTURA", "Días", "Importe"])}` : ""}
      ${shop.length ? `<h2 class="seg-sub">En taller</h2>${segMini(shop, ["FECHA EMISION", "PLACA", "COD", "DESCRIPCION", "ESTADO EQUIPO", "Días"])}` : ""}
      ${plates.size ? `<h2 class="seg-sub">Placas atendidas <small>${boardCount(plates.size)}</small></h2><div class="seg-chips seg-plates">${[...plates].sort((a, b) => b[1][1] - a[1][1]).map(([k, [text, n]]) => `<button onclick="segOpen('placa','${esc(k)}')">${esc(text)} <small>${n}</small></button>`).join("")}</div>` : ""}
      <h2 class="seg-sub">Todos sus servicios <small>${boardCount(rows.length)}</small></h2>${list}</section>`;
  } else {
    const companies = new Map(); for (const x of rows) companies.set(boardKey(x), segName(x));
    const card = x => `<li><button class="seg-visit" onclick="segEdit('${esc(x.id)}')"><span class="seg-visit-date">${segGet(x, "FECHA EMISION") ? esc(segShow(x, "FECHA EMISION")) : "Sin fecha"}</span><span><b>${esc(segGet(x, "DESCRIPCION") || "Sin descripción")}</b>${[["Empresa", segName(x)], ["Código", segGet(x, "COD")], ["Cotización", segGet(x, "PROFORMA / COTIZACION")], ["Factura", segGet(x, "N° FACTURA")], ["Estado", segGet(x, "ESTADO")], ["Equipo", segGet(x, "ESTADO EQUIPO")], ["Entrega", segShow(x, "FECHA ENTREGA")], ["Importe", segAmount(x) ? czMoney(segAmount(x)) : ""]].filter(([, v]) => v).map(([k, v]) => `<small><i>${k}</i> ${esc(v)}</small>`).join("")}${["RECOMENDACION", "OBSERVACIONES", "DATOS ADICIONALES"].filter(c => segGet(x, c)).map(c => `<p><i>${c[0] + c.slice(1).toLowerCase()}</i> ${esc(segGet(x, c))}</p>`).join("")}</span></button></li>`;
    page.innerHTML = `<section class="inv seg seg-focus">${head("Placa " + name, [...companies].map(([k, n]) => `<button class="seg-link" onclick="segOpen('empresa',${esc(JSON.stringify(k))})">${esc(n)}</button>`).join(" · "), "")}
      <div class="seg-tiles">${segTile("Servicios", boardCount(rows.length), "registrados")}${segTile("Primero", dates.length ? czDate(dates[0]) : "—", "")}${segTile("Último", dates.length ? czDate(dates.at(-1)) : "—", dates.length ? "hace " + segDays(segAge(rows.find(x => segGet(x, "FECHA EMISION") === dates.at(-1)))) : "")}${segTile("Monto", czMoney(sum(rows)), "según lo anotado")}</div>
      <h2 class="seg-sub">Historial, del más reciente al más antiguo</h2><ol class="seg-visits">${rows.slice(0, seg.focus.limit).map(card).join("")}</ol>${more ? `<button class="button outline seg-more" onclick="seg.focus.limit+=100;segFocusRender()">Ver más (${boardCount(rows.length - seg.focus.limit)})</button>` : ""}</section>`;
  }
}

/* ---------- Estado de cuenta para el cliente ---------- */
/* Pedido de Mateo del 23/12/2026: un solo cuadro con estas columnas, en este orden: N° de servicio, FECHA, COTIZACION, COD,
   FACTURA, PLACA (opcional), DESCRIPCION DEL SERVICIO, IMPORTE, BONIFICACION (opcional), TOTAL A PAGAR y ESTADO (PENDIENTE DE
   PAGO o CANCELADO). Entra lo pendiente y lo cancelado desde la fecha elegida. Los servicios de una misma factura van juntos,
   con la factura y el estado en una sola celda. Antes de descargar se revisa en una tabla editable: se corrige cualquier celda y
   se agregan o quitan filas, solo en el documento (el registro no cambia). Se elige la cuenta: LEXSAN Radiadores S.A.C. o Sandra
   López. Con el logo, título «EMPRESA - RUC» y «ACTUALIZADO . FECHA». Sale en imagen (para WhatsApp), Excel o PDF. */
const segBilled = x => ["TOTAL", "PRECIO", "SUBTOTAL SIN IGV", "PRECIO CON DESCUENTO"].map(c => segGet(x, c)).find(n => typeof n === "number" && n > 0) || 0;
const segMonthStart = back => { const d = new Date(Date.UTC(+iso().slice(0, 4), +iso().slice(5, 7) - 1 - back, 1)); return d.toISOString().slice(0, 10); };
const segStCols = [
  ["N°", "n", 5], ["FECHA", "date", 12], ["COTIZACION", "quote", 12], ["COD", "code", 9], ["FACTURA", "invoice", 13], ["PLACA", "plate", 11],
  ["DESCRIPCION DEL SERVICIO", "text", 48], ["IMPORTE", "amount", 13], ["BONIFICACION", "bonus", 14], ["TOTAL A PAGAR", "total", 14], ["ESTADO", "state", 20],
];
const segStMoney = new Set(["amount", "bonus", "total"]), segStJoined = new Set(["invoice", "state"]);
const segStOptional = [["plate", "Placa"], ["bonus", "Bonificación"]];
const segStStates = ["PENDIENTE DE PAGO", "CANCELADO"];
const segStPayers = [["sac", "LEXSAN Radiadores S.A.C."], ["sandra", "Sandra López"]];
const segStOff = () => new Set(JSON.parse(localStorage.getItem("lexsan_estado_cuenta_sin") || "[]"));
const segStCompany = a => /LEXSAN|S\.?\s*A\.?\s*C\b/.test(String(a.holder || "").toUpperCase());
function segStToggle(key, on) { const off = segStOff(); on ? off.delete(key) : off.add(key); localStorage.setItem("lexsan_estado_cuenta_sin", JSON.stringify([...off])); segStRefresh(); }
/* Las cuentas salen del catálogo privado (los números nunca van en el código): las de la S.A.C. por su emisor o su titular,
   las de Sandra López por su titular. Una cuenta del Banco de la Nación sale como cuenta de detracciones. */
function segStAccounts(payer) {
  const mine = payer === "sandra" ? a => a.issuer === "sandra" || (/SANDRA/.test(String(a.holder || "").toUpperCase()) && !segStCompany(a)) : a => a.issuer === "sac" || segStCompany(a);
  return libraryBankAccounts().filter(mine).map(a => ({ ...bankSnapshot(a), kind: a.kind || (/NACI[OÓ]N/i.test(a.bank) ? "detraccion" : "") })).filter(a => a.account);
}
function segStatementBar() {
  seg.focus.from ??= segMonthStart(1); seg.focus.payer ??= "sac";
  const off = segStOff();
  return `<div class="seg-statement"><div><b>Estado de cuenta para enviar</b><small>Lo pendiente de pago y lo cancelado desde la fecha elegida. Revísalo abajo antes de descargar.</small></div>
    <label>Cancelados desde <input type="date" id="seg-st-from" value="${esc(seg.focus.from)}" onchange="seg.focus.from=this.value;segStRefresh()"></label>
    <label>Cuenta <select id="seg-st-payer" onchange="seg.focus.payer=this.value;segStRefresh()">${segStPayers.map(([id, label]) => `<option value="${id}"${seg.focus.payer === id ? " selected" : ""}>${label}</option>`).join("")}</select></label>
    <span class="seg-st-opt">Opcionales${segStOptional.map(([key, label]) => `<label><input type="checkbox" id="seg-st-${key}" ${off.has(key) ? "" : "checked"} onchange="segStToggle('${key}',this.checked)"> ${label}</label>`).join("")}</span>
    <div class="seg-statement-btns"><button class="button" aria-label="Estado de cuenta en imagen" onclick="segStatement('png')">Imagen</button><button class="button outline" aria-label="Estado de cuenta en Excel" onclick="segStatement('xlsx')">Excel</button><button class="button outline" aria-label="Estado de cuenta en PDF" onclick="segStatement('pdf')">PDF</button></div>
    ${segStEditor()}</div>`;
}
/* Filas que propone el registro: fecha de llegada (o de emisión), importe facturado y bonificación (COMISION, «BNF:» o la
   diferencia con el precio con descuento). */
function segStRows() {
  const all = segFocusRows(), from = seg.focus.from || "";
  const day = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : "", plain = v => String(v ?? "").trim().replace(/^0+$/, ""), num = v => typeof v === "number" && v > 0 ? v : "";
  const rows = all.filter(x => !x.skip && (segIn.due(x) || (segIn.paid(x) && String(day(segGet(x, "FECHA PAGO")) || segGet(x, "FECHA EMISION")) >= from)))
    .map(x => {
      const extra = String(segGet(x, "DATOS ADICIONALES")), amount = segBilled(x), disc = num(segGet(x, "PRECIO CON DESCUENTO"));
      // La fecha de llegada se anotó en el traslado como «FECHA DE LLEGADA: …» y el beneficio como «BNF: …».
      const arrived = (/LLEGADA:\s*(\d{4}-\d\d-\d\d)/.exec(extra.replace(/F ECHA/g, "FECHA")) || [])[1], bnf = /BNF:\s*([\d.]+)/.exec(extra);
      const bonus = num(segGet(x, "COMISION")) || (bnf ? Number(bnf[1]) : "") || (amount && disc && amount > disc ? segRound(amount - disc) : "");
      return { date: day(arrived || "") || day(segGet(x, "FECHA EMISION")), quote: plain(segGet(x, "PROFORMA / COTIZACION")), code: plain(segGet(x, "COD")), invoice: plain(segGet(x, "N° FACTURA")),
        plate: plain(segGet(x, "PLACA")), text: plain(segGet(x, "DESCRIPCION")), amount: amount || "", bonus, state: segIn.due(x) ? segStStates[0] : segStStates[1] };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  // Los servicios de una misma factura quedan seguidos, en el lugar del primero.
  const out = [], seen = new Map();
  for (const r of rows) { const k = segStKey(r); if (k && seen.has(k)) seen.get(k).push(r); else { const g = [r]; if (k) seen.set(k, g); out.push(g); } }
  return out.flat();
}
const segStKey = r => String(r.invoice || "").toUpperCase().replace(/\s+/g, "");
function segSt() { const f = seg.focus; if (!f.st || f.st.from !== f.from) f.st = { from: f.from, rows: segStRows() }; return f.st; }
/* Filas listas para el documento: número, total a pagar y cuántas filas ocupa cada factura (servicios seguidos de la misma factura). */
function segStFinal() {
  const off = segStOff(), list = segSt().rows.map((r, i) => {
    const bonus = off.has("bonus") ? "" : r.bonus;
    return { ...r, n: i + 1, bonus, total: segRound((Number(r.amount) || 0) - (Number(bonus) || 0)), span: 1 };
  });
  list.forEach((r, i) => { const k = segStKey(r); if (k && i && segStKey(list[i - 1]) === k) { r.span = 0; let j = i - 1; while (!list[j].span) j--; list[j].span++; } });
  return list;
}
function segStatementData() {
  const all = segFocusRows(), name = segFocusName(all), ruc = all.map(x => segGet(x, "RUC")).find(r => /^\d{11}$/.test(r)) || "";
  const off = segStOff(), cols = segStCols.filter(([, key]) => !off.has(key)), rows = segStFinal();
  const sum = (list, k) => segRound(list.reduce((n, r) => n + (Number(r[k]) || 0), 0));
  const payer = seg.focus.payer || "sac", issuer = db.quoteLibrary?.issuers?.find(i => i.id === "sac");
  return { name, ruc, from: seg.focus.from || "", rows, cols, sums: { amount: sum(rows, "amount"), bonus: sum(rows, "bonus"), total: sum(rows, "total") },
    dueTotal: sum(rows.filter(r => r.state !== segStStates[1]), "total"), payer, payerName: segStPayers.find(p => p[0] === payer)?.[1] || "", all: segStAccounts(payer),
    accounts: segStAccounts(payer).filter(a => !seg.focus.accOff?.has(bankKey(a))), issuer };
}
/* Tabla editable: lo que se cambia aquí sale en el documento y no toca el registro. */
function segStEditor() {
  const d = segStatementData(), input = (r, i, key) => {
    const on = `oninput="segStSet(${i},'${key}',this.value)"`;
    if (key === "n") return `<td class="n">${r.n}</td>`;
    if (key === "total") return `<td class="num">${czMoney(r.total)}</td>`;
    if (key === "state") return `<td><select aria-label="Estado ${r.n}" onchange="segStSet(${i},'state',this.value)">${segStStates.map(s => `<option${s === r.state ? " selected" : ""}>${s}</option>`).join("")}</select></td>`;
    if (key === "date") return `<td><input type="date" aria-label="Fecha ${r.n}" value="${esc(r.date)}" ${on}></td>`;
    if (segStMoney.has(key)) return `<td><input type="number" step="0.01" min="0" aria-label="${key === "amount" ? "Importe" : "Bonificación"} ${r.n}" value="${esc(r[key])}" onchange="segStSet(${i},'${key}',this.value)"></td>`;
    return `<td class="${key}"><input aria-label="${esc(segStCols.find(c => c[1] === key)[0])} ${r.n}" value="${esc(r[key])}" ${on}${key === "invoice" ? ' onchange="segStRefresh()"' : ""}></td>`;
  };
  return `<div class="seg-st-edit" id="seg-st-edit"><div class="seg-st-scroll"><table><thead><tr>${d.cols.map(([label]) => `<th>${label}</th>`).join("")}<th></th></tr></thead>
    <tbody>${d.rows.map((r, i) => `<tr>${d.cols.map(([, key]) => input(r, i, key)).join("")}<td><button class="seg-st-del" aria-label="Quitar fila ${r.n}" title="Quitar del documento" onclick="segStDel(${i})">×</button></td></tr>`).join("")}</tbody>
    <tfoot><tr>${d.cols.map(([, key], i) => `<td class="${segStMoney.has(key) ? "num" : ""}">${segStMoney.has(key) ? czMoney(d.sums[key]) : i === 0 ? "TOTAL" : ""}</td>`).join("")}<td></td></tr></tfoot></table></div>
    <div class="seg-st-foot"><button class="button outline" onclick="segStAdd()">+ Agregar fila</button><span>Pendiente de pago: <b>${czMoney(d.dueTotal)}</b></span></div>
    <div class="seg-st-accounts"><b>Cuentas que salen en el documento</b>${d.all.length ? d.all.map(a => `<label><input type="checkbox" ${seg.focus.accOff?.has(bankKey(a)) ? "" : "checked"} onchange="segStAcc(${esc(JSON.stringify(bankKey(a)))},this.checked)"><span>${segStAccount(a, true)} <small>· ${esc(a.holder)}</small></span></label>`).join("") : `<small>No hay cuentas de ${esc(d.payerName)} en el catálogo.</small>`}</div></div>`;
}
function segStRefresh() {
  // Al reemplazar la tabla, la celda que tenía el foco dispara «change» otra vez: se ignora mientras se redibuja.
  const box = document.getElementById("seg-st-edit"); if (!box || seg.stDrawing) return;
  seg.stDrawing = true; const t = document.createElement("div"); t.innerHTML = segStEditor();
  try { box.replaceChildren(...t.firstElementChild.childNodes); } finally { seg.stDrawing = false; }
}
function segStSet(i, key, value) { const r = segSt().rows[i]; if (!r) return; r[key] = segStMoney.has(key) ? (value === "" ? "" : Number(value)) : value; if (segStMoney.has(key) || key === "state") segStRefresh(); }
function segStAdd() {
  segSt().rows.push({ date: iso(), quote: "", code: "", invoice: "", plate: "", text: "", amount: "", bonus: "", state: segStStates[0] }); segStRefresh();
  document.querySelector("#seg-st-edit tbody tr:last-child input:not([type=date])")?.focus();
}
function segStAcc(key, on) { const off = seg.focus.accOff ||= new Set(); on ? off.delete(key) : off.add(key); }
function segStDel(i) { segSt().rows.splice(i, 1); segStRefresh(); }
const segStDate = v => v ? czDate(v) : "";
const segStCell = (r, key) => key === "date" ? segStDate(r.date) : segStMoney.has(key) ? (r[key] === "" ? "" : czMoney(r[key])) : r[key];
const segStTitle = d => d.name + (d.ruc ? " - " + d.ruc : "");
function segStAccount(a, html) {
  const e = html ? esc : String, b = s => html ? `<b>${esc(s)}</b>` : s;
  return a.kind === "detraccion" ? `${b(a.bank)} · Cta. de detracciones ${e(a.account)}` : `${b(a.bank)} ${e(a.currency)} · Cta. ${e(a.account)}${a.cci ? " · CCI " + e(a.cci) : ""}`;
}
function segStatementHTML(d, shot) {
  const holders = [...new Set(d.accounts.map(a => a.holder))], first = d.cols.findIndex(([, key]) => segStMoney.has(key)), at = d.cols.findIndex(([, key]) => key === "total");
  const cls = key => segStMoney.has(key) ? "num" : key === "text" ? "desc" : key === "plate" ? "plate" : key === "state" ? "state" : key === "n" ? "n" : "";
  const td = (r, key) => segStJoined.has(key) && !r.span ? "" : `<td class="${cls(key)}${key === "state" ? (r.state === segStStates[1] ? " paid" : " due") : ""}"${segStJoined.has(key) && r.span > 1 ? ` rowspan="${r.span}"` : ""}>${esc(segStCell(r, key))}</td>`;
  const stamp = "ACTUALIZADO . FECHA " + czDate(iso()).replace(/\//g, "-");
  return `<div class="sheet seg-sheet ${shot ? "seg-shot" : ""}"><header class="seg-st-head"><img src="${czIcon}" alt="LEXSAN"><div><b>ESTADO DE CUENTA</b><small>${stamp}</small></div></header>
    <h2 class="seg-sheet-title">${esc(segStTitle(d))}</h2>
    <table><thead><tr>${d.cols.map(([label, key]) => `<th${segStMoney.has(key) ? ' class="num"' : ""}>${label}</th>`).join("")}</tr></thead>
    <tbody>${d.rows.map(r => `<tr>${d.cols.map(([, key]) => td(r, key)).join("")}</tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="${first}">TOTAL</td>${d.cols.slice(first).map(([, key]) => segStMoney.has(key) ? `<td class="num">${czMoney(d.sums[key])}</td>` : "<td></td>").join("")}</tr>
    <tr class="due"><td colspan="${at}">PENDIENTE DE PAGO</td><td class="num">${czMoney(d.dueTotal)}</td>${d.cols.slice(at + 1).map(() => "<td></td>").join("")}</tr></tfoot></table>
    ${d.accounts.length ? `<div class="seg-sheet-pay"><b>Cuentas para el pago</b>${holders.map(h => `<p><span>Titular: ${esc(h)}</span>${d.accounts.filter(a => a.holder === h).map(a => `<i>${segStAccount(a, true)}</i>`).join("")}</p>`).join("")}</div>` : ""}
    <p class="seg-sheet-note">${d.dueTotal ? "Si ya realizó algún pago, le agradeceremos enviarnos la constancia para actualizar su cuenta." : "Su cuenta está al día. Gracias por su preferencia."}</p></div>`;
}
async function segStatement(kind) {
  if (seg.busy) return;
  const d = segStatementData();
  if (!d.rows.length) return toast("No hay servicios en el estado de cuenta: agrega una fila o cambia la fecha.");
  if (!d.accounts.length) toast(`No hay cuentas de ${d.payerName} en el catálogo: el estado de cuenta sale sin ellas.`);
  const file = ("ESTADO DE CUENTA " + d.name + " " + czDate(iso()).replace(/\//g, "-")).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() + "." + kind;
  const buttons = [...document.querySelectorAll(".seg-statement-btns button")];
  if (kind === "xlsx") {
    seg.busy = true; buttons.forEach(b => { b.disabled = true; });
    try {
      // El logo va dentro del Excel; si no se puede leer, el Excel sale igual sin él.
      const logo = await fetch(czIcon).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
      pdfDownload(new Blob([segStatementXlsx(d, logo && new Uint8Array(logo))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), file);
      toast("Excel descargado. Revisa los importes antes de enviarlo.");
    } finally { seg.busy = false; buttons.forEach(b => { b.disabled = false; }); }
    return;
  }
  const host = document.createElement("div"); host.className = "cz-export seg-export"; host.innerHTML = segStatementHTML(d, kind === "png");
  document.body.append(host); seg.busy = true; buttons.forEach(b => { b.disabled = true; });
  try {
    await Promise.all([...host.querySelectorAll("img")].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
    const { exportSheets, exportImage } = await import(new URL("assets/js/pdf-export.js", document.baseURI).href), sheet = host.querySelector(".sheet");
    pdfDownload(kind === "png" ? await exportImage(sheet) : await exportSheets([sheet], file, { blob: true, landscape: true }), file);
    toast((kind === "png" ? "Imagen descargada" : "PDF descargado") + ". Revisa los importes antes de enviarlo.");
  } catch (e) { console.error(e); toast("No se pudo crear el estado de cuenta."); }
  finally { host.remove(); seg.busy = false; buttons.forEach(b => { b.disabled = false; }); }
}
/* Excel del estado de cuenta: logo, título con empresa y RUC, columnas, TOTAL A PAGAR con fórmula (importe − bonificación),
   fila TOTAL, lo pendiente de pago (SUMIF por ESTADO) y la fecha. Las filas que se agreguen en Excel siguen el mismo cálculo. */
function segStatementXlsx(d, logo) {
  const text = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const letter = i => String.fromCharCode(65 + i), xday = v => (Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
  const last = d.cols.length, col = key => d.cols.findIndex(c => c[1] === key);
  const rows = [], merges = [];
  // Cada celda es [valor, estilo]; «d:AAAA-MM-DD» es fecha, un número es importe y «f:…» una fórmula con su valor.
  const line = (cells, height) => rows.push({ cells, height });
  const wide = (value, style, height, from = 0, to = last - 1) => { merges.push(`${letter(from)}${rows.length + 1}:${letter(to)}${rows.length + 1}`); const cells = []; cells[from] = [value, style]; for (let i = from + 1; i <= to; i++) cells[i] = ["", style]; line(cells, height); };
  // Encabezado (pedido del 23/12/2026): logo, ESTADO DE CUENTA y la fecha; debajo, la empresa y su RUC.
  wide("ESTADO DE CUENTA", 4, 30, 2);
  wide("ACTUALIZADO . FECHA " + czDate(iso()).replace(/\//g, "-"), 5, 18, 2);
  line([], 14);
  wide(segStTitle(d), 15, 22);
  line(d.cols.map(([label]) => [label, 1]), 30);
  const start = rows.length + 1, A = letter(col("amount")), B = col("bonus") >= 0 ? letter(col("bonus")) : "";
  for (const r of d.rows) {
    const at = rows.length + 1;
    const cells = d.cols.map(([, key]) => key === "date" ? [r.date ? "d:" + r.date : "", 2] : key === "total" ? [`f:${A}${at}${B ? `-${B}${at}` : ""}|${r.total}`, 3] : segStMoney.has(key) ? [r[key] === "" ? "" : r[key], 3]
      : key === "state" ? [r.state, r.state === segStStates[1] ? 18 : 17] : key === "n" ? [r.n, 16] : [r[key], 6]);
    // Servicios de una misma factura: la factura y el estado en una celda que abarca sus filas.
    d.cols.forEach(([, key], i) => { if (!segStJoined.has(key)) return; if (r.span > 1) merges.push(`${letter(i)}${at}:${letter(i)}${at + r.span - 1}`); if (!r.span) cells[i] = ["", cells[i][1]]; });
    line(cells);
  }
  const end = rows.length, first = d.cols.findIndex(([, key]) => segStMoney.has(key)), T = col("total"), S = letter(col("state"));
  const total = d.cols.map(([, key], i) => segStMoney.has(key) ? [`f:SUM(${letter(i)}${start}:${letter(i)}${end})|${d.sums[key]}`, 9] : [i === 0 ? "TOTAL" : "", 12]);
  merges.push(`A${rows.length + 1}:${letter(first - 1)}${rows.length + 1}`); line(total, 18);
  const due = d.cols.map((_, i) => i === T ? [`f:SUMIF(${S}${start}:${S}${end},&quot;${segStStates[0]}&quot;,${letter(T)}${start}:${letter(T)}${end})|${d.dueTotal}`, 9] : [i === 0 ? "PENDIENTE DE PAGO" : "", 19]);
  merges.push(`A${rows.length + 1}:${letter(T - 1)}${rows.length + 1}`); line(due, 18);
  if (d.accounts.length) {
    line([]); wide("Cuentas para el pago", 5);
    for (const a of d.accounts) wide(`${segStAccount(a)} · Titular: ${a.holder}`, 0);
  }
  const cell = ([v, st], r, i) => {
    const ref = letter(i) + r;
    if (v === "" || v == null) return st ? `<c r="${ref}" s="${st}"/>` : "";
    if (typeof v === "number") return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    if (/^d:\d{4}-\d\d-\d\d$/.test(v)) return `<c r="${ref}" s="${st}"><v>${xday(v.slice(2))}</v></c>`;
    if (v.startsWith("f:")) { const [f, val] = v.slice(2).split("|"); return `<c r="${ref}" s="${st}"><f>${f}</f><v>${val}</v></c>`; }
    return `<c r="${ref}" t="inlineStr" s="${st}"><is><t xml:space="preserve">${text(v)}</t></is></c>`;
  };
  const widths = d.cols.map(c => c[2]);
  const drawing = logo ? '<drawing r:id="rId1"/>' : "";
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${letter(last - 1)}${rows.length}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((row, r) => `<row r="${r + 1}"${row.height ? ` ht="${row.height}" customHeight="1"` : ""}>${[...row.cells].map((c, i) => c ? cell(c, r + 1, i) : "").join("")}</row>`).join("")}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>${drawing}</worksheet>`;
  const font = (extra = "") => `<font>${extra}<sz val="11"/><name val="Calibri"/></font>`, fill = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const xf = (num, fnt, fil, bor, align = "") => `<xf numFmtId="${num}" fontId="${fnt}" fillId="${fil}" borderId="${bor}" xfId="0"${num ? ' applyNumberFormat="1"' : ""} applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1"><alignment ${align}/></xf>` : "/>"}`;
  const top = 'vertical="top" wrapText="1"';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>`
    + `<fonts count="9">${font()}${font("<b/>")}${font('<b/><color rgb="FFFFFFFF"/>')}<font><b/><sz val="18"/><name val="Calibri"/></font>${font('<b/><color rgb="FFC62828"/>')}${font('<b/><color rgb="FF2E7D32"/>')}${font('<color rgb="FF5A6066"/>')}<font><b/><sz val="13"/><color rgb="FFC93800"/><name val="Calibri"/></font><font><b/><sz val="13"/><name val="Calibri"/></font></fonts>`
    + `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FF1B1D1F")}${fill("FFF3F4F6")}${fill("FFFDE7DA")}</fills>`
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF9AA1A7"/></left><right style="thin"><color rgb="FF9AA1A7"/></right><top style="thin"><color rgb="FF9AA1A7"/></top><bottom style="thin"><color rgb="FF9AA1A7"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    // 0 normal · 1 encabezado · 2 fecha · 3 importe · 4 título · 5 negrita · 6 texto · 7 (libre) · 8 (libre) · 9 total · 10 gris · 11 subtítulo · 12 etiqueta TOTAL · 13 pendiente · 14 cancelado · 15 empresa y RUC · 16 cantidad · 17 estado PENDIENTE · 18 estado CANCELADO · 19 etiqueta PENDIENTE DE PAGO
    + `<cellXfs count="20">${xf(0, 0, 0, 0)}${xf(0, 2, 2, 1, 'horizontal="center" vertical="center" wrapText="1"')}${xf(164, 0, 0, 1, 'horizontal="center" vertical="top"')}${xf(165, 0, 0, 1, top)}${xf(0, 3, 0, 0, 'vertical="center"')}${xf(0, 1, 0, 0)}${xf(0, 0, 0, 1, top)}${xf(0, 0, 0, 0)}${xf(0, 0, 0, 0)}${xf(165, 1, 3, 1)}${xf(0, 6, 0, 0)}${xf(0, 7, 0, 0)}${xf(0, 1, 3, 1, 'horizontal="left"')}${xf(0, 4, 0, 0)}${xf(0, 5, 0, 0)}${xf(0, 8, 4, 1, 'horizontal="center" vertical="center"')}${xf(0, 0, 0, 1, 'horizontal="center" vertical="top"')}${xf(0, 4, 0, 1, 'horizontal="center" vertical="center"')}${xf(0, 5, 0, 1, 'horizontal="center" vertical="center"')}${xf(0, 4, 3, 1, 'horizontal="left"')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  if (!logo) return segBook(sheet, styles, "Estado de cuenta");
  // Logo en la esquina superior izquierda (unos 66 × 60 px).
  const emu = px => Math.round(px * 9525);
  const extra = {
    "xl/worksheets/_rels/sheet1.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>',
    "xl/drawings/_rels/drawing1.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/></Relationships>',
    "xl/drawings/drawing1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>${emu(8)}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${emu(4)}</xdr:rowOff></xdr:from><xdr:ext cx="${emu(66)}" cy="${emu(60)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo LEXSAN"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(66)}" cy="${emu(60)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`,
    "xl/media/logo.png": logo,
  };
  const types = '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
  return segBook(sheet, styles, "Estado de cuenta", "", { files: extra, types });
}

/* ---------- Excel ---------- */
/* Lo que se ve (con sus filtros) sale con las 34 columnas, fechas y montos como números, para abrir en Excel o Google Sheets. */
function segExcel() {
  const rows = seg.focus ? segFocusRows() : seg.shown || [];
  if (!rows.length) return toast("No hay registros para descargar.");
  const what = seg.focus ? (seg.focus.kind === "placa" ? "placa " : "") + segFocusName(rows) : [seg.group && segGroups[seg.group][0], seg.account, seg.tab !== "all" && segTabs[seg.tab]].filter(Boolean).join(" ");
  const name = ("Seguimiento LEXSAN " + (what ? what + " " : "") + iso()).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() + ".xlsx";
  pdfDownload(new Blob([segXlsx(rows)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name);
  toast(`Excel descargado con ${boardCount(rows.length)} registros.`);
}
/* Sirve también para otra tabla con las mismas filas { v } (Compras). */
function segXlsx(rows, { columns, dates, amounts, long, name } = { columns: segColumns, dates: segDates, amounts: segAmounts, long: segLong, name: "Seguimiento" }) {
  const text = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const letter = i => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const day = d => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
  const cell = (value, r, i) => {
    const c = columns[i], ref = letter(i) + r;
    if (value === "" || value == null) return "";
    if (r > 1 && dates.has(c) && /^\d{4}-\d\d-\d\d$/.test(value)) return `<c r="${ref}" s="2"><v>${day(value)}</v></c>`;
    if (r > 1 && typeof value === "number") return `<c r="${ref}" s="${amounts.has(c) ? 3 : 0}"><v>${value}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${r === 1 ? ' s="1"' : ""}><is><t xml:space="preserve">${text(value)}</t></is></c>`;
  };
  const last = letter(columns.length - 1) + (rows.length + 1), width = c => long.has(c) ? 45 : c === "EMPRESA" ? 34 : dates.has(c) ? 13 : amounts.has(c) ? 14 : Math.max(10, Math.min(24, c.length + 3));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(c)}" customWidth="1"/>`).join("")}</cols><sheetData>${[columns, ...rows.map(x => x.v)].map((v, r) => `<row r="${r + 1}">${columns.map((_, i) => cell(v[i], r + 1, i)).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`;
  return segBook(sheet, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE7DA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>', name, `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${name}!$A$1:$${letter(columns.length - 1)}$${rows.length + 1}</definedName></definedNames>`);
}
/* Arma el .xlsx de una sola hoja. */
function segBook(sheet, styles, name, defined = "", extra = { files: {}, types: "" }) {
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${extra.types}<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>${defined}</workbook>`,
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml": styles,
    "xl/worksheets/sheet1.xml": sheet,
    ...extra.files,
  };
  return segZip(Object.entries(files).map(([name, body]) => [new TextEncoder().encode(name), typeof body === "string" ? new TextEncoder().encode(body) : body]));
}
/* ZIP sin compresión: es lo que un .xlsx necesita y no requiere librerías. */
function segZip(files) {
  const table = segZip.table ||= Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = data => { let c = 0xffffffff; for (const b of data) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const parts = [], central = []; let offset = 0;
  const header = (size, fill) => { const b = new Uint8Array(size); fill(new DataView(b.buffer)); return b; };
  for (const [name, data] of files) {
    const sum = crc(data), common = (v, at) => { v.setUint16(at, 20, true); v.setUint16(at + 2, 0x0800, true); v.setUint16(at + 4, 0, true); v.setUint16(at + 6, 0, true); v.setUint16(at + 8, 33, true); v.setUint32(at + 10, sum, true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true); v.setUint16(at + 22, name.length, true); };
    parts.push(header(30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4); }), name, data);
    central.push(header(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, offset, true); }), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0);
  return new Blob([...parts, ...central, header(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, offset, true); })]);
}
