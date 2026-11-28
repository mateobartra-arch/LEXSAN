/* Cotizador LEXSAN: el portal se reduce a hacer cotizaciones y descargar el PDF.
   Una pantalla de inicio (tres tipos + últimas cotizaciones) y un formulario de una
   sola página. Reutiliza la numeración por emisor, las plantillas, las cuentas y el
   generador de PDF. Ningún cliente, precio ni cuenta está escrito en este archivo. */
const cz = { view: "home", id: null, search: "" };
const czTypes = {
  general: { title: "Cotización general", hint: "Cualquier cliente · total con IGV" },
  supermix: { title: "Cotización Supermix", hint: "Desglose de costos · 16 % · sin IGV" },
  raciemsa: { title: "Cotización Raciemsa", hint: "Sin IGV · crédito 30 días" },
};
/* El cliente de cada tipo especial sale del perfil del catálogo privado. */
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
function czPayment(profile) {
  return profile.paymentDays ? "Crédito " + profile.paymentDays + " días" : "Contado";
}

/* ---------- Pantalla de inicio ---------- */
function czHome() {
  const q = cz.search.trim().toLowerCase();
  const rows = db.tickets.filter(t => t.kind === "cotizacion" || t.quote?.number)
    .filter(t => !q || [t.quote?.number, client(t.clientId).name, t.equipment, t.serial].join(" ").toLowerCase().includes(q))
    .sort((a, b) => String(b.createdAt || b.received).localeCompare(String(a.createdAt || a.received)) || b.id - a.id)
    .slice(0, 60);
  const buttons = Object.entries(czTypes).map(([type, x]) => {
    const missing = type !== "general" && !czSegmentClient(type);
    return `<button class="cz-type" ${missing ? "disabled title=\"El cliente no está registrado en el catálogo\"" : ""} onclick="czNew('${type}')"><b>${esc(x.title)}</b><span>${esc(missing ? "No disponible" : x.hint)}</span></button>`;
  }).join("");
  return `<section class="cz">
    <h1>Cotizaciones</h1>
    <p class="cz-sub">Elige el tipo de cotización, completa la hoja y descarga el PDF.</p>
    <div class="cz-types">${buttons}</div>
    <div class="cz-listhead"><h2>Últimas cotizaciones</h2><input id="cz-search" placeholder="Buscar por número, cliente, equipo o placa" value="${esc(cz.search)}" oninput="cz.search=this.value;czRenderKeep('cz-search')"></div>
    <div class="cz-list">${rows.length ? `<table><thead><tr><th>N.º</th><th>Fecha</th><th>Cliente</th><th>Servicio / equipo</th><th class="num">Total</th><th></th></tr></thead><tbody>${rows.map(t => {
      const v = calc(t), base = t.quote.presentation === "base";
      return `<tr><td><b>${esc(t.quote.number || "Borrador")}</b></td><td>${esc(t.received || "")}</td><td>${esc(client(t.clientId).name)}</td><td>${esc(t.equipment || "")}${t.serial ? " · " + esc(t.serial) : ""}</td><td class="num">${fmt(base ? v.base : v.gross)}<small>${base ? "sin IGV" : "con IGV"}</small></td><td class="cz-actions"><button class="button outline sm" onclick="czOpen(${t.id})">Abrir</button><button class="button ghost sm" onclick="czCopy(${t.id})">Copiar</button></td></tr>`;
    }).join("")}</tbody></table>` : '<p class="cz-empty">Aún no hay cotizaciones.</p>'}</div>
  </section>`;
}

/* ---------- Crear, abrir y copiar ---------- */
function czBlank(type) {
  return {
    id: LexStore.nextId(db), kind: "cotizacion", requiresOT: false, clientId: "", equipment: "", serial: "", productCode: "",
    received: iso(), createdAt: new Date().toISOString(), status: "evaluacion",
    eval: { condition: "", findings: "", fixes: "", photos: [] },
    quote: { number: "", version: 1, pricingMode: "items", czType: type, lines: [{ desc: "", qty: 1, price: 0 }], discount: 0, gross: null,
      conditions: { deadline: "01 día hábil", place: "Taller Lexsan Radiadores", validity: "07 días", payment: "Contado", warranty: "" },
      terms: "", annex: { title: "", body: "", notes: "" }, customer: {} },
    vehicle: { brand: "", model: "" },
    work: { responsible: "", start: "", finished: "", qc: false, delivered: "", progress: [] },
    doc: { type: "", number: "", date: "" }, paid: 0, payments: [], receipts: [], events: [],
  };
}
function czUseClient(t, id) {
  const profile = db.quoteLibrary?.profiles?.[id] || {};
  t.clientId = id;
  applyClientProfile(t, profile);
  if (czTypeOf(t) !== "supermix") { t.quote.format = "standard"; delete t.quote.letter; }
  if (czTypeOf(t) === "general") { t.quote.presentation = "total"; }
  t.quote.conditions.payment = czPayment(profile);
  const c = db.clients.find(x => x.id === id);
  t.quote.customer = { contact: profile.contact || c?.contact || "", phone: c?.phone || "" };
  if (profile.unitPrefix && !t.serial) t.serial = profile.unitPrefix;
  if (czTypeOf(t) === "supermix" && t.quote.lines.length === 1 && !t.quote.lines[0].desc) t.quote.lines = [];
}
function czNew(type) {
  const t = czBlank(type);
  if (type !== "general") {
    const id = czSegmentClient(type);
    if (!id) return toast("Ese cliente no está registrado.");
    czUseClient(t, id);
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
  const t = czBlank(czTypeOf(source));
  for (const key of ["clientId", "equipment", "serial"]) t[key] = source[key];
  t.vehicle = structuredClone(source.vehicle || { brand: "", model: "" });
  const q = structuredClone(source.quote);
  Object.assign(t.quote, { ...q, number: "", version: 1, czType: czTypeOf(source) });
  for (const key of ["issuerName", "issuerRuc", "numberClientId", "nextNumber", "templateIds"]) delete t.quote[key];
  t.copiedFrom = source.id;
  db.tickets.push(t);
  event(t, "Copia de la cotización " + (source.quote.number || cid(source.id)));
  save();
  czOpen(t.id);
  toast("Copia lista: cambia lo necesario y descarga el PDF. Tendrá un número nuevo.");
}
function czOpen(id) {
  cz.view = "edit"; cz.id = id; modal = id; tab = "evaluacion";
  czRender(); window.scrollTo(0, 0);
}
function czBack() {
  cz.view = "home"; cz.id = null; modal = null;
  czRender(); window.scrollTo(0, 0);
}

/* ---------- Formulario de una página ---------- */
function czEditor(t) {
  const type = czTypeOf(t), fixed = type !== "general", detailed = t.quote.format === "detailed";
  const locked = t.status !== "evaluacion";
  const dis = locked ? "disabled" : "";
  const c = db.clients.find(x => x.id === t.clientId);
  const q = t.quote, cond = q.conditions || (q.conditions = {}), annex = q.annex || (q.annex = {});
  const brand = [t.vehicle?.brand, t.vehicle?.model].filter(Boolean).join(" ");
  const { own, builtin } = quoteTemplateChoices();
  const auto = quoteSeriesMinimum(t, false), shown = Number(q.nextNumber || 0) || auto;
  const library = libraryBankAccounts(), selected = new Set((q.bankAccounts || []).map(bankKey));
  const photos = quotePhotos.get(t) || [];
  const row = (l, i) => detailed
    ? `<tr><td><select ${dis} onchange="czLine(${i},'costGroup',this.value)">${quoteCostGroups.map(g => `<option ${(l.costGroup || "Materiales") === g ? "selected" : ""}>${g}</option>`).join("")}</select></td><td class="cz-desc"><input ${dis} value="${esc(l.desc)}" oninput="czLine(${i},'desc',this.value)" placeholder="Material, equipo o mano de obra"></td><td><input class="cz-unit" ${dis} value="${esc(l.unit || "und")}" oninput="czLine(${i},'unit',this.value)"></td><td><input class="cz-n" type="number" min="0.01" step="0.01" ${dis} value="${l.qty}" oninput="czLine(${i},'qty',this.value)"></td><td><input class="cz-n" type="number" min="0" step="0.01" ${dis} value="${l.price}" oninput="czLine(${i},'price',this.value)"></td><td class="num" id="cz-amount-${i}">${fmt(round(l.qty * l.price))}</td><td>${locked ? "" : `<button class="cz-x" title="Quitar fila" onclick="czRemoveLine(${i})">×</button>`}</td></tr>`
    : `<tr><td class="cz-desc"><input ${dis} value="${esc(l.desc)}" oninput="czLine(${i},'desc',this.value)" placeholder="Ej.: Mantenimiento, reparación de radiador de H2O"></td><td><input class="cz-n" type="number" min="0.01" step="0.01" ${dis} value="${l.qty}" oninput="czLine(${i},'qty',this.value)"></td><td><input class="cz-n" type="number" min="0" step="0.01" ${dis} value="${l.price}" oninput="czLine(${i},'price',this.value)"></td><td class="num" id="cz-amount-${i}">${fmt(round(l.qty * l.price))}</td><td>${locked ? "" : `<button class="cz-x" title="Quitar fila" onclick="czRemoveLine(${i})">×</button>`}</td></tr>`;
  return `<section class="cz cz-edit quote-workspace">
    <div class="cz-top"><button class="button ghost" onclick="czBack()">← Volver</button>
      <div class="cz-title"><h1>${esc(czTypes[type].title)}</h1><span>${esc(quoteIssuerPrint(t).name)}</span></div>
      <div class="cz-number">${q.number ? `<label>Cotización N.º</label><b>${esc(q.number)}</b>` : `<label for="cz-number">Cotización N.º</label><span><input id="cz-number" type="number" min="1" max="999999" step="1" value="${shown}" onchange="czSetNumber(this)"><b>-${esc(iso().slice(2, 4))}</b></span><small id="cz-number-note">${shown < auto ? "Menor que el siguiente (" + auto + "): revisa que no esté repetido." : ""}</small>`}</div></div>
    ${locked ? '<p class="cz-note">Esta cotización ya fue aprobada y no se puede editar. Usa «Copiar» para hacer una nueva.</p>' : ""}

    <div class="cz-card"><h2>1. Cliente</h2>
      ${fixed ? `<p class="cz-client"><b>${esc(c?.name || "")}</b> · RUC ${esc(c?.id || "")}</p>` : `<div class="cz-grid2"><label>RUC o DNI<input id="cz-ruc" list="cz-clients" inputmode="numeric" maxlength="11" ${dis} value="${esc(c?.id || q.newClient?.id || "")}" oninput="czClientId(this.value)"></label><label>Nombre o razón social<input id="cz-name" list="cz-names" maxlength="160" ${dis} value="${esc(c?.name || q.newClient?.name || "")}" oninput="czClientName(this.value)"></label></div>
        <datalist id="cz-clients">${db.clients.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</datalist><datalist id="cz-names">${db.clients.map(x => `<option value="${esc(x.name)}"></option>`).join("")}</datalist>
        <p class="cz-help" id="cz-client-msg">${c ? "Cliente registrado." : q.newClient?.id ? "Cliente nuevo: se registrará al descargar el PDF." : "Escribe el RUC o el nombre; si ya está registrado, se completa solo."}</p>`}
      <div class="cz-grid2"><label>Atención (persona de contacto)<input ${dis} value="${esc(q.customer?.contact || "")}" oninput="czSet('customer','contact',this.value)" placeholder="Ej.: Ing. Juan Pérez"></label><label>Celular<input type="tel" ${dis} value="${esc(q.customer?.phone || "")}" oninput="czSet('customer','phone',this.value)"></label></div>
    </div>

    <div class="cz-card"><h2>2. Equipo</h2>
      <div class="cz-grid3"><label>Servicio o equipo (título)<input ${dis} value="${esc(t.equipment)}" oninput="czField('equipment',this.value)" placeholder="Ej.: Mantenimiento de radiador e intercooler"></label><label>Marca y modelo<input ${dis} list="cz-brands" value="${esc(brand)}" oninput="czBrand(this.value)" placeholder="Ej.: Volvo FH"></label><label>${fixed ? "Código de unidad" : "Placa o código"}<input ${dis} value="${esc(t.serial || "")}" oninput="czField('serial',this.value)" placeholder="${type === "supermix" ? "Ej.: SMIX-334" : type === "raciemsa" ? "Ej.: R-263" : "Opcional"}"></label></div>
      <datalist id="cz-brands">${["Freightliner Columbia", "Freightliner Cascadia", "Freightliner Argosy", "International 9200", "International Workstar", "Volvo FH", "Volvo FM", "Volvo FMX", "Volvo VNL", "Scania", "Mack Vision", "Mack Granite", "Kenworth T800", "Kenworth T660", "Mercedes Benz Actros", "Foton", "CAT 140K", "Komatsu"].map(x => `<option value="${x}"></option>`).join("")}</datalist>
    </div>

    <div class="cz-card"><h2>3. Precios ${detailed ? "· desglose de costos" : ""}</h2>
      <div class="cz-tablewrap"><table class="cz-lines"><thead><tr>${detailed ? "<th>Grupo</th><th>Descripción</th><th>Unidad</th>" : "<th>Descripción</th>"}<th>Cant.</th><th>P. unit. sin IGV</th><th class="num">Importe</th><th></th></tr></thead><tbody>${q.lines.map(row).join("")}</tbody></table></div>
      ${locked ? "" : `<div class="cz-row">${detailed ? `<select onchange="czAddCost(this.value);this.value=''"><option value="">＋ Agregar concepto…</option>${quoteCostGroups.map(g => { const list = quoteCostCatalog().map((x, i) => [x, i]).filter(([x]) => x.group === g); return list.length ? `<optgroup label="${g}">${list.map(([x, i]) => `<option value="${i}">${esc(x.desc)} · ${esc(x.unit)}${Number(x.price) ? " · " + fmt(x.price) : ""}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>` : ""}<button class="button outline sm" onclick="czAddLine()">＋ Agregar fila</button></div>`}
      <div class="cz-totals-row"><div class="cz-grid2 cz-small">${detailed ? `<label>Gastos generales y utilidad (%)<input type="number" min="0" max="100" step="0.01" ${dis} value="${q.overheadPercent ?? 16}" oninput="czNumber('overheadPercent',this.value)"></label>` : ""}<label>Descuento (S/ sin IGV)<input type="number" min="0" step="0.01" ${dis} value="${q.discount || 0}" oninput="czNumber('discount',this.value)"></label>${type === "general" ? `<label>Total en el PDF<select ${dis} onchange="czSet(null,'presentation',this.value);czTotals()"><option value="total" ${q.presentation !== "base" ? "selected" : ""}>Con IGV</option><option value="base" ${q.presentation === "base" ? "selected" : ""}>Sin IGV</option></select></label>` : ""}</div><div id="cz-totals" class="cz-totals">${czTotalsHtml(t)}</div></div>
    </div>

    <div class="cz-card"><h2>4. Descripción del servicio <small>(segunda página del PDF)</small></h2>
      ${locked ? "" : `<label>Elegir servicio para llenar la descripción<select onchange="czTemplate(this.value);this.value=''"><option value="">Elegir servicio…</option>${[...own, ...builtin].map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("")}</select></label>`}
      <label>Pasos del servicio (uno por línea)<textarea id="cz-body" rows="9" ${dis} oninput="czSet('annex','body',this.value)">${esc(annex.body || "")}</textarea></label>
      <label>Notas (una por línea; ej.: lo que se observó en el equipo)<textarea id="cz-notes" rows="3" ${dis} oninput="czSet('annex','notes',this.value)">${esc(annex.notes || "")}</textarea></label>
    </div>

    <div class="cz-card"><h2>5. Fotos <small>(opcional · copia una imagen y pégala aquí con Ctrl+V)</small></h2>
      ${photos.length ? `<div class="cz-photos">${photos.map((src, i) => `<figure><img src="${src}" alt="Foto ${i + 1}">${locked ? "" : `<button class="cz-x" title="Quitar foto" onclick="removeQuotePhoto(${i})">×</button>`}</figure>`).join("")}</div>` : '<p class="cz-help">Sin fotos. Salen en la segunda página, debajo de la descripción. No se guardan: si recargas la página, vuelve a pegarlas.</p>'}
      ${locked ? "" : '<label class="cz-file">Subir foto<input type="file" accept="image/*" onchange="attachImage(this,\'quotation\')"></label>'}
    </div>

    <div class="cz-card"><h2>6. Condiciones y cuentas</h2>
      <div class="cz-grid4">${[["deadline", "Entrega"], ["payment", "Forma de pago"], ["validity", "Validez"], ["warranty", "Garantía"]].map(([k, label]) => `<label>${label}<input ${dis} value="${esc(cond[k] || "")}" oninput="czSet('conditions','${k}',this.value)"></label>`).join("")}</div>
      <p class="cz-help">Cuentas que salen en el PDF:</p>
      <div class="cz-banks">${library.map((a, i) => `<label><input type="checkbox" ${dis} ${selected.has(bankKey(a)) ? "checked" : ""} onchange="toggleQuoteBank(${i},this.checked)"> <b>${esc(a.bank)}</b> · ${esc(a.holder)} · ${esc(a.account)}</label>`).join("") || '<span class="cz-help">No hay cuentas en el catálogo.</span>'}</div>
    </div>

    <div class="cz-bottom"><span id="cz-error" role="alert"></span><button class="button cz-pdf" onclick="czPdf()">↓ Descargar PDF</button></div>
  </section>`;
}
function czTotalsHtml(t) {
  const v = calc(t), base = t.quote.presentation === "base";
  return `<div><span>Subtotal</span><b>${fmt(v.sum)}</b></div>${v.overhead ? `<div><span>Gastos generales ${t.quote.overheadPercent} %</span><b>${fmt(v.overhead)}</b></div>` : ""}${v.discount ? `<div><span>Descuento</span><b>− ${fmt(v.discount)}</b></div>` : ""}
    ${base ? `<div class="cz-final"><span>Total sin IGV</span><b>${fmt(v.base)}</b></div>` : `<div><span>Base sin IGV</span><b>${fmt(v.base)}</b></div><div><span>IGV 18 %</span><b>${fmt(v.igv)}</b></div><div class="cz-final"><span>Total con IGV</span><b>${fmt(v.gross)}</b></div>`}`;
}

/* ---------- Edición ---------- */
const czCurrent = () => (cz.view === "edit" ? ticket(cz.id) : null);
const czEditable = t => t && t.status === "evaluacion";
function czSet(group, key, value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  if (group) (t.quote[group] ||= {})[key] = value; else t.quote[key] = value;
  save();
}
function czField(key, value) { const t = czCurrent(); if (!czEditable(t)) return; t[key] = value; save(); }
function czBrand(value) { const t = czCurrent(); if (!czEditable(t)) return; t.vehicle = { brand: value.trim(), model: "" }; save(); }
function czNumber(key, value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const n = Number(value); if (!Number.isFinite(n) || n < 0) return;
  t.quote[key] = n; save(); czTotals();
}
function czLine(i, key, value) {
  const t = czCurrent(); if (!czEditable(t) || !t.quote.lines[i]) return;
  const line = t.quote.lines[i];
  if (key === "qty" || key === "price") { const n = Number(value); if (!Number.isFinite(n) || n < 0) return; line[key] = n; }
  else line[key] = value;
  save();
  const cell = document.getElementById("cz-amount-" + i); if (cell) cell.textContent = fmt(round(line.qty * line.price));
  czTotals();
}
function czTotals() { const t = czCurrent(), box = document.getElementById("cz-totals"); if (t && box) box.innerHTML = czTotalsHtml(t); }
function czAddLine() {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.quote.lines.push(t.quote.format === "detailed" ? { desc: "", qty: 1, price: 0, costGroup: "Materiales", unit: "und" } : { desc: "", qty: 1, price: 0 });
  save(); czRender();
}
function czAddCost(index) {
  const t = czCurrent(), x = quoteCostCatalog()[Number(index)]; if (!czEditable(t) || index === "" || !x) return;
  t.quote.lines.push({ desc: x.desc, qty: 1, price: Number(x.price) || 0, costGroup: x.group, unit: x.unit || "und" });
  save(); czRender();
}
function czRemoveLine(i) {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.quote.lines.splice(i, 1);
  if (!t.quote.lines.length && t.quote.format !== "detailed") t.quote.lines.push({ desc: "", qty: 1, price: 0 });
  save(); czRender();
}
function czTemplate(id) {
  const t = czCurrent(); if (!czEditable(t) || !id) return;
  const { own, builtin } = quoteTemplateChoices();
  const tpl = [...own, ...builtin].find(x => x.id === id); if (!tpl) return;
  const annex = t.quote.annex ||= {};
  if (!t.equipment.trim()) t.equipment = tpl.label.replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (tpl.body) annex.body = annex.body?.trim() ? annex.body.trim() + "\n" + tpl.body : tpl.body;
  const existing = (annex.notes || "").split("\n").map(s => s.trim()).filter(Boolean);
  const notes = (tpl.notes || "").split("\n").map(s => s.trim()).filter(s => s && !s.includes("[") && !existing.includes(s));
  annex.notes = [...existing, ...notes].join("\n");
  if (tpl.warranty) t.quote.conditions.warranty = tpl.warranty;
  save(); czRender(); toast("Descripción lista. Puedes editarla.");
}
function czSetNumber(field) {
  const t = czCurrent(); if (!czEditable(t) || t.quote.number) return;
  const n = Number(field.value);
  if (!Number.isInteger(n) || n < 1 || n > 999999) return czError("Escribe un número entero entre 1 y 999999.");
  const auto = quoteSeriesMinimum(t, false);
  if (n === auto) delete t.quote.nextNumber; else t.quote.nextNumber = n;
  document.getElementById("cz-number-note").textContent = n < auto ? "Menor que el siguiente (" + auto + "): revisa que no esté repetido." : "";
  save();
}
/* Cliente general: el RUC o el nombre registrado se completan solos; uno nuevo se crea al descargar. */
function czClientId(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const id = value.replace(/\D/g, ""), found = db.clients.find(c => c.id === id);
  const msg = document.getElementById("cz-client-msg");
  if (found) {
    czUseClient(t, found.id); t.quote.newClient = null; save();
    document.getElementById("cz-name").value = found.name;
    czRender(); return;
  }
  t.clientId = ""; t.quote.newClient = { ...(t.quote.newClient || {}), id };
  if (msg) msg.textContent = /^(\d{8}|\d{11})$/.test(id) ? "Cliente nuevo: se registrará al descargar el PDF." : "RUC de 11 dígitos o DNI de 8.";
  save();
}
function czClientName(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const found = db.clients.find(c => c.name.toLowerCase() === value.trim().toLowerCase());
  if (found) { czUseClient(t, found.id); t.quote.newClient = null; save(); czRender(); return; }
  if (t.clientId) t.clientId = "";
  t.quote.newClient = { ...(t.quote.newClient || {}), name: value.trim() };
  save();
}
function czError(message) {
  const box = document.getElementById("cz-error"); if (box) box.textContent = message;
  toast(message); return false;
}

/* ---------- PDF ---------- */
async function czPdf() {
  const t = czCurrent(); if (!t) return;
  czError("");
  if (czEditable(t)) {
    if (!t.clientId) {
      const n = t.quote.newClient || {};
      if (!/^(\d{8}|\d{11})$/.test(n.id || "") || !(n.name || "").trim()) return czError("Completa el RUC (11 dígitos) o DNI (8) y el nombre del cliente.");
      const c = { id: n.id, type: n.id.length === 11 ? "ruc" : "dni", name: n.name.trim().toUpperCase(), contact: t.quote.customer?.contact || "", phone: t.quote.customer?.phone || "" };
      db.clients.push(c); czUseClient(t, c.id); t.quote.newClient = null;
    }
    t.quote.lines = t.quote.lines.filter(l => l.desc.trim() || Number(l.price));
    if (!t.quote.lines.length) { czRender(); return czError("Agrega al menos una fila con descripción y precio."); }
    if (t.quote.lines.some(l => !l.desc.trim() || !(Number(l.qty) > 0))) { czRender(); return czError("Cada fila necesita descripción y cantidad mayor que cero."); }
    if ((t.quote.discount || 0) > calc(t).sum + (calc(t).overhead || 0)) return czError("El descuento no puede superar el subtotal.");
    if (!t.equipment.trim()) t.equipment = t.quote.lines[0].desc;
    // Un solo título: el del campo «Servicio o equipo» encabeza la descripción y la carta.
    t.quote.annex ||= {};
    t.quote.annex.title = t.equipment.trim();
    save();
  }
  modal = t.id; tab = "evaluacion";
  await docPrint("quote");
  if (cz.view === "edit" && cz.id === t.id) czRender();
}

/* ---------- Pintado ---------- */
function czRender() {
  document.body.classList.add("cz-only");
  const page = document.getElementById("page"); if (!page) return;
  const title = document.getElementById("page-top"); if (title) title.textContent = "Cotizaciones";
  const path = document.querySelector(".topbar .path"); if (path) path.textContent = "LEXSAN";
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
  const actions = document.querySelector(".top-actions"); if (!actions || actions.querySelector(".cz-logout")) return;
  if (LexStore.mode === "firebase") actions.insertAdjacentHTML("beforeend", '<button class="button ghost sm cz-logout" onclick="logout()">Cerrar sesión</button>');
}
/* Todo el portal se reduce a esta pantalla. */
render = function () { czRender(); };
go = function () { cz.view = "home"; cz.id = null; modal = null; czRender(); };
renderTicketModal = function () { if (cz.view === "edit") czRender(); };
openTicket = function (id) { czOpen(id); };
closeModal = function () { document.getElementById("modal-root").innerHTML = ""; };
