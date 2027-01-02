/* Cotizador LEXSAN: el portal se reduce a hacer cotizaciones.
   La cotización se edita directamente sobre la hoja, con el mismo diseño del PDF:
   general, venta y Raciemsa (membrete S.A.C.), Supermix (membrete de la persona natural).
   El PDF se genera desde la misma plantilla en modo de solo lectura.
   Ningún cliente, precio, dirección ni cuenta está escrito en este archivo: salen
   del catálogo privado (quoteLibrary) y de los datos de cada cotización. */
const cz = { view: "home", id: null, search: "", filter: "all", fresh: null };
const czTypes = {
  general: { title: "Cotización general", short: "General", hint: "Servicios · total con IGV" },
  venta: { title: "Cotización de venta", short: "Venta", hint: "Una sola hoja · total con IGV" },
  supermix: { title: "Cotización Supermix", short: "Supermix", hint: "Desglose de costos · 16 % · sin IGV" },
  raciemsa: { title: "Cotización Raciemsa", short: "Raciemsa", hint: "Solo base imponible · crédito 30 días" },
  // Se arma en informe.js; usa la misma lista, hoja editable y descarga.
  informe: { title: "Informe técnico Supermix", short: "Informes", hint: "Evaluación final · con fotos" },
};
// General y venta son la misma familia (S.A.C., con IGV): comparten historial y precios.
const czFamily = type => (type === "venta" ? "general" : type);
const czWithIgv = type => type === "general" || type === "venta";
// En la hoja, ATENCION es la empresa y CLIENTE la persona. Ninguno es obligatorio.
const czCompany = t => String(t.quote?.newClient?.name ?? db.clients.find(c => c.id === t.clientId)?.name ?? "").trim();
const czPerson = t => String(t.quote?.customer?.contact || "").trim().replace(/^ing\.?$/i, "");
const czClientLabel = t => czCompany(t) || czPerson(t) || "Sin nombre";
const czIcons = {
  general: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
  supermix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h2l1-6h9l2 6h4"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 11l2-5h4l2 5"/></svg>',
  venta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-1.5 12h-13z"/><path d="M9 7a3 3 0 0 1 6 0"/><path d="M9 12h6"/></svg>',
  informe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H6v17h12V4h-3"/><path d="M9 2.5h6v3.5H9zM9 13l2 2 4-4"/></svg>',
  raciemsa: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="13" height="9" rx="1"/><path d="M15 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
};
const czGroups = ["Materiales", "Equipos utilizados", "Mano de obra", "Suministros"];
const czIcon = "assets/img/lexsan-r.png";
const czFooterText = "Si usted tiene alguna consulta sobre la cotización, agradeceremos ponerse en contacto con nosotros Estamos a su disposición y a la espera de su orden.";

function czSegmentClient(type) {
  if (type === "informe") type = "supermix";
  if (czWithIgv(type)) return null;
  const entry = Object.entries(db.quoteLibrary?.profiles || {}).find(([, p]) =>
    p.segment === type || new RegExp(type, "i").test(String(p.button || "")));
  return entry && db.clients.some(c => c.id === entry[0]) ? entry[0] : null;
}
function czTypeOf(t) {
  if (t.quote.czType) return t.quote.czType;
  for (const type of ["supermix", "raciemsa"]) if (czSegmentClient(type) === t.clientId) return type;
  return "general";
}
const czNum = n => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const czMoney = n => "S/ " + Number(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const czDate = isoDate => { const [y, m, d] = String(isoDate || iso()).split("-"); return d + "/" + m + "/" + y; };

/* ---------- Inicio ---------- */
function czHome() {
  const q = cz.search.trim().toLowerCase(), f = cz.filter || "all";
  const all = db.tickets.filter(t => (t.kind === "cotizacion" || t.report || t.quote?.number) && t !== cz.fresh);
  const rows = all.filter(t => f === "all" || czTypeOf(t) === f)
    .filter(t => !q || [t.quote?.number, t.report?.number, czClientLabel(t), t.equipment, t.serial].join(" ").toLowerCase().includes(q))
    .sort((a, b) => String(b.createdAt || b.received).localeCompare(String(a.createdAt || a.received)) || b.id - a.id)
    .slice(0, 100);
  // Pestañas a modo de carpetas: cada tipo con sus cotizaciones.
  const tabs = [["all", "Todas", all.length], ...Object.entries(czTypes).map(([k, x]) => [k, x.short, all.filter(t => czTypeOf(t) === k).length])]
    .map(([k, label, n]) => `<button role="tab" aria-selected="${f === k}" class="${f === k ? "on" : ""}" onclick="cz.filter='${k}';czRender()">${label} <small>${n}</small></button>`).join("");
  const buttons = Object.entries(czTypes).map(([type, x]) => {
    const missing = !czWithIgv(type) && !czSegmentClient(type);
    return `<button class="cz-type cz-type-${type}" ${missing ? "disabled title=\"El cliente no está registrado en el catálogo\"" : ""} onclick="czNew('${type}')"><i>${czIcons[type]}</i><b>${esc(x.title)}</b><span>${esc(missing ? "No disponible" : x.hint)}</span><em>${missing ? "" : "Crear →"}</em></button>`;
  }).join("");
  return `<section class="cz">
    <h1>Nueva cotización</h1>
    <p class="cz-sub">Elige el tipo. Se abre la hoja tal como sale en el PDF: escribe sobre ella y descárgala.</p>
    <div class="cz-types">${buttons}</div>
    <div class="cz-tabs" role="tablist">${tabs}</div>
    <div class="cz-listhead"><h2>${f === "all" ? "Cotizaciones recientes" : f === "informe" ? "Informes técnicos" : "Cotizaciones " + esc(czTypes[f]?.short || "")}</h2><input id="cz-search" placeholder="Buscar por número, cliente, equipo o placa" value="${esc(cz.search)}" oninput="cz.search=this.value;czRenderKeep('cz-search')"></div>
    <div class="cz-list">${rows.length ? `<table><thead><tr><th>N.º</th><th>Fecha</th><th>Cliente</th><th>Servicio / equipo</th><th class="num">Total</th><th></th></tr></thead><tbody>${rows.map(t => {
      const v = calc(t), base = t.quote.presentation === "base";
      return `<tr><td>${t.report ? `<b class="cz-no">Inf. ${esc(t.report.number)}</b>` : t.quote.number ? `<b class="cz-no">${esc(t.quote.number)}</b>` : `<span class="cz-draft">Borrador</span><small class="cz-next">próx. ${esc(czNextLabel(t))}</small>`}</td><td>${esc(czDate(t.quote.date || t.received))}</td><td><b class="cz-client">${esc(czClientLabel(t))}</b><small>${esc(czTypes[czTypeOf(t)]?.short || "")}</small></td><td class="cz-muted">${esc(t.equipment || "")}${t.serial ? " · " + esc(t.serial) : ""}</td><td class="num">${t.report ? "" : `${czMoney(base ? v.base : v.gross)}<small>${base ? "sin IGV" : "con IGV"}</small>`}</td><td class="cz-actions"><button class="button outline sm" onclick="czOpen(${t.id})">Abrir</button><button class="button ghost sm" onclick="czCopy(${t.id})">Copiar</button>${t.quote.number && LexSession.user?.role !== "tecnico" ? `<button class="button ghost sm" title="Pasar a seguimiento" onclick="segFromQuote(${t.id})">Seguimiento</button>` : ""}<button class="button ghost sm cz-del" title="Eliminar" onclick="czDelete(${t.id})">Eliminar</button></td></tr>`;
    }).join("")}</tbody></table>` : `<p class="cz-empty">${f === "all" ? "Aún no hay cotizaciones." : f === "informe" ? "Aún no hay informes." : "Aún no hay cotizaciones de este tipo."}</p>`}</div>
  </section>`;
}

/* ---------- Crear, abrir, copiar ---------- */
function czDefaults(type) {
  return type === "supermix"
    ? { payment: "Crédito 30 días.", taxes: "Agregar 18% IGV.", deadline: "01 días", place: "Taller Lexsan Radiadores", validity: "07 Dias", warranty: "" }
    : { payment: "Contado", taxes: czWithIgv(type) ? "Incluye 18 % igv" : "No Incluye 18 % igv", deadline: "01 Dias habiles", place: "Taller Lexsan Radiadores", validity: "07 Dias", warranty: "" };
}
function czBlank(type) {
  return {
    id: LexStore.nextId(db), kind: "cotizacion", requiresOT: false, clientId: "", equipment: "", serial: "", productCode: "",
    received: iso(), createdAt: new Date().toISOString(), status: "evaluacion",
    eval: { condition: "", findings: "", fixes: "", photos: [] },
    quote: { number: "", version: 1, pricingMode: "items", czType: type, date: iso(),
      lines: type === "supermix" ? [] : [{ desc: "", qty: 1, price: 0 }], discount: 0, gross: null,
      conditions: czDefaults(type), terms: "", annex: { title: "", body: "", notes: "" }, customer: {},
      seller: structuredClone(db.quoteLibrary?.seller || {}) },
    vehicle: { brand: "", model: "" },
    work: { responsible: "", start: "", finished: "", qc: false, delivered: "", progress: [] },
    doc: { type: "", number: "", date: "" }, paid: 0, payments: [], receipts: [], events: [],
  };
}
function czUseClient(t, id) {
  if (t.clientId === id) return;
  const profile = db.quoteLibrary?.profiles?.[id] || {}, type = czTypeOf(t);
  t.clientId = id;
  applyClientProfile(t, profile);
  if (type !== "supermix") { t.quote.format = "standard"; delete t.quote.letter; }
  if (czWithIgv(type)) t.quote.presentation = "total";
  if (type === "supermix" && t.quote.overheadPercent === undefined) t.quote.overheadPercent = 16;
  if (profile.paymentDays) t.quote.conditions.payment = type === "supermix" ? "Crédito " + profile.paymentDays + " días." : "Credito " + profile.paymentDays + " Dias";
  const c = db.clients.find(x => x.id === id);
  t.quote.customer = { contact: profile.contact || c?.contact || "", phone: c?.phone || "" };
  if (profile.unitPrefix && !t.serial) t.serial = profile.unitPrefix;
}
function czNew(type) {
  const t = czBlank(type);
  if (!czWithIgv(type)) {
    const id = czSegmentClient(type);
    if (!id) return toast("Ese cliente no está registrado.");
    czUseClient(t, id);
    if (type === "informe") infInit(t);
    if (type === "supermix") { const set = czCostSets().find(x => x.default) || czCostSets()[0]; if (set) t.quote.lines = czSetLines(set); }
  } else {
    t.quote.bankAccounts = defaultBankAccounts(quoteIssuer(t).id);
    t.quote.presentation = "total";
  }
  if (type === "venta") {
    const sale = LexQuoteTemplates.sale, line = t.quote.lines[0];
    t.quote.sale = { note: sale.note, warranty: sale.warranty, coolant: sale.coolant };
    line.desc = sale.lines[0];
    const price = czSuggestPrice(t, line.desc); if (price) { line.price = price; line.auto = true; }
  }
  czStart(t, type === "informe" ? "Informe técnico creado" : "Cotización creada (" + czTypes[type].title + ")");
}
/* Una cotización nueva no se guarda hasta que se escribe algo en ella:
   así no quedan borradores vacíos si se abre y se vuelve atrás. */
function czStart(t, message) {
  czLeave();
  db.tickets.push(t);
  event(t, message);
  cz.fresh = t;
  czOpen(t.id);
}
function czLeave() {
  const t = cz.fresh; cz.fresh = null;
  if (t) { const i = db.tickets.indexOf(t); if (i >= 0) db.tickets.splice(i, 1); }
}
function czNextLabel(t) {
  if (t.quote.manualNumber) return t.quote.manualNumber;
  const n = Number(t.quote.nextNumber || 0) || quoteSeriesMinimum(t, false);
  return n + "-" + String(t.quote.date || iso()).slice(2, 4);
}
/* Cualquier cotización se puede eliminar (pedido del 01/12/2026). El número de una
   cotización eliminada no se vuelve a usar: la serie sigue adelante. */
async function czDelete(id) {
  const t = ticket(id); if (!t) return;
  const who = t.clientId ? " de " + czClientLabel(t) : "";
  const what = t.report ? "el informe " + t.report.number + who + "?" : t.quote.number ? "la cotización " + t.quote.number + who + "? Su número no se vuelve a usar." : "este borrador" + who + "?";
  if (!confirm("¿Eliminar " + what + " No se puede deshacer.")) return;
  try {
    if (LexStore.mode !== "local") { await LexStore.flush?.(); await LexStore.adapter.removeTicket(t.id); }
  } catch (e) { return toast("No se pudo eliminar: " + (e.message || e)); }
  const i = db.tickets.indexOf(t); if (i >= 0) db.tickets.splice(i, 1);
  if (LexStore.mode === "local") save();
  czRender(); toast(t.report ? "Informe eliminado." : t.quote.number ? "Cotización " + t.quote.number + " eliminada." : "Borrador eliminado.");
}
function czCopy(id) {
  const source = ticket(id); if (!source) return;
  const type = czTypeOf(source), t = czBlank(type);
  for (const key of ["clientId", "equipment", "serial"]) t[key] = source[key];
  t.vehicle = structuredClone(source.vehicle || { brand: "", model: "" });
  Object.assign(t.quote, { ...structuredClone(source.quote), number: "", version: 1, czType: type, date: iso() });
  for (const key of ["issuerName", "issuerRuc", "numberClientId", "nextNumber", "manualNumber", "templateIds", "pdfFilename"]) delete t.quote[key];
  quoteRaciemsaIssuer(t);
  t.copiedFrom = source.id;
  if (type === "informe") {
    infCopy(source, t); czStart(t, "Copia del informe " + source.report.number);
    return toast("Copia lista. Completa la unidad, los códigos y las fotos.");
  }
  czStart(t, "Copia de la cotización " + (source.quote.number || cid(source.id)));
  toast("Copia lista. Cambia lo necesario; tendrá un número nuevo.");
}
/* Juegos de conceptos típicos de Supermix (catálogo privado). */
function czCostSets() { return (db.quoteLibrary?.costSets || []).filter(x => Array.isArray(x.items) && x.items.length); }
function czSetLines(set) { return set.items.map(x => ({ desc: x.desc, qty: Number(x.qty) || 1, price: Number(x.price) || 0, costGroup: x.group, unit: x.unit || "und" })); }
function czLoadSet(id) {
  const t = czCurrent(), set = czCostSets().find(x => x.id === id); if (!czEditable(t) || !set) return;
  if (t.quote.lines.length && !confirm("¿Reemplazar los ítems de la tabla por los típicos de «" + set.label + "»?")) return czRender();
  t.quote.lines = czSetLines(set); save(); czRender();
}
function czOpen(id) { if (cz.fresh && cz.fresh.id !== id) czLeave(); quoteRaciemsaIssuer(ticket(id)); cz.view = "edit"; cz.id = id; modal = id; tab = "evaluacion"; czRender(); window.scrollTo(0, 0); }
function czBack() { czLeave(); cz.view = "home"; cz.id = null; modal = null; czRender(); window.scrollTo(0, 0); }

/* ---------- Hoja: piezas comunes ---------- */
/* En modo «edit» los campos son cuadros editables; en modo «pdf» son texto. */
function czField(mode, value, handler, opts = {}) {
  if (mode === "pdf") return `<span class="${opts.cls || ""}">${esc(value ?? "")}</span>`;
  return `<input class="ed ${opts.cls || ""}" ${opts.id ? `id="${opts.id}"` : ""} value="${esc(value ?? "")}" ${opts.ph ? `placeholder="${esc(opts.ph)}"` : ""} ${opts.list ? `list="${opts.list}"` : ""} ${opts.size ? `size="${opts.size}"` : ""} oninput="${handler}" ${opts.attrs || ""}>`;
}
function czIssuerInfo(t) {
  const list = quoteIssuers(), id = t.quote.issuerId || quoteIssuer(t).id;
  const iss = list.find(x => x.id === id) || list[0] || {};
  const printed = quoteIssuerPrint(t);
  return { id, name: printed.name, ruc: printed.ruc, lines: iss.lines || [] };
}
function czLetterhead(t, kind) {
  const iss = czIssuerInfo(t);
  const right = `<b class="lh-name">${esc(iss.name)}</b>${iss.ruc ? `<b>RUC:${esc(iss.ruc)}</b>` : ""}${iss.lines.map(l => `<span>${esc(l)}</span>`).join("")}`;
  if (kind === "pn") return `<header class="lh lh-pn"><svg class="lh-wave" viewBox="0 0 800 130" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#f15a12"/><stop offset=".55" stop-color="#f7931e"/><stop offset="1" stop-color="#f15a12"/></linearGradient></defs><path d="M0 0H800V130C640 60 420 40 250 95C150 125 60 110 0 80Z" fill="url(#g1)"/><path d="M0 92C120 125 230 105 330 72C470 25 640 42 800 118V130C640 70 470 60 340 95C220 128 110 132 0 112Z" fill="#fff" opacity=".85"/><path d="M0 100C130 128 240 110 340 82C480 40 650 58 800 126" stroke="#fbb040" stroke-width="5" fill="none" opacity=".7"/></svg>
    <div class="lh-logo"><img src="${czIcon}" alt=""><span class="lh-serif">LEXSAN<br>RADIADORES</span></div><div class="lh-right lh-serif">${right}</div></header>`;
  return `<header class="lh lh-sac"><div class="lh-logo"><img src="${czIcon}" alt=""><b class="lh-cond">LEXSAN<br>RADIADORES SAC</b><small>| Ingeniería Térmica<br>Minería, Plantas Industriales, C. Térmicas,<br>C. Hidroeléctricas, Siderúrgica, Petróleo</small></div><div class="lh-right lh-serif">${right}</div></header>`;
}
function czFooter(kind) {
  if (kind === "pn") return `<footer class="ft ft-pn"><svg viewBox="0 0 800 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40C200 0 520 10 800 30V90H0Z" fill="#f7931e"/><path d="M0 52C220 15 520 22 800 44" stroke="#fff" stroke-width="5" fill="none" opacity=".8"/></svg><p class="lh-serif">${esc(czFooterText)}</p></footer>`;
  return `<footer class="ft ft-sac"><p class="lh-serif">${esc(czFooterText)}</p></footer>`;
}
function czBankTable(t, mode) {
  const accounts = t.quote.bankAccounts || [];
  let rows = "";
  for (let i = 0; i < accounts.length; i++) {
    const a = accounts[i], first = i === 0 || accounts[i - 1].holder !== a.holder;
    let span = 1; while (first && accounts[i + span]?.holder === a.holder) span++;
    rows += `<tr>${first ? `<td rowspan="${span}" class="bk-holder">${esc(a.holder)}</td>` : ""}<td>${esc(a.bank === "BCP" ? "CREDITO DEL PERU (BCP)" : a.bank)}</td><td>${esc(a.currency || "Soles")}</td><td class="bk-num">${esc(a.account)}</td><td class="bk-num">${esc(a.cci || "")}</td></tr>`;
  }
  const table = accounts.length ? `<table class="bk"><thead><tr><th>RAZON SOCIAL</th><th>BANCO</th><th>MONEDA</th><th>Nº CUENTA AHORROS</th><th>CUENTA INTERBANCARIA (CCI)</th></tr></thead><tbody>${rows}</tbody></table>` : "";
  if (mode === "pdf") return table;
  const library = libraryBankAccounts(), chosen = new Set(accounts.map(bankKey));
  return table + `<div class="no-pdf cz-pick"><b>Cuentas en esta cotización:</b>${library.map((a, i) => `<label><input type="checkbox" ${chosen.has(bankKey(a)) ? "checked" : ""} onchange="toggleQuoteBank(${i},this.checked)"> ${esc(a.bank)} · ${esc(a.holder)} · ${esc(a.account)}</label>`).join("") || " no hay cuentas en el catálogo."}</div>`;
}
/* Fotos dentro del cuadro de precios (general y Raciemsa), como en sus cotizaciones:
   debajo de las filas, en la columna DESCRIPCIÓN, con la marca y modelo debajo. */
function czCellPhotos(t, mode) {
  const photos = quotePhotos.get(t) || [];
  const grid = photos.length ? `<div class="sh-cellphotos n${Math.min(photos.length, 3)}">${photos.map((src, i) => `<figure><img src="${src}" alt="Foto ${i + 1}">${mode === "pdf" ? "" : `<button class="no-pdf cz-x" title="Quitar foto" onclick="removeQuotePhoto(${i})">×</button>`}</figure>`).join("")}</div>` : "";
  if (mode === "pdf") return grid;
  return grid + `<label class="no-pdf cz-dropzone cz-dropzone-sm">📷 Foto: cópiala y pégala con <b>Ctrl+V</b>, o haz clic aquí. Sale en este lugar.<input type="file" accept="image/*" onchange="attachImage(this,'quotation')" hidden></label>`;
}
function czPhotos(t, mode) {
  const photos = quotePhotos.get(t) || [];
  const grid = photos.length ? `<div class="sh-photos">${photos.map((src, i) => `<figure><img src="${src}" alt="Foto ${i + 1}">${mode === "pdf" ? "" : `<button class="no-pdf cz-x" title="Quitar foto" onclick="removeQuotePhoto(${i})">×</button>`}</figure>`).join("")}</div>` : "";
  if (mode === "pdf") return grid;
  return grid + `<label class="no-pdf cz-dropzone">📷 <b>Fotos:</b> copia una imagen y pégala con <b>Ctrl+V</b>, o haz clic aquí para subirla. Saldrán en este lugar del PDF.<input type="file" accept="image/*" onchange="attachImage(this,'quotation')" hidden></label>`;
}
function czList(mode, text, handler, ordered, ph) {
  const lines = String(text || "").split("\n").map(s => s.trim()).filter(Boolean);
  const tag = ordered ? "ol" : "ul";
  if (mode === "pdf") return lines.length ? `<${tag} class="sh-list">${lines.map(l => `<li>${esc(l)}</li>`).join("")}</${tag}>` : "";
  return `<${tag} class="sh-list ed-block" contenteditable="true" data-ph="${esc(ph)}" oninput="${handler}">${(lines.length ? lines : [""]).map(l => `<li>${esc(l)}</li>`).join("")}</${tag}>`;
}
function czNotes(mode, text) {
  const lines = String(text || "").split("\n").map(s => s.trim()).filter(Boolean);
  if (mode === "pdf") return lines.map((l, i) => `<p class="sh-note"><b>NOTA ${String(i + 1).padStart(2, "0")}:</b> ${esc(l)}</p>`).join("");
  return `<ol class="sh-notes ed-block" contenteditable="true" data-ph="Escribe una nota (una por línea)" oninput="czListInput(this,'notes')">${(lines.length ? lines : [""]).map(l => `<li>${esc(l)}</li>`).join("")}</ol>`;
}
function czTemplateBar(t, mode) {
  if (mode === "pdf") return "";
  const { own, builtin } = quoteTemplateChoices(), sm = czTypeOf(t) === "supermix";
  const list = [...own, ...builtin.filter(x => !!x.supermix === sm || (sm && x.match?.length))];
  const done = [...own, ...builtin].find(x => x.id === t.quote.annex?.tpl);
  const select = label => `<select onchange="czTemplate(this.value);this.value=''"><option value="">${label}</option>${list.map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("")}</select>`;
  // Con el servicio ya llenado desde la tabla, no se vuelve a elegir: solo se confirma (y se puede cambiar si hiciera falta).
  if (done) return `<div class="no-pdf cz-tplbar cz-tpl-ok"><span>✓ Llenada con <b>${esc(done.label)}</b> según la descripción de la tabla. Revisa y corrige sobre la hoja.</span><label class="cz-tpl-change">${select("Cambiar…")}</label></div>`;
  return `<div class="no-pdf cz-tplbar"><span>Esta hoja se llena sola al elegir la descripción en la tabla de la primera hoja. Si no se reconoció, elige aquí:</span>${select("Elegir servicio…")}</div>`;
}
function czNumberField(t, mode) {
  const yy = (t.quote.date || iso()).slice(2, 4);
  // Supermix: el código completo se escribe a mano, también después de descargar.
  if (czTypeOf(t) === "supermix" && mode !== "pdf")
    return `<input class="ed ed-num ed-code" id="cz-number" maxlength="30" value="${esc(t.quote.number || czNextLabel(t))}" onchange="czSetCode(this)" title="Código de la cotización: escríbelo como lo necesites">`;
  if (t.quote.number || mode === "pdf") return `<b>${esc(t.quote.number || "____-" + yy)}</b>`;
  const auto = quoteSeriesMinimum(t, false), shown = Number(t.quote.nextNumber || 0) || auto;
  return `<input class="ed ed-num" id="cz-number" inputmode="numeric" value="${shown}" onchange="czSetNumber(this)" title="Número de cotización: puedes cambiarlo"><b>-${esc(yy)}</b>`;
}
function czClientBlock(t, mode, type) {
  const c = db.clients.find(x => x.id === t.clientId), q = t.quote, nc = q.newClient || {};
  const ruc = czWithIgv(type) && mode !== "pdf"
    ? `<input class="ed" id="cz-ruc" list="cz-clients" inputmode="numeric" maxlength="11" size="12" placeholder="RUC o DNI (opcional)" value="${esc(c?.id || nc.id || "")}" oninput="czClientId(this.value)">`
    : `<span>${esc(c?.id || nc.id || "")}</span>`;
  const name = czWithIgv(type) && mode !== "pdf"
    ? `<input class="ed ed-wide" id="cz-name" list="cz-names" placeholder="Empresa o cliente" value="${esc(nc.name ?? c?.name ?? "")}" oninput="czClientName(this.value)">`
    : `<span>${esc(nc.name ?? c?.name ?? "")}</span>`;
  return { ruc, name, lists: czWithIgv(type) && mode !== "pdf" ? `<datalist id="cz-clients">${db.clients.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</datalist><datalist id="cz-names">${db.clients.map(x => `<option value="${esc(x.name)}"></option>`).join("")}</datalist>` : "" };
}
const czKV = (label, value) => `<div class="kv"><span class="k">${label}:</span><span class="v">${value}</span></div>`;
function czSellerRows(t, mode) {
  const s = t.quote.seller || {};
  return czKV("FECHA", czField(mode, czDate(t.quote.date), "czDateInput(this.value)", { size: 10 }))
    + czKV("ASESORA", czField(mode, s.name, "czSet('seller','name',this.value)", { ph: "Nombre" }))
    + czKV("CORREO", czField(mode, s.email, "czSet('seller','email',this.value)", { ph: "correo", cls: "lnk" }))
    + czKV("CELULAR", czField(mode, s.phone, "czSet('seller','phone',this.value)", { ph: "celular", size: 11 }));
}

/* ---------- Hoja: general y Raciemsa ---------- */
function czSheetStandard(t, mode, type) {
  const q = t.quote, cond = q.conditions || {}, v = calc(t), annex = q.annex || {};
  const sale = type === "venta", igv = czWithIgv(type);
  // Raciemsa va con la S.A.C.; lo ya emitido con la persona natural conserva su membrete.
  const kind = igv || quoteIssuer(t).id === "sac" ? "sac" : "pn", cb = czClientBlock(t, mode, type);
  const editable = mode !== "pdf";
  const rows = q.lines.map((l, i) => `<tr>
      <td class="c">${editable ? `<input class="ed ed-c" value="${esc(l.qty)}" oninput="czLine(${i},'qty',this.value)">` : esc(czNum(l.qty))}</td>
      <td class="c">${czField(mode, l.code ?? t.serial ?? "", `czLine(${i},'code',this.value)`, { cls: "ed-c", ph: sale ? "cód. radiador" : "cód." })}</td>
      <td>${czField(mode, l.desc, `czLine(${i},'desc',this.value)`, { cls: "ed-wide", ph: "Descripción del trabajo o producto", list: "cz-lines", attrs: sale ? "" : 'onchange="czAutoService()"' })}</td>
      <td class="r">${editable ? `<input class="ed ed-r" id="cz-p-${i}" value="${esc(czMoney(l.price))}" onfocus="this.value=czLineRaw(${i});this.select()" onblur="this.value=czMoney(czLineRaw(${i}))" oninput="czLine(${i},'price',this.value)">` : czMoney(l.price)}</td>
      <td class="r" id="cz-a-${i}">${czMoney(round(l.qty * l.price))}</td>
      ${editable ? `<td class="no-pdf sh-x"><button class="cz-x" title="Quitar fila" onclick="czRemoveLine(${i})">×</button></td>` : ""}</tr>`).join("");
  const hasPhotos = (quotePhotos.get(t) || []).length > 0;
  const brandBig = czField(mode, t.vehicle?.brand, "czBrand(this.value)", { cls: "ed-big", ph: igv ? "MARCA Y MODELO (ej.: VOLVO FH)" : "MARCA Y MODELO" });
  const filler = `<tr class="sh-fill"><td></td><td></td><td class="sh-veh ${hasPhotos ? "has-photo" : ""}"><div class="sh-cellbox">${czCellPhotos(t, mode)}${brandBig}</div></td><td></td><td></td>${editable ? '<td class="no-pdf sh-x"></td>' : ""}</tr>`;
  const discount = editable ? `<input class="ed ed-r" value="${esc(czMoney(q.discount))}" onfocus="this.value=czRaw(czCurrent().quote.discount)" onblur="this.value=czMoney(czRaw(czCurrent().quote.discount))" oninput="czDiscount(this.value)">` : czMoney(q.discount);
  const totals = igv
    ? `<tr><td>SUB TOTAL</td><td id="cz-t-sum">${czMoney(v.sum)}</td></tr>
       <tr><td>DESCUENTO</td><td class="b">${discount}</td></tr>
       <tr><td>VALOR DE VENTA</td><td class="b hl" id="cz-t-base">${czMoney(v.base)}</td></tr>
       <tr><td>IGV</td><td id="cz-t-igv">${czMoney(v.igv)}</td></tr>
       <tr><td>TOTAL</td><td class="b">${editable ? `<input class="ed ed-r" id="cz-t-gross" value="${esc(czMoney(v.gross))}" title="Escribe el total con IGV y se calcula el precio" onfocus="this.value=czRaw(calc(czCurrent()).gross);this.select()" onblur="this.value=czMoney(calc(czCurrent()).gross)" oninput="czTotal(this.value)">` : `<span id="cz-t-gross">${czMoney(v.gross)}</span>`}</td></tr>`
    : `<tr><td>SUB TOTAL</td><td id="cz-t-sum">${czMoney(v.sum)}</td></tr>
       <tr><td>DESCUENTO</td><td class="b hl">${discount}</td></tr>
       <tr class="sh-tv"><td>TOTAL VALORIZADO CONTRACTUAL (NO INCLUYE IGV)</td><td class="b" id="cz-t-base">${czMoney(v.base)}</td></tr>`;
  const terms = [["taxes", "Impuestos"], ["deadline", "Entrega"], ["place", "Lugar de entrega"], ["validity", "Validez de Oferta"], ["payment", "Forma de Pago"]]
    .map(([k, label]) => `<tr><th>${label}</th><td>${czField(mode, cond[k], `czSet('conditions','${k}',this.value)`, { cls: "ed-wide" })}</td></tr>`).join("");
  const brand = t.vehicle?.brand || "";
  const itemTitle = `ITEM 01: ${czField(mode, annex.title || t.equipment, "czTitle(this.value)", { cls: "ed-wide up", ph: "TÍTULO DEL SERVICIO (ej.: EVALUACION, MANTENIMIENTO DE RADIADOR DE H2O)" })}`;
  const motor = `MOTOR-${czField(mode, brand, "czBrand(this.value)", { cls: "up", ph: "MARCA MODELO" })}${type === "raciemsa" ? ` COD: ${czField(mode, t.serial, "czSerial(this.value)", { cls: "up", ph: "R-___", size: 8 })}` : ""}`;
  const hasDesc = editable || String(annex.body || "").trim() || String(annex.title || t.equipment || "").trim();
  const hint = sale
    ? "COD.: código del radiador. El precio usual se pone solo; cámbialo si hace falta. En TOTAL puedes escribir el total con IGV."
    : `COD.: placa o código de la unidad. Al elegir la descripción se llena el servicio de la segunda hoja.${igv ? " En TOTAL puedes escribir el total con IGV." : ""}`;
  const first = `<div class="sheet sheet-${type}">${czLetterhead(t, kind)}
    <div class="sh-head2"><div class="sh-l">
      ${czKV("RUC", cb.ruc)}${czKV("ATENCION", cb.name)}
      ${czKV("CLIENTE", czContactField(t, mode))}
      ${czKV("CELULAR", czPhoneField(t, mode))}
    </div><div class="sh-r"><div class="kv sh-numline"><span class="k">COTIZACION:</span><span class="v">${czNumberField(t, mode)}</span></div>${czSellerRows(t, mode)}</div></div>${cb.lists}
    <table class="sh-items"><thead><tr><th>CANT.</th><th>COD.</th><th>DESCRIPCION</th><th>P.UNIT.</th><th>IMPORTE</th>${editable ? '<th class="no-pdf sh-x"></th>' : ""}</tr></thead><tbody>${rows}${filler}</tbody></table>
    ${editable ? `<div class="no-pdf cz-under"><button class="button outline sm" onclick="czAddLine()">＋ Agregar fila</button><span>${hint}</span>${czLineOptions(t)}</div>${czHistoryBox(t)}` : ""}
    <div class="sh-bottom"><table class="sh-terms"><caption>TERMINOS Y CONDICIONES</caption>${terms}</table><table class="sh-totals">${totals}</table></div>`;
  // Venta: una sola hoja, con la nota, la garantía y las cuentas debajo (como su 278-26).
  if (sale) return `${first}
    ${czSaleBlock(t, mode)}
    ${czBankTable(t, mode)}
    <p class="sh-nocambios">NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES.</p>
    ${czFooter(kind)}</div>`;
  return `${first}
    ${czFooter(kind)}</div>
  <div class="sheet sheet-${type}">${czLetterhead(t, kind)}
    ${czTemplateBar(t, mode)}
    ${hasDesc ? `<h3 class="sh-h3">DESCRIPCIÓN DEL SERVICIO:</h3><p class="sh-item">${itemTitle}<br><span class="sh-motor">${motor}</span></p>${czList(mode, annex.body, "czListInput(this,'body')", false, "Escribe un paso del servicio (uno por línea)")}` : ""}
    <div class="sh-notes-wrap">${czNotes(mode, annex.notes)}${editable ? czFindings(t) : ""}</div>
    ${czBankTable(t, mode)}
    <p class="sh-nocambios">NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES.</p>
    ${czFooter(kind)}</div>`;
}
/* Venta: nota del refrigerante, garantía (si se borra, no sale) y cambio de refrigerante. */
function czSaleBlock(t, mode) {
  const s = t.quote.sale || {};
  const row = (label, key, ph) => mode === "pdf" && !String(s[key] || "").trim() ? ""
    : `<p class="sh-sale"><b>${label}:</b> ${czField(mode, s[key], `czSet('sale','${key}',this.value)`, { cls: "ed-wide", ph })}</p>`;
  return `<div class="sh-saleblock">${row("NOTA 01", "note", "Nota para el cliente")}${row("GARANTIA", "warranty", "Garantía (si no aplica, déjalo vacío y no sale)")}${row("Cambio de refrigerante", "coolant", "SI / NO")}</div>`;
}
/* CLIENTE (la persona): se elige entre los ingenieros conocidos de esa empresa o se escribe otro. */
function czContacts(t) {
  const profile = db.quoteLibrary?.profiles?.[t.clientId] || {}, seen = new Set(), out = [];
  const past = t.clientId ? db.tickets.filter(x => x !== t && x.clientId === t.clientId).map(x => x.quote?.customer?.contact) : [];
  for (const name of [...(profile.contacts || []), profile.contact, ...past]) {
    const k = czKey(name); if (!k || k === "ing" || seen.has(k)) continue; seen.add(k); out.push(String(name).trim());
  }
  return out;
}
/* Celulares de los contactos: vienen del perfil en el catálogo privado (`phones`, por nombre). */
function czContactPhone(t, name) {
  const phones = db.quoteLibrary?.profiles?.[t.clientId]?.phones || {}, k = czKey(name);
  return String(Object.entries(phones).find(([n]) => czKey(n) === k)?.[1] || "");
}
const czPhoneField = (t, mode) => czField(mode, t.quote.customer?.phone, "czSet('customer','phone',this.value)", { ph: "celular", size: 11, id: "cz-phone" });
function czContactField(t, mode, label = "▾") {
  const field = czField(mode, t.quote.customer?.contact, "czSet('customer','contact',this.value)", { ph: "Ing. Nombre", id: "cz-contact" });
  if (mode === "pdf") return field;
  const list = czContacts(t);
  return field + (list.length > 1 ? `<select class="no-pdf cz-mini" title="Elegir contacto" onchange="czPickContact(this.value)"><option value="">${label}</option>${list.map(x => `<option value="${esc(x)}">${esc([x, czContactPhone(t, x)].filter(Boolean).join(" · "))}</option>`).join("")}</select>` : "");
}
function czPickContact(name) {
  const t = czCurrent(); if (!czEditable(t) || !name) return;
  const customer = t.quote.customer ||= {}, known = Object.values(db.quoteLibrary?.profiles?.[t.clientId]?.phones || {}).map(String);
  // Con el contacto entra su celular; si no se conoce, no queda el de otro contacto.
  const phone = czContactPhone(t, name) || (known.includes(String(customer.phone || "")) ? "" : customer.phone || "");
  customer.contact = name; customer.phone = phone; save();
  const p = document.getElementById("cz-phone"); if (p) p.value = phone;
  const e = document.getElementById("cz-contact"); if (e) e.value = name;
  const pick = document.querySelector(".cz-mini"); if (pick) pick.value = "";
}
/* Servicio automático según las filas de la tabla (lista de servicios de la asesora). */
/* Lleva una descripción a las filas típicas de sus componentes: «Mantenimiento, sondeo de core (radiador)»
   o «reparacion radiador» se reconocen igual que las de la lista de la asesora, y «mantenimiento de
   radiador y reparación de intercooler» da las dos. Cada componente toma los verbos que lo preceden. */
function czCanonical(desc) {
  const M = LexQuoteTemplates.rows, fixes = /repar|sondeo|solda|fuga/, cares = /manten|mantto|mtto|presuriz/;
  let k = czKey(desc);
  const collector = /colector|tanque (superior|inferior)/.test(k) && !(/intercooler/.test(k) && !/colector|radiador/.test(k));
  // Vender o importar una pieza no es un servicio; cambiar el colector sí.
  if (!k || (/\bventa\b|importad/.test(k) && !collector)) return [];
  const fix = fixes.test(k);
  if (/combustible/.test(k)) return ["Mantenimiento, reparación de tanque de combustible"];
  if (/tanque de aire/.test(k)) return ["Mantenimiento, reparación de tanque de aire"];
  if (/condensador/.test(k)) return fix ? [M.condensador[0]] : [];
  if (/pan[ae]l enfriador/.test(k)) return fix ? [M.panel[0]] : [];
  if (/enfriador/.test(k)) {
    if (/\bcaja\b/.test(k)) return [fix ? (/cambio/.test(k) ? M.cambiosRep : M.cajaRep)[0] : M.cajaMant[0]];
    if (/\ba c\b|acondicionado/.test(k)) return fix ? [M.acRep[0]] : [];
    return [fix ? "Mantenimiento, reparación de enfriador de aceite" : "Mantenimiento de enfriador de aceite"];
  }
  if (!/radiador|intercooler/.test(k)) k = k.replace(/\b(core|panal)\b/, "radiador");
  const found = [...k.matchAll(/radiador|intercooler/g)], out = [];
  let verbs = "", end = 0;
  found.forEach((m, i) => {
    const before = k.slice(end, m.index); end = m.index + m[0].length;
    if (/evalua|desmontaje/.test(before) || fixes.test(before) || cares.test(before)) verbs = before;
    const own = i === found.length - 1 ? verbs + k.slice(end) : verbs;
    if (m[0] === "intercooler") { if (fixes.test(own)) out.push(M.icRep[0]); else if (cares.test(own) || /evalua/.test(own)) out.push(M.icMant[0]); }
    else if (collector) return;
    else if (/descart/.test(k)) out.push(M.descarte[0]);
    else if (fixes.test(own)) out.push(M.radRep[0]);
    else if (cares.test(own)) out.push(M.radMant[0]);
    else if (/desmontaje/.test(own)) out.push(M.desmontaje[0]);
    else if (/evalua/.test(own)) out.push(M.radEval[0]);
  });
  // «Cambio de colector» sin decir cuál: en su lista es el superior, y el inferior cuando el intercooler va a mantenimiento.
  if (collector) {
    const up = /superior/.test(k), down = /inferior/.test(k);
    if (up || (!down && !out.includes(M.icMant[0]))) out.push(M.colSup[0]);
    if (down || (!up && out.includes(M.icMant[0]))) out.push(M.colInf[0]);
  }
  return out;
}
function czBestService(t) {
  const keys = new Set(t.quote.lines.flatMap(l => [l.desc, ...czCanonical(l.desc)].map(czKey)).filter(Boolean));
  const score = tpl => tpl.match.length + (tpl.covers ? .5 : 0);
  let best = null;
  for (const tpl of LexQuoteTemplates.templates) {
    if (!tpl.match?.length || !tpl.match.every(group => group.some(d => keys.has(czKey(d))))) continue;
    if (!best || score(tpl) > score(best)) best = tpl;
  }
  return best;
}
function czAutoService() {
  const t = czCurrent(); if (!czEditable(t) || !["general", "raciemsa"].includes(czTypeOf(t))) return;
  const tpl = czBestService(t), annex = t.quote.annex ||= {}, auto = annex.auto;
  if (!tpl || auto?.id === tpl.id) return;
  // Solo se cambia lo que llenó el portal; lo escrito a mano no se toca.
  if (String(annex.body || "").trim() && annex.body !== auto?.body) return;
  czApplyService(t, tpl);
  czRefreshSheet(1);
  toast("Segunda hoja llenada con «" + tpl.label + "». Revísala y cambia lo que haga falta.");
}
function czApplyService(t, tpl) {
  const annex = t.quote.annex ||= {}, auto = annex.auto || {};
  if (!String(t.equipment || "").trim() || t.equipment === auto.title) { t.equipment = tpl.title || tpl.label; annex.title = t.equipment; }
  annex.body = tpl.body || "";
  // NOTA 01 va siempre (en Supermix ya está fija en la hoja); las notas marcadas se conservan.
  const fixed = czTypeOf(t) === "supermix" ? [] : [tpl.notes || LexQuoteTemplates.variable];
  const kept = String(annex.notes || "").split("\n").map(x => x.trim()).filter(x => x && !fixed.includes(x) && !String(auto.notes || "").split("\n").includes(x));
  annex.notes = [...fixed, ...kept].join("\n");
  annex.tpl = tpl.id;
  annex.auto = { id: tpl.id, title: t.equipment, body: annex.body, notes: annex.notes };
  czFixedNote(t);
  save();
}
/* Notas frecuentes para marcar: los hallazgos del servicio y los avisos generales. */
function czFindingOptions(t) {
  const tpl = LexQuoteTemplates.templates.find(x => x.id === t.quote.annex?.tpl);
  const seen = new Set();
  return [...(tpl?.findings || []), ...LexQuoteTemplates.notes].filter(x => { const k = czKey(x); if (seen.has(k)) return false; seen.add(k); return true; });
}
function czFindings(t) {
  const have = new Set(String(t.quote.annex?.notes || "").split("\n").map(czKey));
  const options = czFindingOptions(t);
  return `<div class="no-pdf cz-findings"><b>Notas frecuentes (marca para agregar):</b>${options.map((x, i) => `<label><input type="checkbox" ${have.has(czKey(x)) ? "checked" : ""} onchange="czToggleNote(${i},this.checked)"> ${esc(x)}</label>`).join("")}</div>`;
}
function czToggleNote(i, on) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const text = czFindingOptions(t)[i]; if (!text) return;
  const annex = t.quote.annex ||= {};
  const lines = String(annex.notes || "").split("\n").map(x => x.trim()).filter(Boolean).filter(x => czKey(x) !== czKey(text));
  if (on) lines.push(text);
  if (on && !lines.some(x => /costos calculados/i.test(x)) && czTypeOf(t) !== "supermix") lines.unshift(LexQuoteTemplates.variable);
  annex.notes = lines.join("\n"); czFixedNote(t); save(); czRefreshSheet(1);
}
function czRefreshSheet(index) {
  const t = czCurrent(), old = document.querySelectorAll(".cz-paper .sheet")[index]; if (!t || !old) return;
  const box = document.createElement("div"); box.innerHTML = czSheets(t, "edit");
  const fresh = box.querySelectorAll(".sheet")[index]; if (fresh) old.replaceWith(fresh);
}

/* ---------- Hoja: Supermix ---------- */
function czSheetSupermix(t, mode) {
  const q = t.quote, cond = q.conditions || {}, v = calc(t), annex = q.annex || {}, editable = mode !== "pdf";
  const c = db.clients.find(x => x.id === t.clientId);
  const xcell = editable ? '<td class="no-pdf sh-x"></td>' : "";
  let body = "";
  czGroups.forEach((g, gi) => {
    const idx = q.lines.map((l, i) => [l, i]).filter(([l]) => (l.costGroup || "Materiales") === g);
    if (!idx.length) return;
    const total = idx.reduce((s, [l]) => s + round(l.qty * l.price), 0);
    body += `<tr class="sm-group"><td class="c">${gi + 1}.00</td><td>${g}</td><td></td><td></td><td></td><td class="r" id="cz-g-${gi}">${czNum(total)}</td>${xcell}</tr>`;
    idx.forEach(([l, i], k) => {
      body += `<tr><td class="c">${gi + 1}.${String(k + 1).padStart(2, "0")}</td>
        <td>${czField(mode, l.desc, `czLine(${i},'desc',this.value)`, { cls: "ed-wide" })}</td>
        <td class="c">${czField(mode, l.unit || "und", `czLine(${i},'unit',this.value)`, { cls: "ed-c", size: 6 })}</td>
        <td class="c">${editable ? `<input class="ed ed-c" value="${esc(l.qty)}" size="5" oninput="czLine(${i},'qty',this.value)">` : esc(String(l.qty))}</td>
        <td class="r">${editable ? `<input class="ed ed-r" value="${esc(czNum(l.price))}" size="7" oninput="czLine(${i},'price',this.value)">` : czNum(l.price)}</td>
        <td class="r" id="cz-a-${i}">${czNum(round(l.qty * l.price))}</td>
        ${editable ? `<td class="no-pdf sh-x"><button class="cz-x" title="Quitar fila" onclick="czRemoveLine(${i})">×</button></td>` : ""}</tr>`;
    });
  });
  const picker = editable ? `<div class="no-pdf cz-under"><select onchange="czAddConcept(this.value);this.value=''"><option value="">＋ Agregar concepto…</option>${czGroups.map(g => { const list = quoteCostCatalog().map((x, i) => [x, i]).filter(([x]) => x.group === g); return `<optgroup label="${g}">${list.map(([x, i]) => `<option value="cat:${i}">${esc(x.desc)} · ${esc(x.unit)} · ${czNum(x.price)}</option>`).join("")}<option value="free:${g}">Otro concepto de ${g.toLowerCase()}…</option></optgroup>`; }).join("")}</select>${czCostSets().length ? `<select onchange="czLoadSet(this.value);this.value=''"><option value="">↺ Ítems típicos de…</option>${czCostSets().map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("")}</select>` : ""}<span>Cambia cantidades y precios en la tabla; quita con ×.</span></div>` : "";
  const gg = editable ? `<input class="ed ed-c" value="${esc(q.overheadPercent ?? 16)}" size="3" oninput="czOverhead(this.value)">%` : esc(q.overheadPercent ?? 16) + "%";
  const conds = [["payment", "Forma de Pago"], ["taxes", "Impuestos"], ["deadline", "Tiempo de Entrega"]]
    .map(([k, label]) => `<div class="sm-cond"><span>${label}</span><span>:</span>${czField(mode, cond[k], `czSet('conditions','${k}',this.value)`, { cls: "ed-wide" })}</div>`).join("");
  return `<div class="sheet sheet-supermix">${czLetterhead(t, "pn")}
    <div class="sm-head"><div class="sh-l">
      ${czKV("RUC", `<span>${esc(c?.id || "")}</span>`)}${czKV("CLIENTE", `<span>${esc(c?.name || "")}</span>`)}
      ${czKV("ATENCION", czContactField(t, mode))}
      ${czKV("CELULAR", czPhoneField(t, mode))}
    </div><div class="sh-r"><div class="kv sh-numline"><span class="k">COTIZACION:</span><span class="v">${czNumberField(t, mode)}</span></div>${czSellerRows(t, mode)}</div></div>
    <p class="sm-intro">Mediante la presente nos dirigimos a Uds. Con el fin de hacerles llegar nuestra cotización<br>Por: SERVICIO DE 01. ${czField(mode, t.equipment, "czTitle(this.value)", { cls: "ed-wide up", ph: "MANTENIMIENTO Y REPARACION DE RADIADOR DE H2O" })} COD: ${czField(mode, t.serial, "czSerial(this.value)", { cls: "up", ph: "SMIX-___", size: 10 })}</p>
    <table class="sm-cost"><thead><tr><th>ITEM</th><th>DESCRIPCION</th><th>UNIDAD</th><th>CANT</th><th>PRECIO UNITARIO (SOLES)</th><th>PRECIO TOTAL (SOLES)</th>${editable ? '<th class="no-pdf sh-x"></th>' : ""}</tr></thead>
      <tbody><tr class="sm-code"><td></td><td colspan="5">CODIGO : ${czField(mode, [t.serial, t.vehicle?.brand].filter(Boolean).join(" - "), "czCodeLine(this.value)", { cls: "ed-wide up", ph: "código y modelo (ej.: SMIX-334 - INTERNATIONAL WORKSTAR)" })}</td>${xcell}</tr>${body}<tr class="sm-spacer"><td></td><td></td><td></td><td></td><td></td><td></td>${xcell}</tr></tbody></table>
    ${picker}${editable ? czHistoryBox(t) : ""}
    <table class="sm-totals"><tr><td colspan="2">SUBTOTAL</td><td class="b" id="cz-t-sum">${czNum(v.sum)}</td></tr>
      <tr><td>GASTOS GENERALES Y UTILIDAD</td><td class="c">${gg}</td><td id="cz-t-over">${czNum(v.overhead)}</td></tr>
      ${q.discount ? `<tr><td colspan="2">DESCUENTO</td><td>-${czNum(q.discount)}</td></tr>` : ""}
      <tr><td colspan="2">TOTAL VALORIZADO CONTRACTUAL (NO INCLUYE EL IGV)</td><td class="b" id="cz-t-base">${czNum(v.base)}</td></tr></table>
    <p class="sm-price">PRECIO TOTAL SIN IGV S/. <span id="cz-t-price">${czNum(v.base)}</span></p>
    <p class="sm-nota"><b>NOTA</b>: Los costos calculados son variables y es de acuerdo a la evaluación de cada equipo.</p>
    ${czFooter("pn")}</div>
  <div class="sheet sheet-supermix">${czLetterhead(t, "pn")}
    ${czTemplateBar(t, mode)}
    <h3 class="sh-h3">DESCRIPCIÓN DE SERVICIO:</h3>
    ${czList(mode, annex.body, "czListInput(this,'body')", true, "Escribe un paso del servicio (uno por línea)")}
    <p class="sm-nota"><b>NOTA</b>: Los costos calculados son variables y es de acuerdo a la evaluación de cada equipo.</p>
    ${String(annex.notes || "").trim() || editable ? `<div class="sh-notes-wrap">${czNotes(mode, annex.notes)}</div>` : ""}
    ${czPhotos(t, mode)}
    <h3 class="sh-h3 sm-condh">CONDICIONES:</h3>${conds}
    <p class="sm-wait">A la espera de vuestra orden, quedamos de ustedes.</p>
    ${czBankTable(t, mode)}
    <p class="sh-nocambios">NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES.</p>
    ${czFooter("pn")}</div>`;
}
function czSheets(t, mode) {
  const type = czTypeOf(t);
  if (type === "informe") return infSheets(t, mode);
  return type === "supermix" ? czSheetSupermix(t, mode) : czSheetStandard(t, mode, type);
}

/* ---------- Pantalla de edición ---------- */
function czEditor(t) {
  const locked = t.status !== "evaluacion";
  return `<section class="cz-edit quote-workspace">
    <div class="cz-bar"><button class="button ghost cz-back" onclick="czBack()">← Volver</button><div class="cz-bar-title"><b>${esc(czTypes[czTypeOf(t)].title)}</b>${t.report ? "" : t.quote.number ? `<span class="cz-no">N.º ${esc(t.quote.number)}</span>` : '<span class="cz-draft">Borrador</span>'}</div>
      <span class="cz-hint">${locked ? "Cotización aprobada: solo lectura. Usa «Copiar» en la lista para hacer otra." : "Escribe en los recuadros amarillos. El amarillo no sale en el PDF."}</span>
      <span id="cz-error" role="alert"></span>${locked ? "" : `<button class="button cz-pdf" onclick="czPdf()">↓ Descargar PDF</button>`}</div>
    <div class="cz-download-options no-pdf"><label>Nombre del archivo PDF<input id="cz-filename" value="${esc(czFilename(t))}" oninput="czSetFilename(this.value)" onblur="czFilenameRefresh(true)" ${locked ? "readonly" : ""}></label><div class="cz-destination"><span>Carpeta: <b id="cz-folder-name">Descargas</b></span>${czCanFolders() ? '<button class="button outline sm" onclick="czPickFolder()">Cambiar carpeta</button>' : '<small>El navegador gestiona dónde guardar la descarga.</small>'}</div></div>
    ${["raciemsa", "supermix"].includes(czTypeOf(t)) ? `<div class="cz-tax-preview no-pdf"><span>Referencia interna · no aparece en el PDF</span><span>IGV (18 %): <b id="cz-preview-igv">${czMoney(calc(t).igv)}</b></span><span>Total con IGV: <b id="cz-preview-total">${czMoney(calc(t).gross)}</b></span></div>` : ""}
    <div class="cz-paper ${locked ? "is-locked" : ""}">${czSheets(t, locked ? "pdf" : "edit")}</div>
  </section>`;
}

/* ---------- Edición ---------- */
const czCurrent = () => (cz.view === "edit" ? ticket(cz.id) : null);
const czEditable = t => t && t.status === "evaluacion";
const czRaw = n => String(Math.round((Number(n) || 0) * 100) / 100);
function czLineRaw(i) { return czRaw(czCurrent()?.quote.lines[i]?.price); }
function czParse(value) { const n = Number(String(value).replace(/[^\d.,-]/g, "").replace(/,/g, "")); return Number.isFinite(n) ? n : NaN; }
function czSet(group, key, value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  if (group) (t.quote[group] ||= {})[key] = value; else t.quote[key] = value;
  save();
}
function czTitle(value) { const t = czCurrent(); if (!czEditable(t)) return; t.equipment = value; (t.quote.annex ||= {}).title = value; save(); }
function czBrand(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.vehicle = { brand: value.trim(), model: "" };
  czResuggest(t); save(); czRefresh();
}
function czSerial(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const old = t.serial; t.serial = value.trim();
  for (const l of t.quote.lines) if (!l.code || l.code === old) l.code = t.serial;
  save(); czHistoryRefresh();
}
function czCodeLine(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const [code, ...rest] = value.split(" - ");
  t.serial = code.trim(); t.vehicle = { brand: rest.join(" - ").trim(), model: "" }; save(); czHistoryRefresh();
}
function czDateInput(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (m) { t.quote.date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; save(); }
}
function czLine(i, key, value) {
  const t = czCurrent(); if (!czEditable(t) || !t.quote.lines[i]) return;
  const line = t.quote.lines[i];
  if (key === "qty" || key === "price") { const n = czParse(value); if (!Number.isFinite(n) || n < 0) return; line[key] = n; delete t.quote.grossTarget; if (key === "price") delete line.auto; }
  else line[key] = value;
  if (key === "desc" && (!(Number(line.price) > 0) || line.auto)) {
    const p = czSuggestPrice(t, value);
    if (p) { line.price = p; line.auto = true; czShowPrice(i, p); }
    else if (line.auto) { line.price = 0; delete line.auto; czShowPrice(i, 0); }
  }
  save(); czRefresh();
  if (key === "desc" && document.querySelector(`#cz-lines option[value="${CSS.escape(value)}"]`)) czAutoService();
  if (key === "code") czHistoryRefresh();
}
function czDiscount(value) { const t = czCurrent(); if (!czEditable(t)) return; const n = czParse(value); if (!Number.isFinite(n) || n < 0) return; t.quote.discount = n; delete t.quote.grossTarget; save(); czRefresh(); }
function czOverhead(value) { const t = czCurrent(); if (!czEditable(t)) return; const n = czParse(value); if (!Number.isFinite(n) || n < 0 || n > 100) return; t.quote.overheadPercent = n; save(); czRefresh(); }
function czRefresh() {
  const t = czCurrent(); if (!t) return;
  const v = calc(t), sm = czTypeOf(t) === "supermix", f = sm ? czNum : czMoney;
  const set = (id, text) => { const e = document.getElementById(id); if (!e) return; if (e.tagName === "INPUT") { if (e !== document.activeElement) e.value = text; } else e.textContent = text; };
  t.quote.lines.forEach((l, i) => set("cz-a-" + i, f(round(l.qty * l.price))));
  czGroups.forEach((g, gi) => set("cz-g-" + gi, czNum(t.quote.lines.filter(l => (l.costGroup || "Materiales") === g).reduce((s, l) => s + round(l.qty * l.price), 0))));
  set("cz-t-sum", f(v.sum)); set("cz-t-base", f(v.base)); set("cz-t-igv", f(v.igv)); set("cz-t-gross", f(v.gross));
  set("cz-t-over", czNum(v.overhead)); set("cz-t-price", czNum(v.base));
  set("cz-preview-igv", czMoney(v.igv)); set("cz-preview-total", czMoney(v.gross));
}
/* ---------- Ayudas para cotizar rápido ---------- */
/* Total redondo (general): se escribe el total con IGV y se ajusta el precio de la última fila. */
function czTotal(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const n = czParse(value), q = t.quote, i = q.lines.length - 1;
  if (!Number.isFinite(n) || n <= 0 || i < 0) return;
  const others = q.lines.slice(0, i).reduce((s, l) => s + round(l.qty * l.price), 0);
  const amount = round(round(n / 1.18) + Number(q.discount || 0) - others);
  if (amount <= 0) return;
  const line = q.lines[i];
  line.price = round(amount / (Number(line.qty) || 1)); delete line.auto;
  q.grossTarget = round(n);
  czShowPrice(i, line.price); save(); czRefresh();
}
function czShowPrice(i, price) { const e = document.getElementById("cz-p-" + i); if (e && e !== document.activeElement) e.value = czMoney(price); }
const czKey = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const czLinePrices = () => (db.quoteLibrary?.linePrices || []).filter(x => x && x.desc);
/* Otras cotizaciones del mismo tipo, de la más reciente a la más antigua. */
function czPastQuotes(t) {
  const type = czFamily(czTypeOf(t)), when = x => String(x.quote.date || x.received || "");
  return db.tickets.filter(x => x !== t && x !== cz.fresh && x.quote?.lines?.length && czFamily(czTypeOf(x)) === type)
    .sort((a, b) => when(b).localeCompare(when(a)) || Number(b.id) - Number(a.id));
}
/* Precio usual de una línea: lo último cobrado (primero al mismo cliente) y, si no hay, el del catálogo privado. */
function czSuggestPrice(t, desc) {
  const key = czKey(desc); if (key.length < 6) return null;
  const past = czPastQuotes(t);
  for (const sameClient of [true, false]) for (const x of past) {
    if (sameClient !== (x.clientId === t.clientId)) continue;
    const l = x.quote.lines.find(l => czKey(l.desc) === key && Number(l.price) > 0);
    if (l) return Number(l.price);
  }
  const item = czLinePrices().find(x => czKey(x.desc) === key); if (!item) return null;
  const brand = czKey(t.vehicle?.brand);
  const model = brand && Object.entries(item.models || {}).find(([m]) => brand.includes(czKey(m)));
  const price = Number(model ? model[1] : item[czTypeOf(t)] ?? item.price);
  return price > 0 ? price : null;
}
/* Al cambiar la marca, los precios sugeridos se recalculan (p. ej. radiador importado por modelo). */
function czResuggest(t) {
  t.quote.lines.forEach((l, i) => { if (!l.auto) return; const p = czSuggestPrice(t, l.desc); if (p && p !== l.price) { l.price = p; czShowPrice(i, p); } });
}
function czLineOptions(t) {
  const count = new Map();
  for (const x of czPastQuotes(t)) for (const l of x.quote.lines) { const d = String(l.desc || "").trim(); if (d) count.set(d, (count.get(d) || 0) + 1); }
  const seen = new Set(), options = [];
  const service = czTypeOf(t) === "venta" ? LexQuoteTemplates.sale.lines : LexQuoteTemplates.templates.flatMap(x => [...(x.match || []).map(g => g[0]), ...(x.options || [])]);
  for (const d of [...service, ...czLinePrices().map(x => x.desc), ...[...count].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([d]) => d)]) {
    const k = czKey(d); if (!k || seen.has(k)) continue; seen.add(k); options.push(d);
  }
  return `<datalist id="cz-lines">${options.map(d => `<option value="${esc(d)}"></option>`).join("")}</datalist>`;
}
/* Historial por unidad: si el código o la placa ya se cotizó, se ofrece usar sus ítems. */
function czUnitCodes(t) {
  return [t.serial, ...(t.quote.lines || []).map(l => l.code)].map(czKey).filter(k => /\d/.test(k) && !/^[0 ]+$/.test(k));
}
function czUnitHistory(t) {
  const codes = new Set(czUnitCodes(t)); if (!codes.size) return null;
  return czPastQuotes(t).find(x => x.quote.lines.some(l => String(l.desc || "").trim()) && czUnitCodes(x).some(k => codes.has(k))) || null;
}
function czHistoryHtml(t) {
  const x = czUnitHistory(t); if (!x) return "";
  return `<span>Esta unidad ya se cotizó: <b>${esc(x.quote.number || "borrador")}</b> del ${czDate(x.quote.date)}${x.vehicle?.brand ? " · " + esc(x.vehicle.brand) : ""} · ${x.quote.lines.length} ítem${x.quote.lines.length === 1 ? "" : "s"}, ${czMoney(calc(x).base)} sin IGV.</span><button class="button outline sm" onclick="czUseHistory(${x.id})">Usar sus ítems</button>`;
}
function czHistoryBox(t) { const h = czHistoryHtml(t); return `<div id="cz-history" class="no-pdf cz-history" ${h ? "" : "hidden"}>${h}</div>`; }
function czHistoryRefresh() {
  const t = czCurrent(), e = document.getElementById("cz-history"); if (!t || !e) return;
  const h = czHistoryHtml(t); e.innerHTML = h; e.hidden = !h;
}
function czUseHistory(id) {
  const t = czCurrent(), x = ticket(id); if (!czEditable(t) || !x) return;
  const filled = t.quote.lines.some(l => String(l.desc || "").trim() || Number(l.price) > 0);
  if (filled && !confirm("¿Reemplazar los ítems de la tabla por los de la cotización " + (x.quote.number || "anterior") + "?")) return;
  t.quote.lines = structuredClone(x.quote.lines).map(l => { delete l.auto; return l; });
  t.quote.discount = Number(x.quote.discount) || 0;
  if (x.quote.grossTarget) t.quote.grossTarget = x.quote.grossTarget; else delete t.quote.grossTarget;
  if (!t.vehicle?.brand && x.vehicle?.brand) t.vehicle = structuredClone(x.vehicle);
  const a = t.quote.annex ||= {}, b = x.quote.annex || {};
  if (!String(t.equipment || "").trim() && x.equipment) { t.equipment = x.equipment; a.title = b.title || x.equipment; }
  // Los pasos se reutilizan; las notas de hallazgo son de cada equipo y no se copian.
  if (!String(a.body || "").trim() && b.body) a.body = b.body;
  save(); czRender();
  toast("Ítems de la " + (x.quote.number || "cotización anterior") + " cargados. Revisa precios y hallazgos.");
}
function czListInput(el, key) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const lines = [...el.querySelectorAll("li")].map(li => li.innerText.replace(/\s+/g, " ").trim()).filter(Boolean);
  (t.quote.annex ||= {})[key] = lines.join("\n");
  save();
}
function czAddLine() {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.quote.lines.push({ desc: "", qty: 1, price: 0, code: t.serial || "" });
  save(); czRender();
}
function czAddConcept(value) {
  const t = czCurrent(); if (!czEditable(t) || !value) return;
  const [kind, ref] = value.split(":");
  if (kind === "cat") { const x = quoteCostCatalog()[Number(ref)]; if (!x) return; t.quote.lines.push({ desc: x.desc, qty: 1, price: Number(x.price) || 0, costGroup: x.group, unit: x.unit || "und" }); }
  else t.quote.lines.push({ desc: "", qty: 1, price: 0, costGroup: ref, unit: "und" });
  save(); czRender();
}
function czRemoveLine(i) {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.quote.lines.splice(i, 1);
  if (!t.quote.lines.length && czTypeOf(t) !== "supermix") t.quote.lines.push({ desc: "", qty: 1, price: 0, code: t.serial || "" });
  save(); czRender();
}
function czTemplate(id) {
  const t = czCurrent(); if (!czEditable(t) || !id) return;
  const { own, builtin } = quoteTemplateChoices();
  const tpl = [...own, ...builtin].find(x => x.id === id); if (!tpl) return;
  const annex = t.quote.annex ||= {};
  if (String(annex.body || "").trim() && annex.body !== annex.auto?.body && !confirm("¿Reemplazar los pasos escritos por los de «" + tpl.label + "»?")) return;
  czApplyService(t, tpl);
  czRender(); toast("Descripción lista. Puedes editarla en la hoja.");
}
function czSetNumber(field) {
  const t = czCurrent(); if (!czEditable(t) || t.quote.number) return;
  const n = Number(field.value);
  if (!Number.isInteger(n) || n < 1 || n > 999999) return czError("Escribe un número entero entre 1 y 999999.");
  const auto = quoteSeriesMinimum(t, false);
  if (n === auto) delete t.quote.nextNumber; else t.quote.nextNumber = n;
  czError(n < auto ? "Ojo: " + n + " es menor que el siguiente de la serie (" + auto + "). Revisa que no esté repetido." : "");
  save();
}
/* Código de Supermix escrito a mano. Vacío vuelve al siguiente de la serie. Un número simple del año
   sigue la serie como siempre; cualquier otro código se usa tal cual y no la mueve. */
function czSetCode(field) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const q = t.quote, yy = iso().slice(2, 4);
  let code = field.value.replace(/\s+/g, " ").trim().slice(0, 30);
  // «3023» o «N° 3023» se completa como 3023-26, para que siga la serie de su emisor.
  const plain = quoteSeriesNumber(code);
  if (plain) code = plain.n + "-" + (plain.yy || (q.number && /-(\d{2})$/.exec(q.number)?.[1]) || yy);
  if (q.number) {
    if (code && code !== q.number) { event(t, "Código de cotización cambiado de " + q.number + " a " + code); q.number = code; }
  } else {
    delete q.manualNumber; delete q.nextNumber;
    const auto = quoteSeriesMinimum(t, false);
    if (plain && (plain.yy || yy) === yy) { if (plain.n !== auto) q.nextNumber = plain.n; }
    else if (code) q.manualNumber = code;
  }
  const shown = q.number || czNextLabel(t), issuer = quoteIssuer(t).id;
  field.value = shown;
  const badge = document.querySelector(".cz-bar-title .cz-no"); if (badge) badge.textContent = "N.º " + shown;
  const same = db.tickets.some(x => x !== t && x.quote?.number && czKey(x.quote.number) === czKey(shown) && quoteIssuer(x).id === issuer);
  czError(same ? "Ojo: ya hay otra cotización con el código " + shown + "." : "");
  save(); czFilenameRefresh(true);
}
function czClientId(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const id = value.replace(/\D/g, ""), found = db.clients.find(c => c.id === id);
  if (found) { czUseClient(t, found.id); t.quote.newClient = null; save(); czRender(); return; }
  const name = t.quote.newClient?.name || db.clients.find(c => c.id === t.clientId)?.name || "";
  t.clientId = ""; t.quote.newClient = { ...(t.quote.newClient || {}), name, id }; save();
}
function czClientName(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const found = db.clients.find(c => c.name.toLowerCase() === value.trim().toLowerCase());
  if (found) { czUseClient(t, found.id); t.quote.newClient = null; save(); czRender(); return; }
  // La corrección del nombre pertenece a esta hoja: conserva el documento y la ficha original.
  t.quote.newClient = { ...(t.quote.newClient || {}), ...(t.clientId ? { id: t.clientId } : {}), name: value.trim() }; save();
}
function czError(message) {
  const box = document.getElementById("cz-error"); if (box) box.textContent = message || "";
  if (message) toast(message);
  return false;
}

/* ---------- PDF ---------- */
function czFilename(t) {
  const clean = s => String(s || "").normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim();
  const custom = clean(t.quote.pdfFilename).replace(/(?:\.pdf)+$/i, "").replace(/[. ]+$/, "").slice(0, 210);
  if (custom) return (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(custom) ? "Cotización " : "") + custom + ".pdf";
  const company = clean(czCompany(t)), person = clean(czPerson(t));
  const names = [company, person.toLowerCase() === company.toLowerCase() ? "" : person].filter(Boolean).map(x => " - " + x.slice(0, 50).trim()).join("");
  const equipment = t.equipment || (czTypeOf(t) === "venta" ? "VENTA DE " + String(t.quote.lines[0]?.desc || "").replace(/^VENTA DE /i, "").toUpperCase() + (t.vehicle?.brand ? " PARA " + t.vehicle.brand.toUpperCase() : "") : t.quote.lines[0]?.desc) || "";
  return (clean((t.report ? "INFORME TECNICO FINAL Nº" + t.report.number : "COTIZACION Nº" + (t.quote.number || czNextLabel(t))) + " " + equipment + (t.serial ? " " + t.serial : "")).slice(0, 120) + names).replace(/[. ]+$/, "") + ".pdf";
}
function czSetFilename(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  if (value.trim()) t.quote.pdfFilename = value; else delete t.quote.pdfFilename;
  save();
}
function czFilenameRefresh(force = false) {
  const t = czCurrent(), field = document.getElementById("cz-filename");
  if (t && field && (force || document.activeElement !== field)) field.value = czFilename(t);
}
/* Cada hoja del PDF mide siempre A4. Si el contenido se pasa, primero se junta un poco y se achican las
   fotos; si aun así no entra, sigue en otra hoja con su membrete y su pie, sin páginas casi en blanco. */
function czPaginate(host) {
  const limit = 1123 - 104;
  const blocks = s => [...s.children].filter(e => !e.matches(".lh, .ft"));
  const bottom = (e, s) => e.getBoundingClientRect().bottom - s.getBoundingClientRect().top;
  const over = s => blocks(s).some(e => bottom(e, s) > limit);
  const queue = [...host.querySelectorAll(".sheet")];
  for (let turn = 0; queue.length && turn < 60; turn++) {
    const s = queue.shift();
    if (s.getBoundingClientRect().height <= 1123.5) continue;
    s.classList.add("sh-tight");
    // El margen del último bloque no debe alargar la hoja.
    const fit = () => { if (over(s)) return false; s.style.height = "1123px"; return true; };
    if (fit()) continue;
    const fill = s.querySelectorAll(".sh-fill td"), photos = s.querySelectorAll(".sh-photos img, .sh-cellphotos img");
    const full = fill[0]?.getBoundingClientRect().height || 0;
    for (let h = full - 10; over(s) && h >= 60; h -= 10) fill.forEach(td => { td.style.height = h + "px"; });
    const low = s.querySelector(".sh-photos") ? 150 : 110;
    for (let h = 210; photos.length && over(s) && h >= low; h -= 10) photos.forEach(img => { img.style[img.closest(".sh-photos") ? "height" : "maxHeight"] = h + "px"; });
    if (fit()) continue;
    photos.forEach(img => { img.style.height = img.style.maxHeight = ""; });
    // Sigue en otra hoja: se corta entre bloques, filas, pasos o fotos, nunca a la mitad de uno.
    const body = blocks(s), next = s.cloneNode(false);
    let from = body.findIndex(e => bottom(e, s) > limit), part = null;
    const list = body[from].matches(".sh-list, .sh-photos, .sh-notes-wrap") ? body[from] : body[from].matches(".sm-cost, .sh-items") ? body[from].querySelector("tbody") : null;
    if (list) {
      const items = [...list.children];
      let cut = items.findIndex(e => bottom(e, s) > limit);
      if (cut < 0) cut = items.length - 1;
      while (cut > 0 && items[cut - 1].matches(".sm-group, .sm-code")) cut--;
      if (cut > 0) {
        part = body[from].cloneNode(true);
        const target = part.matches("table") ? part.querySelector("tbody") : part;
        target.innerHTML = ""; target.append(...items.slice(cut));
        if (part.tagName === "OL") part.start = cut + 1;
        from++;
      }
    }
    if (!part) {
      // Las condiciones, los totales y las cuentas no se separan; un título no queda solo al final.
      const start = [".sm-condh", ".sm-totals", ".bk"].map(x => body.findIndex(e => e.matches(x))).find(i => i > 0 && i < from);
      if (start) from = start;
      while (from > 0 && body[from - 1].matches(".sh-h3, .sh-item")) from--;
      if (from === 0) continue;
    }
    next.append(s.querySelector(".lh").cloneNode(true), ...(part ? [part] : []), ...body.slice(from), s.querySelector(".ft").cloneNode(true));
    next.classList.remove("sh-tight");
    fit(); s.after(next); queue.unshift(next);
  }
}
let czExporting = false;
async function czPdf() {
  const t = czCurrent(); if (!t || czExporting) return;
  czExporting = true;
  let host;
  const button = document.querySelector(".cz-pdf"); if (button) { button.disabled = true; button.textContent = "Generando PDF…"; }
  try {
  czError("");
  // La carpeta se pide al inicio, mientras el clic en «Descargar PDF» sigue vigente.
  const folder = await czFolderReady(czTypeOf(t));
  if (folder === "cancel") return czError("No se descargó el PDF. Pulsa «Descargar PDF» otra vez para elegir dónde guardarlo.");
  if (t.report) { if (!await infReady(t)) return; }
  else if (czEditable(t)) {
    const lines = t.quote.lines.filter(l => String(l.desc).trim() || Number(l.price));
    if (!lines.length) return czError("Agrega al menos una fila con descripción y precio.");
    if (lines.some(l => !String(l.desc).trim() || !Number.isFinite(Number(l.qty)) || !(Number(l.qty) > 0) || !Number.isFinite(Number(l.price)) || Number(l.price) < 0)) return czError("Cada fila necesita descripción, cantidad mayor que cero y precio válido no negativo.");
    const v = calc(t);
    if ((t.quote.discount || 0) > v.sum + (v.overhead || 0)) return czError("El descuento no puede superar el subtotal.");
    if (!t.clientId) {
      const n = t.quote.newClient || {};
      if (n.id && !/^(\d{8}|\d{11})$/.test(n.id)) return czError("El RUC debe tener 11 dígitos o el DNI 8. También puedes dejar ese campo vacío.");
      // Sin nombre no se crea la ficha: el documento queda solo en esta hoja.
      if (n.id && (n.name || "").trim()) {
      const c = { id: n.id, type: n.id.length === 11 ? "ruc" : "dni", name: n.name.trim().toUpperCase(), contact: t.quote.customer?.contact || "", phone: t.quote.customer?.phone || "" };
      // Registrar un cliente nuevo no debe reaplicar valores sobre la hoja ya editada.
      db.clients.push(c); t.clientId = c.id; t.quote.newClient = null;
      }
    }
    t.quote.lines = lines;
    if (!t.equipment.trim()) t.equipment = czTypeOf(t) === "venta"
      ? "VENTA DE " + t.quote.lines[0].desc.trim().toUpperCase().replace(/^VENTA DE /, "") + (t.vehicle?.brand ? " PARA " + t.vehicle.brand.toUpperCase() : "")
      : t.quote.lines[0].desc;
    (t.quote.annex ||= {}).title = t.equipment.trim();
    try { await ensureQuoteNumber(t); } catch { return czError("No se pudo asignar el número de cotización. Revisa tu conexión."); }
    if (!save()) return czError("No se pudo guardar la cotización.");
    try { await LexStore.flush?.(); } catch (e) { return czError("No se pudo guardar: " + e.message); }
    czRender();
  }
  const activeButton = document.querySelector(".cz-pdf"); if (activeButton) { activeButton.disabled = true; activeButton.textContent = "Generando PDF…"; }
  host = document.createElement("div");
  host.className = "cz-export";
  host.innerHTML = czSheets(t, "pdf");
  document.body.appendChild(host);
    await Promise.all([...host.querySelectorAll("img")].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
    if (t.report) await infLayout(host); else czPaginate(host);
    const { exportSheets } = await import(new URL("assets/js/pdf-export.js", document.baseURI).href);
    const name = czFilename(t), blob = await exportSheets([...host.querySelectorAll(".sheet")], name, { blob: true });
    const saved = folder ? await czWriteFile(folder, name, blob) : false;
    if (saved === "cancel") toast("No se guardó: ya existía un PDF con ese nombre.");
    else if (folder && !saved && !czToDownloads("No se pudo guardar en la carpeta «" + folder.name + "»: puede que se haya movido, borrado o que el PDF esté abierto."))
      return czError("No se guardó el PDF. Usa «Cambiar carpeta» y vuelve a descargar.");
    else if (saved) toast("PDF guardado en la carpeta «" + folder.name + "».");
    else { pdfDownload(blob, name); toast("PDF descargado. Revisa tu carpeta Descargas."); }
    if (saved !== "cancel" && czEditable(t)) {
      event(t, (saved ? "PDF guardado en carpeta " : "Descarga de PDF iniciada ") + (t.report?.number || t.quote.number));
      if (!save()) { czError("El PDF se generó, pero no se pudo guardar su registro de descarga."); return; }
      try { await LexStore.flush?.(); } catch (e) { czError("El PDF se generó, pero su registro no se sincronizó: " + e.message); }
    }
  } catch (e) {
    console.error(e); czError("No se pudo crear el PDF: " + (e.message || e));
  } finally {
    host?.remove(); czExporting = false;
    const b = document.querySelector(".cz-pdf"); if (b) { b.disabled = false; b.textContent = "↓ Descargar PDF"; }
  }
}

/* ---------- Carpeta de cada tipo (Chrome y Edge) ----------
   La carpeta se elige con la ventana de Windows y se recuerda por tipo en este navegador.
   «Cambiar carpeta» permite reemplazarla en cualquier momento. El PDF nunca va a Descargas sin
   avisar: si falta la carpeta, el permiso o la escritura, se pregunta antes (31/12/2026). */
const czFolders = {};
const czCanFolders = () => typeof window.showDirectoryPicker === "function";
function czFolderDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("lexsan-carpetas", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("carpetas");
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
}
async function czFolderGet(type) {
  if (czFolders[type]) return czFolders[type];
  try {
    const store = (await czFolderDb()).transaction("carpetas").objectStore("carpetas");
    return czFolders[type] = await new Promise(resolve => { const q = store.get(type); q.onsuccess = () => resolve(q.result || null); q.onerror = () => resolve(null); });
  } catch { return null; }
}
async function czFolderSet(type, handle) {
  czFolders[type] = handle;
  try {
    const tx = (await czFolderDb()).transaction("carpetas", "readwrite");
    tx.objectStore("carpetas").put(handle, type);
    await new Promise(resolve => { tx.oncomplete = tx.onerror = resolve; });
  } catch {}
}
const czToDownloads = reason => confirm(reason + "\n\n¿Descargarlo en la carpeta Descargas?");
const czFolderSkip = (type, value) => { try { if (value === undefined) return localStorage.getItem("lexsan-carpeta-descargas-" + type) === "1"; value ? localStorage.setItem("lexsan-carpeta-descargas-" + type, "1") : localStorage.removeItem("lexsan-carpeta-descargas-" + type); } catch {} return false; };
async function czPickFolder(type) {
  type ||= czTypeOf(czCurrent());
  try {
    const handle = await window.showDirectoryPicker({ id: "lexsan-" + type, mode: "readwrite" });
    await czFolderSet(type, handle); czFolderSkip(type, false); czFolderLabel();
    toast((type === "informe" ? "Los informes" : "Las cotizaciones " + czTypes[type].short) + " se guardarán en «" + handle.name + "».");
    return handle;
  } catch { return null; }
}
async function czFolderReady(type) {
  if (!czCanFolders()) return null;
  let handle = await czFolderGet(type);
  if (!handle) {
    if (czFolderSkip(type)) return null;
    toast("Elige la carpeta donde se guardarán " + (type === "informe" ? "los informes" : "las cotizaciones " + czTypes[type].short) + ".");
    handle = await czPickFolder(type);
    // Solo se recuerda Descargas si la persona lo acepta; cerrar la ventana ya no lo decide.
    if (!handle) {
      if (!czToDownloads("No se eligió una carpeta para " + (type === "informe" ? "los informes" : "las cotizaciones " + czTypes[type].short) + ".")) return "cancel";
      czFolderSkip(type, true); return null;
    }
  }
  try {
    if (await handle.queryPermission({ mode: "readwrite" }) === "granted" || await handle.requestPermission({ mode: "readwrite" }) === "granted") return handle;
  } catch {}
  return czToDownloads("El navegador no dio permiso para guardar en la carpeta «" + handle.name + "».") ? null : "cancel";
}
async function czWriteFile(folder, name, blob) {
  try {
    let exists = false;
    try { await folder.getFileHandle(name); exists = true; } catch {}
    if (exists && !confirm("Ya existe «" + name + "» en la carpeta " + folder.name + ". ¿Reemplazarlo?")) return "cancel";
    const file = await folder.getFileHandle(name, { create: true }), out = await file.createWritable();
    await out.write(blob); await out.close();
    return true;
  } catch (e) { console.error(e); return false; }
}
async function czFolderLabel() {
  const t = czCurrent(), label = document.getElementById("cz-folder-name"); if (!t || !label) return;
  const handle = await czFolderGet(czTypeOf(t));
  label.textContent = handle ? handle.name : "Descargas";
}

/* ---------- Pintado ---------- */
/* En la general, la NOTA 01 siempre es la de costos variables (pedido del 16/12/2026). */
function czFixedNote(t) {
  if (!t || czTypeOf(t) !== "general" || !czEditable(t)) return;
  const annex = t.quote.annex ||= {}, lines = String(annex.notes || "").split("\n").map(x => x.trim()).filter(Boolean);
  if (czKey(lines[0]) === czKey(LexQuoteTemplates.variable)) return;
  annex.notes = [LexQuoteTemplates.variable, ...lines.filter(x => czKey(x) !== czKey(LexQuoteTemplates.variable))].join("\n");
  if (annex.auto) annex.auto.notes = annex.notes;
  // Un borrador recién abierto no se guarda solo por la nota: si se vuelve sin escribir nada, se descarta.
  if (t !== cz.fresh) save();
}
function czRender() {
  document.body.classList.add("cz-only");
  const page = document.getElementById("page"); if (!page) return;
  const t = czCurrent();
  if (cz.view === "edit") czFixedNote(t);
  if (cz.view === "edit" && !t) cz.view = "home";
  page.innerHTML = cz.view === "edit" ? czEditor(t) : czHome();
  czTopbar();
  if (cz.view === "edit") czFolderLabel();
}
function czRenderKeep(id) {
  const field = document.getElementById(id), pos = field?.selectionStart;
  czRender();
  const next = document.getElementById(id); next?.focus(); if (pos != null) next?.setSelectionRange(pos, pos);
}
function czTopbar() {
  const head = document.querySelector(".topbar > div:first-child");
  if (head && !head.querySelector(".cz-brand")) head.innerHTML = `<div class="cz-brand"><img src="${czIcon}" alt=""><span><b>LEXSAN</b> Cotizaciones</span></div>`;
  const actions = document.querySelector(".top-actions"); if (!actions || actions.querySelector(".cz-logout")) return;
  if (LexStore.mode === "firebase") actions.insertAdjacentHTML("beforeend", '<button class="button ghost sm cz-logout" onclick="logout()">Cerrar sesión</button>');
}
/* Pegar texto en las listas editables sin formato. */
document.addEventListener("paste", e => {
  const list = e.target.closest?.(".ed-block"); if (!list) return;
  if ([...(e.clipboardData?.items || [])].some(i => i.type.startsWith("image/"))) return;
  const text = e.clipboardData?.getData("text/plain"); if (!text) return;
  e.preventDefault(); document.execCommand("insertText", false, text);
});
/* Todo el portal se reduce a esta pantalla. */
const czSaveBase = save;
save = function () { cz.fresh = null; const result = czSaveBase.apply(this, arguments); czFilenameRefresh(); return result; };
// Una sincronización no redibuja la hoja mientras alguien escribe en ella.
render = function () { if (cz.view === "edit" && document.activeElement?.closest?.(".cz-paper")) return; czRender(); };
go = function () { cz.view = "home"; cz.id = null; modal = null; czRender(); };
renderTicketModal = function () { if (cz.view === "edit") czRender(); };
openTicket = function (id) { czOpen(id); };
closeModal = function () { document.getElementById("modal-root").innerHTML = ""; };
// El portal antiguo se dibuja antes de cargar este archivo: se reemplaza de inmediato.
if (LexStore.mode === "local" || LexSession.ready) czRender();
