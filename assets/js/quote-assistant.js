/* The catalogue and client history load from Firestore after sign-in.
   No customer, historical price or bank account is embedded in this file. */
const quoteCostGroups = ["Materiales", "Equipos utilizados", "Mano de obra", "Suministros"];
function quoteClientProfile(t) {
  return db.quoteLibrary?.profiles?.[t.clientId] || {};
}
/* Emisores: LEXSAN cotiza bajo más de una razón social. Cada emisor tiene su
   propia serie correlativa, compartida por todos sus clientes y sin reinicio
   anual. Los emisores adicionales y sus últimos números llegan del catálogo
   privado; aquí solo queda el emisor público por defecto. */
const defaultQuoteIssuers = [{ id: "sac", name: "LEXSAN RADIADORES S.A.C.", ruc: "20614867443" }];
function quoteIssuers() {
  const list = (db.quoteLibrary?.issuers || []).filter(x => /^[a-z0-9]{2,20}$/.test(x?.id || "") && x.name);
  return list.length ? list : defaultQuoteIssuers;
}
function quoteIssuer(t) {
  const list = quoteIssuers();
  const id = t.quote.issuerId || quoteClientProfile(t).issuer;
  return list.find(x => x.id === id) || list[0];
}
/* Raciemsa se cotiza con el RUC 20 de LEXSAN desde el 02/01/2027 (pedido de Mateo), aunque su perfil
   del catálogo todavía diga persona natural. Lo ya numerado conserva el emisor con que salió. */
const quoteIsRaciemsa = profile => profile?.segment === "raciemsa" || /raciemsa/i.test(String(profile?.button || ""));
const quoteProfileIssuer = profile => (quoteIsRaciemsa(profile) ? "sac" : profile?.issuer);
/* Cuentas a nombre de la empresa; si el catálogo no tiene ninguna, las de siempre. */
function companyBankAccounts() {
  const own = libraryBankAccounts().filter(a => a.issuer === "sac" || (!a.issuer && /LEXSAN/i.test(String(a.holder || ""))));
  return own.length ? own.map(bankSnapshot) : defaultBankAccounts("sac");
}
/* Borradores y copias de Raciemsa que venían con la persona natural: pasan al RUC 20, a su serie y a sus cuentas. */
function quoteRaciemsaIssuer(t) {
  if (!t || t.report || t.quote.number || t.status !== "evaluacion" || t.quote.issuerId === "sac" || !quoteIsRaciemsa(quoteClientProfile(t))) return;
  t.quote.issuerId = "sac";
  delete t.quote.nextNumber; delete t.quote.manualNumber;
  t.quote.bankAccounts = companyBankAccounts();
}
/* Datos del emisor que se imprimen: se congelan al asignar el número. */
function quoteIssuerPrint(t) {
  if (t.quote.number && t.quote.issuerName) return { name: t.quote.issuerName, ruc: t.quote.issuerRuc || "" };
  const issuer = quoteIssuer(t);
  return { name: issuer.name, ruc: issuer.ruc || "" };
}
/* Número de la serie dentro de un código: «3023», «3023-26», «N° 3023 - 2026». Un código con otras letras no cuenta. */
function quoteSeriesNumber(code) {
  const match = /^\s*(?:n\s*[°º.]*\s*)?0*([1-9]\d{0,5})(?:\s*[-\/]\s*(\d{2}|20\d{2}))?\s*$/i.exec(String(code || ""));
  return match ? { n: Number(match[1]), yy: match[2] ? match[2].slice(-2) : "" } : null;
}
function quoteSeriesMinimum(t, includeOverride = true) {
  const issuer = quoteIssuer(t);
  const used = db.tickets.filter(x => x !== t && x.quote?.number && quoteIssuer(x).id === issuer.id).map(x => quoteSeriesNumber(x.quote.number)?.n || 0);
  return Math.max(1, Number(issuer.lastNumber || 0) + 1, ...used.map(n => n + 1), includeOverride ? Number(t.quote.nextNumber || 1) : 1);
}
ensureQuoteNumber = async function(t) {
  if (t.quote.number) return t.quote.number;
  // General y venta se pueden emitir sin empresa, documento ni nombre.
  const withoutClient = !t.clientId && ["general", "venta"].includes(t.quote.czType);
  if (!db.clients.some(c => c.id === t.clientId) && !withoutClient) throw Error("Selecciona el cliente.");
  if (!quoteReservations.has(t)) {
    const clientId = t.clientId, issuer = quoteIssuer(t), year = Number(iso().slice(0, 4));
    // Número escrito a mano: si es mayor que el automático, la serie continúa desde él;
    // si es menor (cotización atrasada o corrección), se usa tal cual sin mover la serie.
    const automatic = quoteSeriesMinimum(t, false), manual = Number(t.quote.nextNumber || 0);
    const minimum = Math.max(automatic, manual), belowSeries = manual > 0 && manual < automatic, code = t.quote.manualNumber;
    quoteReservations.set(t, (async () => {
      const number = code ? 0 : belowSeries ? manual : LexStore.mode === "firebase"
        ? await LexStore.adapter.reserveIssuerQuoteNumber(issuer.id, minimum) : minimum;
      if (clientId !== t.clientId || quoteIssuer(t).id !== issuer.id) throw Error("Cambió el cliente o el emisor; vuelve a descargar.");
      // Un código escrito a mano (Supermix) se usa tal cual y no mueve la serie.
      t.quote.number = code || String(number) + "-" + String(year).slice(-2);
      t.quote.numberClientId = clientId;
      t.quote.issuerId = issuer.id;
      t.quote.issuerName = issuer.name;
      t.quote.issuerRuc = issuer.ruc || "";
      return t.quote.number;
    })().finally(() => quoteReservations.delete(t)));
  }
  return quoteReservations.get(t);
};
/* Lo que el perfil del cliente fija por defecto. El usuario puede cambiarlo después. */
function applyClientProfile(t, profile) {
  t.quote.format = profile.format || "standard";
  t.quote.presentation = profile.presentation || "total";
  const issuerId = quoteProfileIssuer(profile);
  if (issuerId) t.quote.issuerId = issuerId; else delete t.quote.issuerId;
  if (profile.letter) t.quote.letter = true; else delete t.quote.letter;
  if (Number.isFinite(profile.overheadPercent)) t.quote.overheadPercent = profile.overheadPercent;
  else if (t.quote.format !== "detailed") delete t.quote.overheadPercent;
  // El cliente aún no está asignado al expediente: el emisor sale del perfil recibido.
  const issuers = quoteIssuers(), issuer = issuers.find(x => x.id === issuerId) || issuers[0];
  const accounts = quoteIsRaciemsa(profile) ? companyBankAccounts() : defaultBankAccounts(issuer.id);
  if (t.quote.bankAccounts === undefined && !t.quote.seller?.bank) t.quote.bankAccounts = accounts;
}
/* Cuentas bancarias: el catálogo guarda todas las opciones; cada cotización
   imprime solo las marcadas. Vienen marcadas las que tienen `preselect`; si
   ninguna lo tiene, las del emisor; si tampoco, todas. */
const bankLimit = 8;
function libraryBankAccounts() {
  return (db.quoteLibrary?.bankAccounts || []).filter(a => a?.account && a?.bank);
}
function bankKey(a) {
  return String(a.bank || "").trim().toUpperCase() + "|" + String(a.account || "").replace(/\D/g, "");
}
function bankSnapshot(a) {
  return { holder: a.holder || "", bank: a.bank || "", currency: a.currency || "Soles", account: a.account || "", cci: a.cci || "" };
}
function defaultBankAccounts(issuerId) {
  const all = libraryBankAccounts();
  const preset = all.filter(a => a.preselect);
  const own = all.filter(a => a.issuer === issuerId);
  return (preset.length ? preset : own.length ? own : all).map(bankSnapshot);
}
function toggleQuoteBank(index, on) {
  const t = ticket(modal); if (t?.status !== "evaluacion") return;
  const library = libraryBankAccounts(), chosen = library[index]; if (!chosen) return;
  const current = t.quote.bankAccounts || [], keys = new Set(current.map(bankKey));
  if (on) keys.add(bankKey(chosen)); else keys.delete(bankKey(chosen));
  if (keys.size > bankLimit) return toast("Máximo " + bankLimit + " cuentas por cotización.");
  const manual = current.filter(a => !library.some(b => bankKey(b) === bankKey(a)) && keys.has(bankKey(a)));
  t.quote.bankAccounts = [...library.filter(b => keys.has(bankKey(b))).map(b =>
    bankSnapshot(current.find(a => bankKey(a) === bankKey(b)) || b)), ...manual];
  save(); renderTicketModal();
}
function prepareQuoteDefaults(t) {
  if (t.status !== "evaluacion") return;
  if (t.quote.bankAccounts === undefined && !t.quote.seller?.bank)
    t.quote.bankAccounts = defaultBankAccounts(quoteIssuer(t).id);
  const profile = quoteClientProfile(t);
  if (!t.quote.format && profile.format) t.quote.format = profile.format;
  if (!t.quote.presentation && profile.presentation) t.quote.presentation = profile.presentation;
  if (t.quote.format === "detailed" && t.quote.overheadPercent === undefined && Number.isFinite(profile.overheadPercent))
    t.quote.overheadPercent = profile.overheadPercent;
}
function quoteTemplateChoices() {
  const own = (db.quoteLibrary?.templates || []).filter(x => x.id !== "supermix");
  return { own, builtin: LexQuoteTemplates.templates };
}
function quoteProfileSummary(t) {
  const profile = quoteClientProfile(t), issuers = quoteIssuers(), parts = [];
  if (!t.clientId) return "";
  if (issuers.length > 1) parts.push("Emisor: " + quoteIssuer(t).name);
  parts.push(t.quote.format === "detailed" ? "Presupuesto detallado por costos" : "Cotización sencilla");
  parts.push(t.quote.presentation === "base" ? "Total sin IGV" : "Total con IGV");
  if (t.quote.conditions?.payment) parts.push("Pago: " + t.quote.conditions.payment);
  return `<p class="quote-profile" role="status"><b>${Object.keys(profile).length ? "Formato de este cliente" : "Formato general"}:</b> ${parts.map(esc).join(" · ")}</p>`;
}
const originalQuotePaperHeader = quotePaperHeader;
quotePaperHeader = function(t, editable) {
  prepareQuoteDefaults(t);
  const { own, builtin } = quoteTemplateChoices();
  const option = x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`;
  const issuers = quoteIssuers(), issuer = quoteIssuer(t), printed = quoteIssuerPrint(t);
  const header = originalQuotePaperHeader(t, editable).replace("<b>LEXSAN RADIADORES S.A.C.</b>", `<b>${esc(printed.name)}</b>`)
    .replace(/<strong>[^<]*<\/strong><\/header>/, quoteNumberField(t, editable) + "</header>");
  return header + (editable ? `<div class="quote-assistant">
    ${quoteProfileSummary(t)}
    <label>Descripción del servicio (segunda página)<select id="service-template" onchange="applyServiceTemplate()"><option value="">Elegir el servicio para llenar la descripción…</option>${own.length ? `<optgroup label="Catálogo de la empresa">${own.map(option).join("")}</optgroup><optgroup label="Plantillas LEXSAN">${builtin.map(option).join("")}</optgroup>` : builtin.map(option).join("")}</select></label>
    <p class="small">Al elegir el servicio se llena la descripción de la segunda página (pasos, prueba de presión y notas). Luego puedes editarla. Si eliges otro, se agrega debajo.</p>
    <details class="quote-extra"><summary>Ítems y notas frecuentes</summary>
    <p class="small">Un toque añade el ítem a la tabla.</p>
    <div class="quote-chips">${LexQuoteTemplates.items.map((x, i) => `<button class="button ghost sm" onclick="addFrequentItem(${i})">＋ ${esc(x)}</button>`).join("")}</div>
    <p class="small">Un toque añade la nota al anexo. Elige solo lo que se observó en este equipo.</p>
    <div class="quote-chips">${LexQuoteTemplates.notes.map((x, i) => `<button class="button ghost sm" onclick="addFrequentNote(${i})">＋ ${esc(x)}</button>`).join("")}</div>
    </details>
    <details class="quote-extra"><summary>Formato y numeración</summary>
    ${issuers.length > 1 ? `<label>Emisor<select id="quote-issuer" ${t.quote.number ? "disabled" : ""} onchange="changeQuoteIssuer(this.value)">${issuers.map(x => `<option value="${esc(x.id)}" ${x.id === issuer.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
    <div class="fields2"><label>Formato<select onchange="changeQuoteOption('format',this.value)"><option value="standard" ${t.quote.format !== "detailed" ? "selected" : ""}>Cotización sencilla</option><option value="detailed" ${t.quote.format === "detailed" ? "selected" : ""}>Presupuesto detallado por costos</option></select></label>
    <label>Presentación del PDF<select onchange="changeQuoteOption('presentation',this.value)"><option value="total" ${t.quote.presentation !== "base" ? "selected" : ""}>Base + IGV + total</option><option value="base" ${t.quote.presentation === "base" ? "selected" : ""}>Base sin IGV · indicar que se agrega</option></select></label></div>
    <p class="small">${t.quote.number ? `Número asignado: <b>${esc(t.quote.number)}</b>. Se conserva al volver a descargar.` : `El número se escribe arriba, en «Cotización N.º». Viene propuesto el siguiente de la serie (${quoteSeriesMinimum(t, false)}); la serie es una sola por emisor${issuers.length > 1 ? " (" + esc(issuer.name) + ")" : ""}, la comparten todos sus clientes y no se reinicia cada año. Se reserva al descargar el PDF.`}</p>
    </details></div>` : "");
};
function changeQuoteIssuer(id) {
  const t = ticket(modal); if (!t || t.status !== "evaluacion" || t.quote.number) return;
  if (!quoteIssuers().some(x => x.id === id)) return;
  t.quote.issuerId = id; delete t.quote.nextNumber;
  if (!libraryBankAccounts().some(a => a.preselect)) {
    const accounts = defaultBankAccounts(id);
    if (accounts.length) t.quote.bankAccounts = accounts;
  }
  save(); renderTicketModal();
}
function addFrequentItem(index) {
  const t = ticket(modal), desc = LexQuoteTemplates.items[index];
  if (!t || t.status !== "evaluacion" || !desc) return;
  draftInput();
  const empty = t.quote.lines.find(l => !l.desc.trim() && !Number(l.price));
  if (empty) empty.desc = desc; else t.quote.lines.push({desc, qty: 1, price: 0});
  save(); renderTicketModal(); toast("Ítem añadido. Completa cantidad y precio.");
}
function addFrequentNote(index) {
  const t = ticket(modal), note = LexQuoteTemplates.notes[index];
  if (!t || t.status !== "evaluacion" || !note) return;
  draftInput();
  t.quote.annex ||= {};
  const current = (t.quote.annex.notes || "").split("\n").map(s => s.trim()).filter(Boolean);
  if (current.includes(note)) return toast("Esa nota ya está en el anexo.");
  t.quote.annex.notes = [...current, note].join("\n");
  save(); renderTicketModal(); toast("Nota añadida al anexo.");
}
function quoteNumberField(t, editable) {
  if (t.quote.number) return `<strong>N.º ${esc(t.quote.number)}</strong>`;
  if (!editable) return `<strong>${esc(cid(t.id))}</strong>`;
  const automatic = quoteSeriesMinimum(t, false), value = Number(t.quote.nextNumber || 0) || automatic;
  return `<div class="quote-number-field"><label for="quote-next-number">Cotización N.º</label><span><input id="quote-next-number" type="number" inputmode="numeric" min="1" max="999999" step="1" value="${value}" onchange="setNextQuoteNumber(this)"><b>-${esc(iso().slice(2, 4))}</b></span><small id="quote-number-note" role="status">${value < automatic ? "Menor que el siguiente de la serie (" + automatic + "): revisa que no esté repetido." : ""}</small></div>`;
}
function setNextQuoteNumber(field) {
  if (!field.checkValidity() || !Number.isInteger(Number(field.value))) return showQuoteError("Escribe un número de cotización entero entre 1 y 999999.");
  const t = ticket(modal); if (!t || t.quote.number) return;
  const automatic = quoteSeriesMinimum(t, false), value = Number(field.value);
  if (value === automatic) delete t.quote.nextNumber; else t.quote.nextNumber = value;
  const note = document.getElementById("quote-number-note");
  if (note) note.textContent = value < automatic ? "Menor que el siguiente de la serie (" + automatic + "): revisa que no esté repetido." : "";
  save();
}
function changeQuoteOption(key, value) {
  const t = ticket(modal); if (!t || t.status !== "evaluacion") return;
  if (!["format", "presentation"].includes(key)) return;
  t.quote[key] = value; save(); renderTicketModal();
}
function applyServiceTemplate() {
  const t = ticket(modal);
  const { own, builtin } = quoteTemplateChoices();
  const template = [...own, ...builtin].find(x => x.id === document.getElementById("service-template")?.value);
  if (!t || t.status !== "evaluacion" || !template) return toast("Selecciona un servicio.");
  if ((t.quote.templateIds || []).includes(template.id)) return toast("Esta plantilla ya se añadió; puedes editar el alcance.");
  draftInput();
  const title = template.label;
  const body = template.body || "";
  t.quote.annex ||= {};
  t.quote.annex.title ||= title;
  if (body) t.quote.annex.body = [t.quote.annex.body, (t.quote.annex.body ? title + "\n" : "") + body].filter(Boolean).join("\n\n");
  // Diagnostic observations from old equipment are never copied.
  const existing = (t.quote.annex.notes || "").split("\n").map(s => s.trim()).filter(Boolean);
  const notes = (template.notes || "").split("\n").map(s => s.trim()).filter(s => s && !s.includes("[") && !existing.includes(s));
  if (notes.length) t.quote.annex.notes = [...existing, ...notes].join("\n");
  t.quote.templateIds = [...(t.quote.templateIds || []), template.id];
  if (!t.equipment.trim()) t.equipment = title;
  if (template.warranty && t.quote.conditions) t.quote.conditions.warranty = template.warranty;
  if (template.sale && !(t.quote.terms || "").includes("NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES."))
    t.quote.terms = [t.quote.terms, "NO SE ACEPTAN CAMBIOS NI DEVOLUCIONES."].filter(Boolean).join("\n");
  save(); renderTicketModal(); toast("Descripción del servicio lista en la segunda página.");
}
const selectQuoteCompanyOriginal = selectQuoteCompany;
selectQuoteCompany = function(id) {
  const t = ticket(modal);
  if (t?.quote.number && t.clientId !== id) {
    toast("Esta cotización ya tiene número. Crea otra para cambiar de cliente."); renderTicketModal(); return;
  }
  if (t && t.clientId !== id) {
    delete t.quote.nextNumber;
    applyClientProfile(t, db.quoteLibrary?.profiles?.[id] || {});
  }
  const changed = t && t.clientId !== id;
  selectQuoteCompanyOriginal(id);
  if (changed && t.clientId === id) applyClientContact(t, db.quoteLibrary?.profiles?.[id] || {});
};
/* Datos de trato del cliente (contacto habitual, prefijo del código de unidad). */
function applyClientContact(t, profile) {
  let touched = false;
  if (profile.contact && !t.quote.customer?.contact) { (t.quote.customer ||= {}).contact = profile.contact; touched = true; }
  if (profile.unitPrefix && !t.serial) { t.serial = profile.unitPrefix; touched = true; }
  if (touched) { save(); renderTicketModal(); }
}
/* Botones de Inicio para clientes con formato propio: salen del catálogo privado. */
function quoteShortcuts() {
  return Object.entries(db.quoteLibrary?.profiles || {})
    .filter(([id, p]) => p.button && db.clients.some(c => c.id === id))
    .map(([id, p]) => ({ id, label: String(p.button) }));
}
function newClientQuote(id) {
  if (!db.clients.some(c => c.id === id)) return toast("Ese cliente no está registrado en el portal.");
  newQuote();
  selectQuoteCompany(id);
}
const renderQuoteEditorOriginal = renderQuoteEditor;
renderQuoteEditor = function(t) {
  let output = renderQuoteEditorOriginal(t);
  if (t.quote.format === "detailed") {
    t.quote.lines.forEach((l, i) => {
      const disabled = t.status === "evaluacion" ? "" : "disabled";
      output = output.replace(`<div class="quote-suggestions" id="quote-suggestions-${i}">`, `<div class="fields2"><label>Grupo<select ${disabled} onchange="setCostField(${i},'costGroup',this.value)">${quoteCostGroups.map(g=>`<option ${(l.costGroup || "Materiales") === g ? "selected" : ""}>${g}</option>`).join("")}</select></label><label>Unidad<input maxlength="20" value="${esc(l.unit || "und")}" ${disabled} oninput="setCostField(${i},'unit',this.value)" placeholder="und, hora, galón…"></label></div><div class="quote-suggestions" id="quote-suggestions-${i}">`);
    });
    if (t.status === "evaluacion") output = output.replace('<button class="button outline" onclick="addLine()"', `<label class="quote-cost-picker">Añadir concepto de costo<select onchange="addCostConcept(this.value);this.value=''"><option value="">Seleccionar material, equipo o mano de obra…</option>${quoteCostGroups.map(g => { const rows = quoteCostCatalog().map((c, i) => [c, i]).filter(([c]) => c.group === g); return rows.length ? `<optgroup label="${esc(g)}">${rows.map(([c, i]) => `<option value="${i}">${esc(c.desc)} · ${esc(c.unit)}${Number(c.price) ? " · " + fmt(c.price) : ""}</option>`).join("")}</optgroup>` : ""; }).join("")}</select></label><button class="button outline" onclick="addLine()"`);
    output = output.replace('</div><aside id="quote-summary"', `<label>Gastos generales y utilidad (%)<input type="number" min="0" max="100" step=".01" value="${t.quote.overheadPercent || 0}" ${t.status === "evaluacion" ? "" : "disabled"} oninput="setQuoteOverhead(this)"></label></div><aside id="quote-summary"`);
  }
  return output.replace('<p class="quote-footnote">', quoteBankEditor(t, t.status === "evaluacion") + '<p class="quote-footnote">');
};
/* Conceptos del presupuesto por costos. Las tarifas vienen del catálogo privado;
   sin él, se ofrecen los nombres habituales con precio en cero. */
function quoteCostCatalog() {
  const own = (db.quoteLibrary?.costCatalog || []).filter(c => c?.desc && quoteCostGroups.includes(c.group));
  return own.length ? own : LexQuoteTemplates.costs;
}
function addCostConcept(value) {
  const t = ticket(modal), concept = quoteCostCatalog()[Number(value)];
  if (!t || t.status !== "evaluacion" || value === "" || !concept) return;
  draftInput();
  const line = {desc: concept.desc, qty: 1, price: Number(concept.price) || 0, costGroup: concept.group, unit: concept.unit || "und"};
  const empty = t.quote.lines.findIndex(l => !l.desc.trim() && !Number(l.price));
  if (empty >= 0) t.quote.lines[empty] = line; else t.quote.lines.push(line);
  save(); renderTicketModal();
}
function setCostField(index, key, value) {
  const t = ticket(modal); if (t?.status !== "evaluacion" || !["costGroup", "unit"].includes(key)) return;
  t.quote.lines[index][key] = value; save();
}
function setQuoteOverhead(field) {
  if (!field.checkValidity()) return showQuoteError("Revisa el porcentaje de gastos generales y utilidad.");
  const t = ticket(modal); if (t?.status !== "evaluacion") return;
  t.quote.overheadPercent = Number(field.value); save(); refreshQuoteSummary();
}
quotationSummary = function(t) {
  const v = calc(t);
  return `<div class="totalrow"><span>Subtotal sin IGV</span><b>${fmt(v.sum)}</b></div>
    ${v.overhead ? `<div class="totalrow"><span>Gastos generales y utilidad (${t.quote.overheadPercent} %)</span><b>${fmt(v.overhead)}</b></div>` : ""}
    ${v.discount ? `<div class="totalrow"><span>Descuento sin IGV</span><b>− ${fmt(v.discount)}</b></div>` : ""}
    ${v.adjust ? `<div class="totalrow"><span>Ajuste histórico sin IGV</span><b>${fmt(v.adjust)}</b></div>` : ""}
    <div class="totalrow"><span>Base imponible sin IGV</span><b>${fmt(v.base)}</b></div>
    <div class="totalrow"><span>IGV · 18 %</span><b>${fmt(v.igv)}</b></div>
    <div class="totalrow quote-final"><span>Total con IGV</span><b>${fmt(v.gross)}</b></div>
    ${t.quote.presentation === "base" ? '<p class="small">El PDF mostrará la base sin IGV. El impuesto y el total se conservan aquí para el control de cobro.</p>' : ""}`;
};
const bankKeys = [["holder","Titular"],["bank","Banco"],["currency","Moneda"],["account","Número de cuenta"],["cci","CCI"]];
function quoteBankEditor(t, editable) {
  const accounts = t.quote.bankAccounts || [], disabled = editable ? "" : "disabled";
  const library = libraryBankAccounts(), selected = new Set(accounts.map(bankKey));
  return `<details class="quote-extra quote-bank" open><summary>Cuentas bancarias · al final del PDF (${accounts.length} marcada${accounts.length === 1 ? "" : "s"})</summary>
    ${library.length ? `<p class="small">Marca las cuentas que saldrán en esta cotización.</p><div class="quote-bank-options">${library.map((a, i) => `<label class="quote-bank-option"><input type="checkbox" ${selected.has(bankKey(a)) ? "checked" : ""} ${disabled} onchange="toggleQuoteBank(${i},this.checked)"><span><b>${esc(a.bank)}</b> · ${esc(a.holder)}<br><small>${esc(a.account)}${a.cci ? " · CCI " + esc(a.cci) : ""}</small></span></label>`).join("")}</div>` : ""}
    ${!accounts.length ? '<p class="small">Ninguna cuenta marcada: el PDF no indicará dónde abonar.</p>' : ""}
    <details class="quote-extra"><summary>Editar datos o añadir una cuenta manual</summary>
    ${accounts.map((a,i)=>`<div class="quote-bank-row"><div class="fields2">${bankKeys.map(([key,label])=>`<label>${label}<input maxlength="${key === "holder" ? 120 : 60}" value="${esc(a[key] || "")}" ${disabled} oninput="setQuoteBank(${i},'${key}',this.value)"></label>`).join("")}</div>${editable ? `<button class="button ghost sm" onclick="removeQuoteBank(${i})">Quitar cuenta</button>` : ""}</div>`).join("")}
    ${editable ? '<button class="button outline sm" onclick="addQuoteBank()">Añadir cuenta</button> <button class="button ghost sm" onclick="saveDefaultBanks()">Guardar como selección por defecto</button>' : ""}
    </details>
    <p id="bank-message" class="small" role="status"></p></details>`;
}
function addQuoteBank() {
  const t = ticket(modal); if (t?.status !== "evaluacion") return;
  t.quote.bankAccounts ||= []; if (t.quote.bankAccounts.length >= bankLimit) return toast("Máximo " + bankLimit + " cuentas por cotización.");
  t.quote.bankAccounts.push({holder:"",bank:"",currency:"Soles",account:"",cci:""});save();renderTicketModal();
}
function setQuoteBank(index,key,value) {
  const t=ticket(modal);if(t?.status!=="evaluacion"||!bankKeys.some(([k])=>k===key))return;
  t.quote.bankAccounts[index][key]=value;save();
}
function removeQuoteBank(index) {const t=ticket(modal);if(t?.status!=="evaluacion")return;t.quote.bankAccounts.splice(index,1);save();renderTicketModal();}
async function saveDefaultBanks() {
  const t=ticket(modal);if(t?.status!=="evaluacion")return;
  const accounts=t.quote.bankAccounts || [];
  if(accounts.some(a=>!a.holder.trim()||!a.bank.trim()||!a.account.trim()||!a.currency.trim()))return toast("Completa titular, banco, moneda y número de cuenta.");
  // Nunca se borran opciones: las nuevas se añaden y la selección actual queda como predeterminada.
  const library=libraryBankAccounts(),chosen=new Set(accounts.map(bankKey));
  const merged=[...library.map(a=>({...bankSnapshot(a),...(a.issuer?{issuer:a.issuer}:{}),preselect:chosen.has(bankKey(a))})),
    ...accounts.filter(a=>!library.some(b=>bankKey(b)===bankKey(a))).map(a=>({...bankSnapshot(a),preselect:true}))];
  if(merged.length>bankLimit)return toast("El catálogo admite hasta "+bankLimit+" cuentas.");
  try {
    if(LexStore.mode==="firebase") await LexStore.adapter.saveBankAccounts(merged);
    db.quoteLibrary ||= {};db.quoteLibrary.bankAccounts=merged;
    save();document.getElementById("bank-message").textContent="Selección guardada para las próximas cotizaciones. Las anteriores conservan sus datos.";
  } catch(e){toast("No se guardaron las cuentas: "+e.message);}
}
const quoteFieldErrorOriginal=quoteFieldError;
quoteFieldError=function() {
  const previous=quoteFieldErrorOriginal();if(previous)return previous;
  const t=ticket(modal);if(!t)return "";
  if((t.quote.bankAccounts||[]).some(a=>!a.holder?.trim()||!a.bank?.trim()||!a.currency?.trim()||!a.account?.trim()))
    return "Completa los datos de la cuenta bancaria o quita la fila vacía.";
  if(!t.quote.number && (!Number.isInteger(quoteSeriesMinimum(t)) || quoteSeriesMinimum(t)>999999))
    return "Revisa el siguiente número de cotización.";
  return "";
};

/* Fotos de la cotización: varias, también pegadas con Ctrl+V. No se guardan en la base:
   viven mientras la cotización está abierta en esta pestaña. */
const quotePhotoLimit = 8;
function addQuotePhoto(t, src) {
  const list = quotePhotos.get(t) || [];
  if (list.length >= quotePhotoLimit) { toast("Máximo " + quotePhotoLimit + " fotos por cotización."); return false; }
  quotePhotos.set(t, [...list, src]);
  return true;
}
function removeQuotePhoto(index) {
  const t = ticket(modal); if (!t) return;
  const list = [...(quotePhotos.get(t) || [])]; list.splice(index, 1);
  quotePhotos.set(t, list); renderTicketModal();
}
document.addEventListener("paste", async event => {
  const t = ticket(modal);
  if (!t || t.report || t.status !== "evaluacion" || !document.querySelector(".quote-workspace")) return;
  const files = [...(event.clipboardData?.items || [])].filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).filter(Boolean);
  if (!files.length) return;
  event.preventDefault();
  let added = 0;
  for (const file of files) {
    try { if (addQuotePhoto(t, await compressImage(file))) added++; } catch { toast("No se pudo leer la imagen pegada."); }
  }
  if (added && ticket(modal) === t) { renderTicketModal(); toast(added === 1 ? "Foto pegada." : added + " fotos pegadas."); }
});
