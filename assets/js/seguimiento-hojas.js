/* Seguimiento por hojas (29/12/2026), pedido de Sandra, que llena el registro a diario:
   - Ingresos diarios, Raciemsa y Supermix van por separado; las ventas, radiador e intercooler cada una en la suya.
   - La lista es una tabla con las columnas del Excel y se escribe directo en la celda, sin abrir un formulario.
   - En las ventas se ve el código, el proveedor, el RUC, la empresa, el comprador y su celular (para llamar si no pagan).
   Los registros no cambian de forma: siguen las 34 columnas. El proveedor no es una columna del registro: en las hojas de
   venta del Excel quedó dentro de DATOS ADICIONALES como «PROVEEDOR: …», y ahí mismo se lee y se escribe. */
const segSheets = { ingreso: "Ingresos diarios", raciemsa: "Raciemsa", supermix: "Supermix", radiador: "Venta radiador", intercooler: "Venta intercooler" };
const segSheetAccount = { ingreso: "INGRESOS-LEXSAN", raciemsa: "RACIEMSA", supermix: "SUPERMIX", radiador: "VENTA RADIADOR", intercooler: "VENTA INTERCOOLER" };
const segIsSale = sheet => sheet === "radiador" || sheet === "intercooler";
const segSaleColumns = ["FECHA EMISION", "EMPRESA", "RUC", "RECEPCION", "CELULAR", "COD", "PROVEEDOR", "CANT", "DESCRIPCION", "PLACA", "PROFORMA / COTIZACION", "N° FACTURA", "SUBTOTAL SIN IGV", "PRECIO", "TOTAL", "PRECIO CON DESCUENTO", "ESTADO", "FECHA PAGO", "MEDIO PAGO", "N° OPERACION", "FECHA ENTREGA", "RECOMENDACION", "DATOS ADICIONALES"];
const segStates = ["P.PAGO", "CANCELADO", "SIN COSTO", "ANULADO"];
Object.assign(seg, { sheet: "ingreso", keep: new Set(), recent: new Set(), fresh: [], wait: new Map(), saving: new Set(), stale: false });

/* ---------- A qué hoja va cada registro y cada cotización ---------- */
// «INTERCOOLER» se escribió de muchas formas (INTERCCOLLRE, INTER COOLER…).
const segCooler = text => /INTER\s?C(?!AMB)/i.test(text) && !/RADIADOR/i.test(text);
function segOwner(name, ruc) {
  const text = segFold(name);
  for (const [type, words] of [["raciemsa", /raciemsa|racionalizacion empresarial/], ["supermix", /supermix/]]) if (words.test(text) || (ruc && ruc === czSegmentClient(type))) return type;
  return "";
}
function segSheetOf(x) {
  const account = String(segGet(x, "CUENTA")), t = x.q && db.tickets.find(t => t.id === x.q);
  if (/^VENTA /.test(account) || (t && czTypeOf(t) === "venta")) return /INTERC/.test(account) || segCooler(segGet(x, "DESCRIPCION")) ? "intercooler" : "radiador";
  return segOwner(account + " " + segGet(x, "EMPRESA"), segGet(x, "RUC")) || "ingreso";
}
const segQuoteLines = t => t.quote.lines.filter(l => l.desc);
/* Una venta con radiador e intercooler va a las dos hojas. Una cotización general de Raciemsa es de Raciemsa. */
function segQuoteSheets(t) {
  const type = czTypeOf(t);
  if (type === "venta") return new Set((segQuoteLines(t).length ? segQuoteLines(t).map(l => l.desc) : [t.equipment || ""]).map(d => segCooler(d) ? "intercooler" : "radiador"));
  return new Set([type === "general" ? segOwner(czCompany(t), t.clientId) || "ingreso" : type]);
}
const segSheetTabs = (current, count, action) => Object.entries(segSheets).map(([k, label]) => `<button aria-pressed="${current === k}" onclick="${action(k)}">${label} <small>${boardCount(count(k))}</small></button>`).join("");

/* ---------- Proveedor, dentro de DATOS ADICIONALES ---------- */
const segSupplierTag = /(^|\|)\s*PROVEEDOR:\s*([^|]*)/i;
const segField = (x, c) => c === "PROVEEDOR" ? (segSupplierTag.exec(String(segGet(x, "DATOS ADICIONALES")))?.[2] || "").trim() : segGet(x, c);
function segSupplierText(text, supplier) {
  text = String(text); supplier = supplier.replace(/\|/g, " ").trim();
  if (segSupplierTag.test(text)) return text.replace(segSupplierTag, (_, edge) => supplier ? `${edge}${edge ? " " : ""}PROVEEDOR: ${supplier} ` : edge).replace(/^\s*\|\s*|\s*\|\s*$/g, "").trim();
  return supplier ? [text.trim(), "PROVEEDOR: " + supplier].filter(Boolean).join(" | ") : text;
}

/* ---------- Tabla ---------- */
const segGridColumns = sheet => segIsSale(sheet) ? segSaleColumns : seg.brief ? segMain : segColumns;
const segGridHead = (sheet, c) => segIsSale(sheet) && c === "RECEPCION" ? "COMPRADOR" : c;
// El registro con lo que se acaba de escribir, aunque todavía se esté guardando.
const segLive = x => { const w = seg.wait.get(x.id); return w ? { ...x, v: x.v.map((v, i) => i in w ? w[i] : v) } : x; };
const segGridRow = id => seg.fresh.find(x => x.id === id) || seg.all.find(x => x.id === id);
function segCellHTML(x, c) {
  if (c === "PROVEEDOR") return esc(segField(x, c));
  const text = esc(segShow(x, c));
  if (c === "ESTADO" && text) return `<span class="seg-state ${segOwes(x) ? "due" : /^CANCELADO/.test(segGet(x, c)) ? "paid" : ""}">${text}</span>${segOwes(x) && segAge(x) !== null ? ` <small class="seg-cell-age">${segDays(segAge(x))}</small>` : ""}`;
  if (c === "EMPRESA" && !text) { const who = segWho(x); return who === "Sin empresa" ? "" : `<i class="seg-guess">${esc(who)}</i>`; }
  return segLong.has(c) && text ? `<div title="${text}">${text}</div>` : text;
}
function segGridHTML(sheet, rows) {
  const columns = segGridColumns(sheet);
  const line = (x, fresh) => `<tr class="seg-line ${fresh ? "seg-fresh" : ""}" data-id="${esc(x.id)}"><td class="seg-do">${fresh ? `<button class="button" onclick="segFreshSave('${esc(x.id)}')">Guardar</button><button class="seg-link" onclick="segFreshDrop('${esc(x.id)}')">Quitar</button><small>${segSheets[segSheetOf(x)]}</small>` : `<button class="seg-link" onclick="segEdit('${esc(x.id)}')">Ficha</button>`}</td>${columns.map(c => `<td class="${segClass(c)}" data-c="${esc(c)}" tabindex="0">${segCellHTML(segLive(x), c)}</td>`).join("")}</tr>`;
  return `<div class="seg-table seg-grid" data-sheet="${sheet}" onclick="segCellClick(event)" onkeydown="segCellKey(event)" aria-label="${segSheets[sheet]}"><table><thead><tr><th></th>${columns.map(c => `<th class="${segClass(c)}">${esc(segGridHead(sheet, c))}</th>`).join("")}</tr></thead><tbody>${seg.fresh.map(x => line(x, true)).join("")}${rows.map(x => line(x)).join("")}</tbody></table></div><datalist id="seg-cell-list"></datalist>`;
}
const segEditing = () => document.querySelector("#seg-list .seg-cell-input");
function segRefreshRow(id) {
  const x = segGridRow(id), tr = document.querySelector(`#seg-list tr[data-id="${CSS.escape(id)}"]`); if (!x || !tr) return;
  for (const td of tr.querySelectorAll("td[data-c]")) if (!td.querySelector(".seg-cell-input")) td.innerHTML = segCellHTML(segLive(x), td.dataset.c);
}

/* ---------- Escribir en la celda ---------- */
function segCellClick(e) {
  const td = e.target.closest("td[data-c]"); if (td && !e.target.closest(".seg-cell-input")) segCellEdit(td);
}
/* Como en Excel: Enter baja, Tab pasa a la derecha y Escape deja la celda como estaba. */
function segCellKey(e) {
  const td = e.target.closest("td[data-c]"); if (!td) return;
  if (!td.querySelector(".seg-cell-input")) { if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); segCellEdit(td); } return; }
  if (e.key === "Escape") { e.preventDefault(); segCellClose(td); td.focus(); return segGridSettle(); }
  if (e.key !== "Tab" && (e.key !== "Enter" || e.shiftKey)) return;
  e.preventDefault();
  const tr = td.parentElement, cells = [...tr.querySelectorAll("td[data-c]")], at = cells.indexOf(td);
  const next = e.key === "Tab" ? cells[at + (e.shiftKey ? -1 : 1)] : tr.nextElementSibling?.querySelectorAll("td[data-c]")[at];
  if (!segCellCommit(td)) return;
  if (next) segCellEdit(next); else { td.focus(); segGridSettle(); }
}
function segCellEdit(td) {
  const open = segEditing(); if (open && !segCellCommit(open.closest("td"))) return;
  const x = segGridRow(td.parentElement.dataset.id), c = td.dataset.c; if (!x) return;
  const value = String(segField(segLive(x), c)), label = `aria-label="${esc(segGridHead(seg.sheet, c))}"`;
  if (c === "ESTADO") td.innerHTML = `<select class="seg-cell-input" ${label}>${[...new Set(["", ...segStates, value])].map(s => `<option ${s === value ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>`;
  else if (segLong.has(c)) td.innerHTML = `<textarea class="seg-cell-input" rows="3" ${label}>${esc(value)}</textarea>`;
  else td.innerHTML = `<input class="seg-cell-input" ${label} value="${esc(value)}" autocomplete="off" ${segDates.has(c) && /^(\d{4}-\d\d-\d\d)?$/.test(value) ? 'type="date"' : segAmounts.has(c) ? 'inputmode="decimal"' : segSuggest.has(c) || c === "PROVEEDOR" ? 'list="seg-cell-list"' : ""}>`;
  const input = td.firstElementChild; input.dataset.start = input.value;
  if (input.getAttribute("list")) document.getElementById("seg-cell-list").innerHTML = [...new Set(seg.all.map(r => segField(r, c)).filter(Boolean))].map(o => `<option value="${esc(o)}"></option>`).join("");
  input.onblur = () => { if (td.contains(input) && segCellCommit(td)) setTimeout(segGridSettle, 250); }; // con espera: rehacer la tabla ya mismo se comería el clic en otra celda
  if (c === "ESTADO") input.onchange = () => { if (segCellCommit(td)) { td.focus(); segGridSettle(); } };
  input.focus(); if (input.type !== "date" && input.select) input.select();
  td.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function segCellClose(td) {
  const input = td.querySelector(".seg-cell-input"), x = segGridRow(td.parentElement.dataset.id);
  if (input) input.onblur = input.onchange = null;
  td.innerHTML = x ? segCellHTML(segLive(x), td.dataset.c) : "";
}
/* Pasa lo escrito al registro. Devuelve false si el dato no vale: la celda sigue abierta para corregirla. */
function segCellCommit(td) {
  const input = td.querySelector(".seg-cell-input"), c = td.dataset.c, id = td.parentElement.dataset.id, x = segGridRow(id);
  if (!input || !x) return true;
  if (input.value === input.dataset.start) { segCellClose(td); return true; }
  let value = input.value;
  if (segAmounts.has(c)) { value = segNumber(value); if (Number.isNaN(value)) { input.setAttribute("aria-invalid", "true"); toast("Revisa el monto de " + c + "."); return false; } }
  else if (!segDates.has(c)) value = value.trim().toUpperCase();
  const live = segLive(x), changes = {}, put = (column, v) => { changes[segAt[column]] = v; };
  if (c === "PROVEEDOR") put("DATOS ADICIONALES", segSupplierText(segGet(live, "DATOS ADICIONALES"), value)); else put(c, value);
  // El total con IGV se calcula solo, salvo que ya hubiera otro escrito a mano.
  if (c === "SUBTOTAL SIN IGV") { const old = segGet(live, c), total = segGet(live, "TOTAL"); if (total === "" || (typeof old === "number" && total === segRound(old * 1.18))) put("TOTAL", value === "" ? "" : segRound(value * 1.18)); }
  // Una empresa conocida completa su RUC, y al revés.
  if ((c === "EMPRESA" || c === "RUC") && value) {
    const other = c === "RUC" ? "EMPRESA" : "RUC", known = !segGet(live, other) && seg.all.find(r => String(segGet(r, c)).toUpperCase() === value && segGet(r, other));
    if (known) put(other, segGet(known, other));
  }
  const fresh = seg.fresh.includes(x);
  // En una fila nueva de ingresos, la empresa con hoja propia en el Excel va a su hoja.
  if (fresh && c === "EMPRESA" && segGet(x, "CUENTA") === "INGRESOS-LEXSAN") { const own = seg.all.find(r => segGet(r, "EMPRESA") === value && segSheetOf(r) === "ingreso" && !segGeneral.test(segGet(r, "CUENTA"))); if (own) put("CUENTA", segGet(own, "CUENTA")); }
  if (fresh) for (const [i, v] of Object.entries(changes)) x.v[i] = v;
  else seg.wait.set(id, { ...seg.wait.get(id), ...changes });
  segCellClose(td); segRefreshRow(id);
  if (!fresh) { seg.keep.add(id); segCellSave(id); }
  return true;
}
/* Guarda una fila a la vez. Lo que se escribe mientras guarda sale en la siguiente vuelta, sobre la última versión. */
async function segCellSave(id) {
  if (seg.saving.has(id)) return;
  seg.saving.add(id);
  try {
    while (seg.wait.has(id)) {
      const changes = { ...seg.wait.get(id) }, x = seg.all.find(r => r.id === id), next = { id, v: x.v.map((v, i) => i in changes ? changes[i] : v) };
      if (x.at) next.at = x.at; if (x.q) next.q = x.q;
      await segStore(next, seg.revisions.get(id) || 0);
      const wait = seg.wait.get(id); for (const i in changes) if (wait[i] === changes[i]) delete wait[i];
      if (!Object.keys(wait).length) seg.wait.delete(id);
      segMerge();
    }
  } catch (error) { seg.wait.delete(id); toast("No se guardó el cambio en la fila: " + error.message); }
  finally { seg.saving.delete(id); segRefreshRow(id); if (seg.view === "svc") segSvcTotals(); }
}
// Lo que llegó de otro usuario mientras se escribía se muestra al terminar.
function segGridSettle() { if (seg.stale && seg.active && !segEditing()) segList(); }

/* ---------- Filas nuevas: se llenan en la misma tabla y entran al registro con «Guardar» ---------- */
function segShowRows(sheet) {
  Object.assign(seg, { pick: null, draft: null, focus: null, view: "svc", sheet, pay: "due", limit: 100 });
  seg.keep.clear(); seg.recent.clear(); return segRender().then(() => window.scrollTo(0, 0));
}
async function segAddRow(sheet) {
  const values = { CUENTA: segSheetAccount[sheet], "FECHA EMISION": iso(), ESTADO: "P.PAGO", "ESTADO EQUIPO": segIsSale(sheet) ? "" : "EN T.L.R." };
  if (sheet === "raciemsa" || sheet === "supermix") { const last = seg.all.find(x => segOwner(segGet(x, "EMPRESA"), "") === sheet); if (last) Object.assign(values, { EMPRESA: segGet(last, "EMPRESA"), RUC: segGet(last, "RUC") }); }
  const x = segNew(values); seg.fresh.unshift(x);
  await segShowRows(sheet);
  const cell = document.querySelector(`#seg-list tr[data-id="${x.id}"] td[data-c="${segGet(x, "EMPRESA") ? "DESCRIPCION" : "EMPRESA"}"]`); if (cell) segCellEdit(cell);
}
function segFreshDrop(id) { seg.fresh = seg.fresh.filter(x => x.id !== id); segList(); }
/* Las filas de una misma cotización se guardan juntas. */
async function segFreshSave(id) {
  const open = segEditing(); if (seg.busy || (open && !segCellCommit(open.closest("td")))) return;
  const x = seg.fresh.find(r => r.id === id), group = x.q ? seg.fresh.filter(r => r.q === x.q) : [x];
  if (group.some(r => !segGet(r, "EMPRESA") && !segGet(r, "DESCRIPCION"))) return toast("Escribe la empresa o la descripción.");
  seg.busy = true;
  try {
    for (const r of group) { await segStore(r, 0); seg.fresh = seg.fresh.filter(f => f !== r); seg.recent.add(r.id); }
    toast(group.length > 1 ? "Guardado en " + [...new Set(group.map(r => segSheets[segSheetOf(r)]))].join(" y ") : "Registro guardado");
  } catch (error) { toast(error.message); }
  finally { seg.busy = false; segMerge(); if (seg.active && !seg.draft && !seg.pick) segList(); }
}
/* Filas de una cotización. En una venta, cada producto va en su fila: radiador e intercooler nunca se juntan. */
function segQuoteRows(t) {
  const ruc = /^\d{11}$/.test(t.clientId) ? t.clientId : "", own = ruc && seg.all.find(x => segGet(x, "RUC") === ruc && !segGeneral.test(segGet(x, "CUENTA")));
  const lines = segQuoteLines(t), type = czTypeOf(t), sale = type === "venta", total = calc(t), plate = /\b[A-Z0-9]{3}-\d{3}\b/i.exec(t.serial || "")?.[0] || "";
  const row = values => {
    const x = segNew({
      "FECHA EMISION": iso(), EMPRESA: czCompany(t).toUpperCase(), RUC: ruc, "PROFORMA / COTIZACION": t.quote.number, PLACA: plate.toUpperCase(), ESTADO: "P.PAGO",
      RECEPCION: czPerson(t).toUpperCase(), CELULAR: t.quote.customer?.phone || "", "ESTADO EQUIPO": sale ? "" : "EN T.L.R.", ...values,
    });
    x.q = t.id; return x;
  };
  const code = plate ? "" : String(t.serial || "").toUpperCase();
  if (sale) {
    const list = lines.length ? lines : [{ desc: t.equipment || "", qty: 1, price: 1 }], sum = list.reduce((n, l) => n + l.qty * l.price, 0);
    let base = 0, gross = 0;
    // El total de la cotización (con su descuento) se reparte según el importe de cada producto; el último absorbe los centavos.
    return list.map((l, i) => {
      const part = sum > 0 ? l.qty * l.price / sum : 1 / list.length, last = i === list.length - 1;
      const b = last ? segRound(total.base - base) : segRound(total.base * part), g = last ? segRound(total.gross - gross) : segRound(total.gross * part);
      base += b; gross += g;
      const own = String(l.code || "").toUpperCase(), same = plate && own.includes(plate.toUpperCase());
      return row({ CUENTA: segSheetAccount[segCooler(l.desc) ? "intercooler" : "radiador"], CANT: String(l.qty || 1), DESCRIPCION: String(l.desc).toUpperCase(), COD: same ? "" : own || code, "SUBTOTAL SIN IGV": b, TOTAL: g });
    });
  }
  const [sheet] = segQuoteSheets(t), supermix = type === "supermix";
  return [row({
    CUENTA: sheet !== "ingreso" ? segSheetAccount[sheet] : own ? segGet(own, "CUENTA") : quoteIssuer(t).id === "sac" ? "INGRESOS-LEXSAN" : "INGRESO",
    CANT: supermix || lines.length !== 1 ? "1" : String(lines[0].qty || 1), DESCRIPCION: (supermix || !lines.length ? t.equipment : lines.map(l => l.desc).join(" / ")).toUpperCase(),
    COD: code, "SUBTOTAL SIN IGV": segRound(total.base), TOTAL: segRound(total.gross),
  })];
}
window.addEventListener("beforeunload", e => { if (seg.fresh.length || seg.wait.size || segEditing()) { e.preventDefault(); e.returnValue = ""; } });
