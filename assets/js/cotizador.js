/* Cotizador LEXSAN: el portal se reduce a hacer cotizaciones.
   La cotización se edita directamente sobre la hoja, con el mismo diseño del PDF:
   general (membrete S.A.C.), Raciemsa y Supermix (membrete de la persona natural).
   El PDF se genera desde la misma plantilla en modo de solo lectura.
   Ningún cliente, precio, dirección ni cuenta está escrito en este archivo: salen
   del catálogo privado (quoteLibrary) y de los datos de cada cotización. */
const cz = { view: "home", id: null, search: "" };
const czTypes = {
  general: { title: "Cotización general", hint: "Cualquier cliente · total con IGV" },
  supermix: { title: "Cotización Supermix", hint: "Desglose de costos · 16 % · sin IGV" },
  raciemsa: { title: "Cotización Raciemsa", hint: "Solo base imponible · crédito 30 días" },
};
const czIcons = {
  general: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
  supermix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h2l1-6h9l2 6h4"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M9 11l2-5h4l2 5"/></svg>',
  raciemsa: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="13" height="9" rx="1"/><path d="M15 10h4l3 3v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
};
const czGroups = ["Materiales", "Equipos utilizados", "Mano de obra", "Suministros"];
const czIcon = "assets/img/lexsan-r.png";
const czFooterText = "Si usted tiene alguna consulta sobre la cotización, agradeceremos ponerse en contacto con nosotros Estamos a su disposición y a la espera de su orden.";

function czSegmentClient(type) {
  if (type === "general") return null;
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
  const q = cz.search.trim().toLowerCase();
  const rows = db.tickets.filter(t => t.kind === "cotizacion" || t.quote?.number)
    .filter(t => !q || [t.quote?.number, client(t.clientId).name, t.equipment, t.serial].join(" ").toLowerCase().includes(q))
    .sort((a, b) => String(b.createdAt || b.received).localeCompare(String(a.createdAt || a.received)) || b.id - a.id)
    .slice(0, 60);
  const buttons = Object.entries(czTypes).map(([type, x]) => {
    const missing = type !== "general" && !czSegmentClient(type);
    return `<button class="cz-type cz-type-${type}" ${missing ? "disabled title=\"El cliente no está registrado en el catálogo\"" : ""} onclick="czNew('${type}')"><i>${czIcons[type]}</i><b>${esc(x.title)}</b><span>${esc(missing ? "No disponible" : x.hint)}</span><em>${missing ? "" : "Crear →"}</em></button>`;
  }).join("");
  return `<section class="cz">
    <h1>Nueva cotización</h1>
    <p class="cz-sub">Elige el tipo. Se abre la hoja tal como sale en el PDF: escribe sobre ella y descárgala.</p>
    <div class="cz-types">${buttons}</div>
    <div class="cz-listhead"><h2>Cotizaciones recientes</h2><input id="cz-search" placeholder="Buscar por número, cliente, equipo o placa" value="${esc(cz.search)}" oninput="cz.search=this.value;czRenderKeep('cz-search')"></div>
    <div class="cz-list">${rows.length ? `<table><thead><tr><th>N.º</th><th>Fecha</th><th>Cliente</th><th>Servicio / equipo</th><th class="num">Total</th><th></th></tr></thead><tbody>${rows.map(t => {
      const v = calc(t), base = t.quote.presentation === "base";
      return `<tr><td>${t.quote.number ? `<b class="cz-no">${esc(t.quote.number)}</b>` : '<span class="cz-draft">Borrador</span>'}</td><td>${esc(czDate(t.quote.date || t.received))}</td><td><b class="cz-client">${esc(client(t.clientId).name)}</b><small>${esc(czTypes[czTypeOf(t)]?.title.replace("Cotización ", "") || "")}</small></td><td class="cz-muted">${esc(t.equipment || "")}${t.serial ? " · " + esc(t.serial) : ""}</td><td class="num">${czMoney(base ? v.base : v.gross)}<small>${base ? "sin IGV" : "con IGV"}</small></td><td class="cz-actions"><button class="button outline sm" onclick="czOpen(${t.id})">Abrir</button><button class="button ghost sm" onclick="czCopy(${t.id})">Copiar</button></td></tr>`;
    }).join("")}</tbody></table>` : '<p class="cz-empty">Aún no hay cotizaciones.</p>'}</div>
  </section>`;
}

/* ---------- Crear, abrir, copiar ---------- */
function czDefaults(type) {
  return type === "supermix"
    ? { payment: "Crédito 30 días.", taxes: "Agregar 18% IGV.", deadline: "01 días", place: "Taller Lexsan Radiadores", validity: "07 Dias", warranty: "" }
    : { payment: "Contado", taxes: type === "general" ? "Incluye 18 % igv" : "No Incluye 18 % igv", deadline: "01 Dias habiles", place: "Taller Lexsan Radiadores", validity: "07 Dias", warranty: "" };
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
  const profile = db.quoteLibrary?.profiles?.[id] || {}, type = czTypeOf(t);
  t.clientId = id;
  applyClientProfile(t, profile);
  if (type !== "supermix") { t.quote.format = "standard"; delete t.quote.letter; }
  if (type === "general") t.quote.presentation = "total";
  if (type === "supermix" && t.quote.overheadPercent === undefined) t.quote.overheadPercent = 16;
  if (profile.paymentDays) t.quote.conditions.payment = type === "supermix" ? "Crédito " + profile.paymentDays + " días." : "Credito " + profile.paymentDays + " Dias";
  const c = db.clients.find(x => x.id === id);
  t.quote.customer = { contact: profile.contact || c?.contact || "", phone: c?.phone || "" };
  if (profile.unitPrefix && !t.serial) t.serial = profile.unitPrefix;
}
function czNew(type) {
  const t = czBlank(type);
  if (type !== "general") {
    const id = czSegmentClient(type);
    if (!id) return toast("Ese cliente no está registrado.");
    czUseClient(t, id);
    if (type === "supermix") { const set = czCostSets().find(x => x.default) || czCostSets()[0]; if (set) t.quote.lines = czSetLines(set); }
  } else {
    t.quote.bankAccounts = defaultBankAccounts(quoteIssuer(t).id);
  }
  db.tickets.push(t);
  event(t, "Cotización creada (" + czTypes[type].title + ")");
  save();
  czOpen(t.id);
}
function czCopy(id) {
  const source = ticket(id); if (!source) return;
  const type = czTypeOf(source), t = czBlank(type);
  for (const key of ["clientId", "equipment", "serial"]) t[key] = source[key];
  t.vehicle = structuredClone(source.vehicle || { brand: "", model: "" });
  Object.assign(t.quote, { ...structuredClone(source.quote), number: "", version: 1, czType: type, date: iso() });
  for (const key of ["issuerName", "issuerRuc", "numberClientId", "nextNumber", "templateIds"]) delete t.quote[key];
  t.copiedFrom = source.id;
  db.tickets.push(t);
  event(t, "Copia de la cotización " + (source.quote.number || cid(source.id)));
  save();
  czOpen(t.id);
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
function czOpen(id) { cz.view = "edit"; cz.id = id; modal = id; tab = "evaluacion"; czRender(); window.scrollTo(0, 0); }
function czBack() { cz.view = "home"; cz.id = null; modal = null; czRender(); window.scrollTo(0, 0); }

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
  const { own, builtin } = quoteTemplateChoices();
  return `<div class="no-pdf cz-tplbar"><label>Llenar la descripción con un servicio: <select onchange="czTemplate(this.value);this.value=''"><option value="">Elegir servicio…</option>${[...own, ...builtin].map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("")}</select></label><span>Puedes escribir y borrar líneas directamente en la lista.</span></div>`;
}
function czNumberField(t, mode) {
  const yy = (t.quote.date || iso()).slice(2, 4);
  if (t.quote.number || mode === "pdf") return `<b>${esc(t.quote.number || "____-" + yy)}</b>`;
  const auto = quoteSeriesMinimum(t, false), shown = Number(t.quote.nextNumber || 0) || auto;
  return `<input class="ed ed-num" id="cz-number" inputmode="numeric" value="${shown}" onchange="czSetNumber(this)" title="Número de cotización: puedes cambiarlo"><b>-${esc(yy)}</b>`;
}
function czClientBlock(t, mode, type) {
  const c = db.clients.find(x => x.id === t.clientId), q = t.quote, nc = q.newClient || {};
  const ruc = type === "general" && mode !== "pdf"
    ? `<input class="ed" id="cz-ruc" list="cz-clients" inputmode="numeric" maxlength="11" size="12" placeholder="RUC o DNI" value="${esc(c?.id || nc.id || "")}" oninput="czClientId(this.value)">`
    : `<span>${esc(c?.id || nc.id || "")}</span>`;
  const name = type === "general" && mode !== "pdf"
    ? `<input class="ed ed-wide" id="cz-name" list="cz-names" placeholder="Empresa o cliente" value="${esc(c?.name || nc.name || "")}" oninput="czClientName(this.value)">`
    : `<span>${esc(c?.name || nc.name || "")}</span>`;
  return { ruc, name, lists: type === "general" && mode !== "pdf" ? `<datalist id="cz-clients">${db.clients.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</datalist><datalist id="cz-names">${db.clients.map(x => `<option value="${esc(x.name)}"></option>`).join("")}</datalist>` : "" };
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
  const kind = type === "general" ? "sac" : "pn", cb = czClientBlock(t, mode, type);
  const editable = mode !== "pdf";
  const rows = q.lines.map((l, i) => `<tr>
      <td class="c">${editable ? `<input class="ed ed-c" value="${esc(l.qty)}" oninput="czLine(${i},'qty',this.value)">` : esc(czNum(l.qty))}</td>
      <td class="c">${czField(mode, l.code ?? t.serial ?? "", `czLine(${i},'code',this.value)`, { cls: "ed-c", ph: "cód." })}</td>
      <td>${czField(mode, l.desc, `czLine(${i},'desc',this.value)`, { cls: "ed-wide", ph: "Descripción del trabajo o producto", list: "cz-lines" })}</td>
      <td class="r">${editable ? `<input class="ed ed-r" id="cz-p-${i}" value="${esc(czMoney(l.price))}" onfocus="this.value=czLineRaw(${i});this.select()" onblur="this.value=czMoney(czLineRaw(${i}))" oninput="czLine(${i},'price',this.value)">` : czMoney(l.price)}</td>
      <td class="r" id="cz-a-${i}">${czMoney(round(l.qty * l.price))}</td>
      ${editable ? `<td class="no-pdf sh-x"><button class="cz-x" title="Quitar fila" onclick="czRemoveLine(${i})">×</button></td>` : ""}</tr>`).join("");
  const hasPhotos = (quotePhotos.get(t) || []).length > 0;
  const brandBig = czField(mode, t.vehicle?.brand, "czBrand(this.value)", { cls: "ed-big", ph: type === "general" ? "MARCA Y MODELO (ej.: VOLVO FH)" : "MARCA Y MODELO" });
  const filler = `<tr class="sh-fill"><td></td><td></td><td class="sh-veh ${hasPhotos ? "has-photo" : ""}"><div class="sh-cellbox">${czCellPhotos(t, mode)}${brandBig}</div></td><td></td><td></td>${editable ? '<td class="no-pdf sh-x"></td>' : ""}</tr>`;
  const discount = editable ? `<input class="ed ed-r" value="${esc(czMoney(q.discount))}" onfocus="this.value=czRaw(czCurrent().quote.discount)" onblur="this.value=czMoney(czRaw(czCurrent().quote.discount))" oninput="czDiscount(this.value)">` : czMoney(q.discount);
  const totals = type === "general"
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
  return `<div class="sheet sheet-${type}">${czLetterhead(t, kind)}
    <div class="sh-head2"><div class="sh-l">
      ${czKV("RUC", cb.ruc)}${czKV("ATENCION", cb.name)}
      ${czKV("CLIENTE", czField(mode, q.customer?.contact, "czSet('customer','contact',this.value)", { ph: "Ing. Nombre" }))}
      ${czKV("CELULAR", czField(mode, q.customer?.phone, "czSet('customer','phone',this.value)", { ph: "celular", size: 11 }))}
    </div><div class="sh-r"><div class="kv sh-numline"><span class="k">COTIZACION:</span><span class="v">${czNumberField(t, mode)}</span></div>${czSellerRows(t, mode)}</div></div>${cb.lists}
    <table class="sh-items"><thead><tr><th>CANT.</th><th>COD.</th><th>DESCRIPCION</th><th>P.UNIT.</th><th>IMPORTE</th>${editable ? '<th class="no-pdf sh-x"></th>' : ""}</tr></thead><tbody>${rows}${filler}</tbody></table>
    ${editable ? `<div class="no-pdf cz-under"><button class="button outline sm" onclick="czAddLine()">＋ Agregar fila</button><span>COD.: placa o código de la unidad. El precio usual se pone solo; cámbialo si hace falta.${type === "general" ? " En TOTAL puedes escribir el total con IGV." : ""}</span>${czLineOptions(t)}</div>${czHistoryBox(t)}` : ""}
    <div class="sh-bottom"><table class="sh-terms"><caption>TERMINOS Y CONDICIONES</caption>${terms}</table><table class="sh-totals">${totals}</table></div>
    ${czFooter(kind)}</div>
  <div class="sheet sheet-${type}">${czLetterhead(t, kind)}
    ${czTemplateBar(t, mode)}
    ${hasDesc ? `<h3 class="sh-h3">DESCRIPCIÓN DEL SERVICIO:</h3><p class="sh-item">${itemTitle}<br><span class="sh-motor">${motor}</span></p>${czList(mode, annex.body, "czListInput(this,'body')", false, "Escribe un paso del servicio (uno por línea)")}` : ""}
    <div class="sh-notes-wrap">${czNotes(mode, annex.notes)}</div>
    ${czBankTable(t, mode)}
    <p class="sh-nocambios">NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES.</p>
    ${czFooter(kind)}</div>`;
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
      ${czKV("ATENCION", czField(mode, q.customer?.contact, "czSet('customer','contact',this.value)", { ph: "Ing. Nombre" }))}
      ${czKV("CELULAR", czField(mode, q.customer?.phone, "czSet('customer','phone',this.value)", { ph: "celular", size: 11 }))}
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
  return type === "supermix" ? czSheetSupermix(t, mode) : czSheetStandard(t, mode, type);
}

/* ---------- Pantalla de edición ---------- */
function czEditor(t) {
  const locked = t.status !== "evaluacion";
  return `<section class="cz-edit quote-workspace">
    <div class="cz-bar"><button class="button ghost cz-back" onclick="czBack()">← Volver</button><div class="cz-bar-title"><b>${esc(czTypes[czTypeOf(t)].title)}</b>${t.quote.number ? `<span class="cz-no">N.º ${esc(t.quote.number)}</span>` : '<span class="cz-draft">Borrador</span>'}</div>
      <span class="cz-hint">${locked ? "Cotización aprobada: solo lectura. Usa «Copiar» en la lista para hacer otra." : "Escribe en los recuadros amarillos. El amarillo no sale en el PDF."}</span>
      <span id="cz-error" role="alert"></span>${locked ? "" : `<button class="button cz-pdf" onclick="czPdf()">↓ Descargar PDF</button>`}</div>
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
  const type = czTypeOf(t), when = x => String(x.quote.date || x.received || "");
  return db.tickets.filter(x => x !== t && x.quote?.lines?.length && czTypeOf(x) === type)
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
  for (const d of [...czLinePrices().map(x => x.desc), ...[...count].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([d]) => d)]) {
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
  if (!t.equipment.trim()) { t.equipment = tpl.label.replace(/\s*\(.*?\)\s*/g, " ").trim(); annex.title = t.equipment; }
  if (tpl.body) annex.body = annex.body?.trim() ? annex.body.trim() + "\n" + tpl.body : tpl.body;
  const existing = (annex.notes || "").split("\n").map(s => s.trim()).filter(Boolean);
  // En Supermix la nota de costos variables ya va fija en la hoja.
  const notes = (tpl.notes || "").split("\n").map(s => s.trim())
    .filter(s => s && !s.includes("[") && !existing.includes(s) && !(czTypeOf(t) === "supermix" && /costos calculados/i.test(s)));
  annex.notes = [...existing, ...notes].join("\n");
  save(); czRender(); toast("Descripción lista. Puedes editarla en la hoja.");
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
function czClientId(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const id = value.replace(/\D/g, ""), found = db.clients.find(c => c.id === id);
  if (found) { czUseClient(t, found.id); t.quote.newClient = null; save(); czRender(); return; }
  t.clientId = ""; t.quote.newClient = { ...(t.quote.newClient || {}), id }; save();
}
function czClientName(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const found = db.clients.find(c => c.name.toLowerCase() === value.trim().toLowerCase());
  if (found) { czUseClient(t, found.id); t.quote.newClient = null; save(); czRender(); return; }
  if (t.clientId) t.clientId = "";
  t.quote.newClient = { ...(t.quote.newClient || {}), name: value.trim() }; save();
}
function czError(message) {
  const box = document.getElementById("cz-error"); if (box) box.textContent = message || "";
  if (message) toast(message);
  return false;
}

/* ---------- PDF ---------- */
function czFilename(t) {
  const clean = s => String(s || "").normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim();
  return (clean("COTIZACION Nº" + t.quote.number + " " + (t.equipment || "") + (t.serial ? " " + t.serial : "")).slice(0, 150) + " - " + clean(client(t.clientId).name).slice(0, 60)).replace(/[. ]+$/, "") + ".pdf";
}
let czExporting = false;
async function czPdf() {
  const t = czCurrent(); if (!t || czExporting) return;
  czError("");
  if (czEditable(t)) {
    if (!t.clientId) {
      const n = t.quote.newClient || {};
      if (!/^(\d{8}|\d{11})$/.test(n.id || "") || !(n.name || "").trim()) return czError("Completa el RUC (11 dígitos) o DNI (8) y el nombre del cliente (arriba, en RUC y ATENCION).");
      const c = { id: n.id, type: n.id.length === 11 ? "ruc" : "dni", name: n.name.trim().toUpperCase(), contact: t.quote.customer?.contact || "", phone: t.quote.customer?.phone || "" };
      db.clients.push(c); const keep = structuredClone(t.quote.customer || {}); czUseClient(t, c.id); t.quote.customer = keep; t.quote.newClient = null;
    }
    t.quote.lines = t.quote.lines.filter(l => String(l.desc).trim() || Number(l.price));
    if (!t.quote.lines.length) { czRender(); return czError("Agrega al menos una fila con descripción y precio."); }
    if (t.quote.lines.some(l => !String(l.desc).trim() || !(Number(l.qty) > 0))) { czRender(); return czError("Cada fila necesita descripción y cantidad mayor que cero."); }
    const v = calc(t);
    if ((t.quote.discount || 0) > v.sum + (v.overhead || 0)) return czError("El descuento no puede superar el subtotal.");
    if (!t.equipment.trim()) t.equipment = t.quote.lines[0].desc;
    (t.quote.annex ||= {}).title = t.equipment.trim();
    try { await ensureQuoteNumber(t); } catch { return czError("No se pudo asignar el número de cotización. Revisa tu conexión."); }
    if (!save()) return czError("No se pudo guardar la cotización.");
    try { await LexStore.flush?.(); } catch (e) { return czError("No se pudo guardar: " + e.message); }
    event(t, "PDF descargado " + t.quote.number);
    save();
    czRender();
  }
  czExporting = true;
  const button = document.querySelector(".cz-pdf"); if (button) { button.disabled = true; button.textContent = "Generando PDF…"; }
  const host = document.createElement("div");
  host.className = "cz-export";
  host.innerHTML = czSheets(t, "pdf");
  document.body.appendChild(host);
  try {
    await Promise.all([...host.querySelectorAll("img")].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
    const { exportSheets } = await import(new URL("assets/js/pdf-export.js", document.baseURI).href);
    await exportSheets([...host.querySelectorAll(".sheet")], czFilename(t));
    toast("PDF descargado. Revisa tu carpeta Descargas.");
  } catch (e) {
    console.error(e); czError("No se pudo crear el PDF: " + (e.message || e));
  } finally {
    host.remove(); czExporting = false;
    const b = document.querySelector(".cz-pdf"); if (b) { b.disabled = false; b.textContent = "↓ Descargar PDF"; }
  }
}

/* ---------- Pintado ---------- */
function czRender() {
  document.body.classList.add("cz-only");
  const page = document.getElementById("page"); if (!page) return;
  const t = czCurrent();
  if (cz.view === "edit" && !t) cz.view = "home";
  page.innerHTML = cz.view === "edit" ? czEditor(t) : czHome();
  czTopbar();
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
// Una sincronización no redibuja la hoja mientras alguien escribe en ella.
render = function () { if (cz.view === "edit" && document.activeElement?.closest?.(".cz-paper")) return; czRender(); };
go = function () { cz.view = "home"; cz.id = null; modal = null; czRender(); };
renderTicketModal = function () { if (cz.view === "edit") czRender(); };
openTicket = function (id) { czOpen(id); };
closeModal = function () { document.getElementById("modal-root").innerHTML = ""; };
// El portal antiguo se dibuja antes de cargar este archivo: se reemplaza de inmediato.
if (LexStore.mode === "local" || LexSession.ready) czRender();
