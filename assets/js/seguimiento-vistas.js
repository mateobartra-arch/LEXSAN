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
const segPays = { due: "Deben", paid: "Pagado", none: "No registrado", all: "Todos" };
// Cotizaciones del portal que todavía no tienen su ficha en Seguimiento.
const segUnregistered = () => (typeof db === "object" && db.tickets || []).filter(t => t.quote?.number && !t.report && !segMatch(t)).sort((a, b) => segQuoteDate(b).localeCompare(segQuoteDate(a)));
function segSvcFilters() {
  const names = new Set(seg.rows.filter(x => !x.skip).map(segName)); for (const t of segUnregistered()) if (czCompany(t)) names.add(czCompany(t).toUpperCase());
  return `<div class="seg-svc-filters"><label class="seg-svc-co"><b>Empresa</b><span><input id="seg-co" list="seg-co-list" placeholder="Escribe la empresa… (también sirve placa, factura o cotización)" value="${esc(seg.co)}" oninput="seg.co=this.value;seg.limit=100;segList()" autocomplete="off"><button type="button" class="seg-co-x" id="seg-co-x" aria-label="Quitar empresa" onclick="seg.co='';document.getElementById('seg-co').value='';segList();document.getElementById('seg-co').focus()" ${seg.co ? "" : "hidden"}>×</button></span><datalist id="seg-co-list">${[...names].sort().map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist></label>
    <div class="seg-pays" role="group" aria-label="Estado de pago" id="seg-pays"></div></div>`;
}
function segSvcList(list) {
  document.getElementById("seg-count").textContent = "Elige la empresa y mira qué deben, qué pagaron y qué falta registrar.";
  const words = segFold(seg.co).split(/\s+/).filter(Boolean), hit = text => words.every(w => text.includes(w));
  const rows = seg.rows.filter(x => !x.skip && hit(x.find + " " + segFold(segName(x))));
  const quotes = segUnregistered().filter(t => hit(segFold([t.quote.number, czClientLabel(t), czPerson(t), t.equipment, t.serial].join(" "))));
  const groups = { due: rows.filter(x => !x.r && segOwes(x)), paid: rows.filter(x => /^CANCELADO/.test(segGet(x, "ESTADO"))), none: quotes, all: rows };
  const money = { due: groups.due.reduce((n, x) => n + segCounted(x), 0), paid: groups.paid.reduce((n, x) => n + segCounted(x), 0) };
  document.getElementById("seg-co-x").hidden = !seg.co;
  document.getElementById("seg-pays").innerHTML = Object.entries(segPays).map(([k, label]) => `<button class="seg-pay seg-pay-${k}" aria-pressed="${seg.pay === k}" onclick="seg.pay='${k}';seg.limit=100;segList()"><b>${label}</b><span>${boardCount(groups[k].length)} ${k === "none" ? (groups[k].length === 1 ? "cotización" : "cotizaciones") : groups[k].length === 1 ? "servicio" : "servicios"}</span>${money[k] ? `<em>${czMoney(money[k])}</em>` : ""}</button>`).join("");
  const age = x => segAge(x) ?? -1, items = seg.pay === "due" ? [...groups.due].sort((a, b) => age(b) - age(a)) : groups[seg.pay], shown = items.slice(0, seg.limit);
  // Si lo escrito es una sola empresa, se ofrece su ficha con el estado de cuenta.
  const keys = new Set(rows.map(boardKey)), one = seg.co && keys.size === 1 ? rows[0] : null;
  const head = one ? `<div class="seg-svc-co-head"><b>${esc(segName(one))}</b><span>${money.due ? "Debe " + czMoney(money.due) : "No debe nada"}</span><button class="button outline" onclick="segOpen('empresa',${esc(JSON.stringify(boardKey(one)))})">Ver empresa y estado de cuenta</button></div>` : "";
  const state = x => segOwes(x) ? `<i class="seg-badge due">Debe · ${segDays(segAge(x))}</i>` : /^CANCELADO/.test(segGet(x, "ESTADO")) ? `<i class="seg-badge paid">Pagado${segGet(x, "FECHA PAGO") ? " " + esc(segShow(x, "FECHA PAGO")) : ""}</i>` : segGet(x, "ESTADO") ? `<i class="seg-badge">${esc(segGet(x, "ESTADO"))}</i>` : "";
  const card = x => `<button class="seg-svc-item" onclick="segEdit('${esc(x.id)}')"><span class="seg-svc-date">${segGet(x, "FECHA EMISION") ? esc(segShow(x, "FECHA EMISION")) : "Sin fecha"}</span><span class="seg-svc-main"><b>${esc(segName(x))}</b><small>${esc([segGet(x, "DESCRIPCION"), segGet(x, "PLACA"), segInvoice(x) ? segGet(x, "N° FACTURA") : "", segGet(x, "PROFORMA / COTIZACION") && "Cot. " + segGet(x, "PROFORMA / COTIZACION")].filter(Boolean).join(" · ") || "Sin descripción")}</small></span>${state(x)}<span class="seg-svc-money">${segAmount(x) ? czMoney(segAmount(x)) : ""}</span></button>`;
  const quote = t => { const total = calc(t), base = t.quote.presentation === "base"; return `<button class="seg-svc-item" onclick="segFromQuote(${t.id})"><span class="seg-svc-date">${segQuoteDate(t) ? czDate(segQuoteDate(t)) : "Sin fecha"}</span><span class="seg-svc-main"><b>${esc(czClientLabel(t).toUpperCase())}</b><small>${esc(["Cot. " + t.quote.number, t.equipment, t.serial].filter(Boolean).join(" · "))}</small></span><i class="seg-badge none">Registrar →</i><span class="seg-svc-money">${czMoney(base ? total.base : total.gross)}</span></button>`; };
  const note = { due: "Primero lo más antiguo. Toca un servicio para abrir su ficha.", paid: "Lo ya cobrado, del más reciente al más antiguo.", none: "Cotizaciones del portal que aún no tienen ficha. Tócala cuando el cliente apruebe y sus datos pasan solos.", all: "Todos los servicios registrados." }[seg.pay];
  list.innerHTML = `${head}<p class="seg-svc-note">${note}</p>${shown.length ? `<div class="seg-svcs">${shown.map(seg.pay === "none" ? quote : card).join("")}</div>` : `<p class="cz-empty">${seg.co ? "Nada aquí para «" + esc(seg.co) + "»." : "Nada aquí."}</p>`}${items.length > shown.length ? `<button class="button outline seg-more" onclick="seg.limit+=100;segList()">Ver más (${boardCount(items.length - shown.length)})</button>` : ""}`;
}

/* ---------- Taller: los técnicos ven qué servicios están activos ---------- */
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
    page.innerHTML = `<section class="inv seg seg-focus">${head(name, [ruc && "RUC " + ruc, (sheets.length > 1 ? "Hojas: " : "Hoja: ") + sheets.join(", ")].filter(Boolean).map(esc).join(" · "), due.length ? '<button class="button" onclick="segStatement()">Estado de cuenta PDF</button>' : "")}
      <div class="seg-tiles">${segTile("Por cobrar", czMoney(sum(due)), `${boardCount(due.length)} registros`)}${segTile("Cobrado", czMoney(sum(paid)), `${boardCount(paid.length)} registros`)}${segTile("Servicios", boardCount(rows.length), dates.length ? "último: " + czDate(dates.at(-1)) : "sin fecha")}${segTile("En taller", boardCount(shop.length), shop.length ? "el más antiguo: " + segDays(Math.max(...shop.map(x => segAge(x) ?? 0))) : "ninguno")}</div>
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

/* ---------- Estado de cuenta en PDF ---------- */
async function segStatement() {
  if (seg.busy) return;
  const rows = segFocusRows(), name = segFocusName(rows), ruc = rows.map(x => segGet(x, "RUC")).find(r => /^\d{11}$/.test(r)) || "";
  const due = rows.filter(x => segIn.due(x) && !x.skip).sort((a, b) => String(segGet(a, "FECHA EMISION")).localeCompare(String(segGet(b, "FECHA EMISION"))));
  const total = due.reduce((n, x) => n + segAmount(x), 0), button = document.querySelector("[onclick='segStatement()']");
  const host = document.createElement("div"); host.className = "cz-export";
  host.innerHTML = `<div class="sheet seg-sheet"><header><img src="${czIcon}" alt=""><div><b>LEXSAN RADIADORES</b><small>Especialistas en intercambio térmico · Arequipa</small></div><p><b>Estado de cuenta</b>al ${czDate(iso())}</p></header>
    <div class="seg-sheet-client"><span>Cliente</span><b>${esc(name)}</b>${ruc ? `<span>RUC ${esc(ruc)}</span>` : ""}</div>
    <table><thead><tr><th>Fecha</th><th>Factura</th><th>Cotización</th><th>O.C. / O.S.</th><th>Placa</th><th>Descripción</th><th class="num">Importe</th></tr></thead><tbody>${due.map(x => `<tr><td>${esc(segShow(x, "FECHA EMISION"))}</td><td>${esc(segInvoice(x) ? segGet(x, "N° FACTURA") : "")}</td><td>${esc(segGet(x, "PROFORMA / COTIZACION"))}</td><td>${esc(segGet(x, "O.C. / O.S. / PEDIDO"))}</td><td>${esc(segGet(x, "PLACA"))}</td><td>${esc(segGet(x, "DESCRIPCION"))}</td><td class="num">${czMoney(segAmount(x))}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="6">Total pendiente (${due.length} ${due.length === 1 ? "servicio" : "servicios"})</td><td class="num">${czMoney(total)}</td></tr></tfoot></table>
    <p class="seg-sheet-note">Si ya realizó algún pago, le agradeceremos enviarnos la constancia para actualizar su cuenta.</p></div>`;
  document.body.append(host); seg.busy = true; if (button) { button.disabled = true; button.textContent = "Generando PDF…"; }
  try {
    await Promise.all([...host.querySelectorAll("img")].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
    const { exportSheets } = await import(new URL("assets/js/pdf-export.js", document.baseURI).href);
    const file = ("ESTADO DE CUENTA " + name + " " + czDate(iso()).replace(/\//g, "-")).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() + ".pdf";
    pdfDownload(await exportSheets([...host.querySelectorAll(".sheet")], file, { blob: true }), file);
    toast("PDF descargado. Revisa los importes antes de enviarlo.");
  } catch (e) { console.error(e); toast("No se pudo crear el PDF."); }
  finally { host.remove(); seg.busy = false; if (button) { button.disabled = false; button.textContent = "Estado de cuenta PDF"; } }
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
function segXlsx(rows) {
  const text = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const letter = i => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const day = d => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
  const cell = (value, r, i) => {
    const c = segColumns[i], ref = letter(i) + r;
    if (value === "" || value == null) return "";
    if (r > 1 && segDates.has(c) && /^\d{4}-\d\d-\d\d$/.test(value)) return `<c r="${ref}" s="2"><v>${day(value)}</v></c>`;
    if (r > 1 && typeof value === "number") return `<c r="${ref}" s="${segAmounts.has(c) ? 3 : 0}"><v>${value}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${r === 1 ? ' s="1"' : ""}><is><t xml:space="preserve">${text(value)}</t></is></c>`;
  };
  const last = letter(segColumns.length - 1) + (rows.length + 1), width = c => segLong.has(c) ? 45 : c === "EMPRESA" ? 34 : segDates.has(c) ? 13 : segAmounts.has(c) ? 14 : Math.max(10, Math.min(24, c.length + 3));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${segColumns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(c)}" customWidth="1"/>`).join("")}</cols><sheetData>${[segColumns, ...rows.map(x => x.v)].map((v, r) => `<row r="${r + 1}">${segColumns.map((_, i) => cell(v[i], r + 1, i)).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`;
  const files = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Seguimiento" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Seguimiento!$A$1:$${letter(segColumns.length - 1)}$${rows.length + 1}</definedName></definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE7DA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/worksheets/sheet1.xml": sheet,
  };
  return segZip(Object.entries(files).map(([name, body]) => [new TextEncoder().encode(name), new TextEncoder().encode(body)]));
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
