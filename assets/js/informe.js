/* Informe técnico final (solo Supermix). Se llena sobre la hoja, igual que una cotización:
   carátula, informe y fotos en espacios fijos. Se guarda como un registro de tipo «informe»
   con sus datos en `t.report`; no usa la numeración ni los precios de las cotizaciones.
   Las plantillas son solo redacción técnica: nunca clientes, códigos ni precios. */
const infPhotosPerSheet = 6;
const infFirstNumber = 1000; // El último informe hecho fuera del portal fue el 999-26.
const infObjective = "Realizar las pruebas correspondientes y determinar la puesta en operación de los equipos de transferencia térmica.";
const infClean = ["Limpieza química interior y exterior con desincrustantes biodegradables.", "Catalizador y abrillantador de protección de material blanco."];
const infCare = "Realizar mantenimiento cada 3000 horas, con limpieza química exterior.";
const infCoolant = "Utilizar el refrigerante recomendado por el fabricante del motor.";
const infTemplates = [
  { id: "radiador", label: "Radiador: mantenimiento y reparación", title: "Mantenimiento y reparación de radiador de H2O", reference: "Radiador de H2O",
    rows: [["Radiador de H2O", "Inicial: 10 PSI\nFinal: 15 PSI"]],
    steps: ["Prueba hidrostática inicial del radiador de H2O a 10 PSI.", infClean[0], "Sondeo de radiador.", infClean[1], "Aplicación de soldadura de aluminio.", "Prueba hidrostática final a 15 PSI."],
    notes: ["Polución y grasa impregnada en el panal.", "Aletas de transferencia térmica deformadas.", "El radiador se reparó con soldadura de aluminio."],
    recs: [infCare, infCoolant, "Realizar prueba hidrostática de 0 a 15 PSI."],
    conclusion: ["El radiador de H2O queda OPERATIVO."] },
  { id: "tanque", label: "Radiador: cambio de tanque", title: "Reparación de radiador de H2O con cambio de tanque superior", reference: "Radiador de H2O",
    rows: [["Radiador de H2O", "Inicial: 10 PSI\nFinal: 15 PSI"]],
    steps: ["Prueba hidrostática inicial del radiador de H2O a 10 PSI.", ...infClean, "Fabricación e instalación de tanque superior en aluminio de 2 mm.", "Aplicación de soldadura de aluminio.", "Prueba hidrostática final a 15 PSI."],
    notes: ["Se cambió el tanque superior del radiador, en aluminio de 2 mm de espesor.", "Polución y grasa impregnada en el panal.", "Aletas de transferencia térmica deformadas."],
    recs: [infCare, infCoolant, "Realizar prueba hidrostática de 0 a 15 PSI."],
    conclusion: ["Se cambió 01 tanque superior en aluminio. El radiador de H2O queda OPERATIVO."] },
  { id: "fabricacion", label: "Radiador: fabricación", title: "Fabricación de radiador de H2O", reference: "Radiador de H2O",
    rows: [["Radiador de H2O", "Inicial: 10 PSI\nFinal: 0 a 15 PSI"]],
    steps: ["Prueba hidrostática del radiador de H2O a 10 PSI, antes de instalar tanques y aleros.", ...infClean, "Aplicación de soldadura de aluminio.", "Fabricación de tanques superior e inferior en aluminio de 3 mm, según muestra y modelo.", "Instalación de tanques al panal nuevo.", "Prueba hidrostática final a 15 PSI."],
    notes: ["Se cambió el panal y se fabricaron los tanques, todo en aluminio."],
    recs: [infCare, infCoolant, "Realizar prueba hidrostática de 0 a 15 PSI."],
    conclusion: ["El radiador de H2O queda OPERATIVO."] },
  { id: "intercooler", label: "Intercooler: mantenimiento y reparación", title: "Mantenimiento y reparación de intercooler", reference: "Intercooler",
    rows: [["Intercooler", "Final: 25 PSI"]],
    steps: ["Prueba hidrostática inicial del intercooler.", ...infClean, "Aplicación de soldadura de aluminio.", "Prueba hidrostática final a 25 PSI."],
    notes: ["Polución y grasa impregnada en el panal.", "Aletas de transferencia térmica deformadas.", "El intercooler se reparó con soldadura de aluminio."],
    recs: [infCare, "Realizar prueba hidrostática de 0 a 25 PSI."],
    conclusion: ["El intercooler queda OPERATIVO."] },
  { id: "rad-int", label: "Radiador e intercooler", title: "Mantenimiento y reparación de radiador de H2O e intercooler", reference: "Radiador de H2O e intercooler",
    rows: [["Radiador de H2O", "Inicial: 10 PSI\nFinal: 15 PSI"], ["Intercooler", "Final: 25 PSI"]],
    steps: ["Prueba hidrostática inicial del radiador de H2O a 10 PSI.", "Prueba hidrostática inicial del intercooler.", infClean[0], "Sondeo de radiador.", infClean[1], "Aplicación de soldadura de aluminio.", "Prueba hidrostática final del radiador a 15 PSI.", "Prueba hidrostática final del intercooler a 25 PSI.", "Montaje del radiador e intercooler."],
    notes: ["El intercooler no presenta fugas.", "Polución y grasa impregnada en el panal de ambos equipos.", "Aletas de transferencia térmica deformadas."],
    recs: [infCare, infCoolant, "Realizar prueba hidrostática del radiador de 0 a 15 PSI.", "Realizar prueba hidrostática del intercooler de 0 a 25 PSI."],
    conclusion: ["El radiador de H2O queda OPERATIVO.", "El intercooler queda OPERATIVO."] },
  { id: "enfriador", label: "Enfriador de aceite", title: "Mantenimiento de enfriador de aceite", reference: "Enfriador de aceite",
    rows: [["Enfriador de aceite", "Inicial: 90 PSI\nFinal: 120 PSI"]],
    steps: ["Instalación de tapones y bridas para la prueba.", "Primera prueba hidrostática a 90 PSI.", "Incremento de temperatura del agua a 90 °C para observar fugas y rajaduras.", ...infClean, "Prueba hidráulica principal a 120 PSI."],
    notes: ["El enfriador de aceite no presenta fugas.", "Polución y grasa impregnada en el exterior e interior del componente."],
    recs: ["Realizar mantenimiento cada 3000 horas, con limpieza química exterior e interior.", "Realizar prueba hidrostática de 0 a 120 PSI."],
    conclusion: ["El enfriador de aceite queda OPERATIVO."] },
  { id: "completo", label: "Equipo completo", title: "Mantenimiento de equipo completo", reference: "Radiador completo",
    rows: [["Radiador de H2O", "0 a 15 PSI"], ["Intercooler", "0 a 25 PSI"], ["Enfriador de aceite", "0 a 120 PSI"]],
    steps: ["Desmontaje de accesorios.", "Instalación de tapones y bridas para la prueba.", "Prueba hidrostática del radiador de H2O de 0 a 15 PSI.", "Prueba hidrostática del intercooler de 0 a 25 PSI.", "Prueba hidrostática del enfriador de aceite de 0 a 120 PSI.", "Incremento de temperatura del agua a 90 °C para observar fugas y rajaduras.", ...infClean, "Armado general del equipo."],
    notes: ["El radiador de H2O no presenta fugas.", "El intercooler no presenta fugas.", "El enfriador de aceite no presenta fugas.", "Aletas de transferencia térmica deformadas.", "Polución y grasa impregnada en el exterior e interior de los componentes."],
    recs: [infCare, infCoolant, "Realizar prueba hidrostática del radiador de 0 a 15 PSI.", "Realizar prueba hidrostática del intercooler de 0 a 25 PSI.", "Realizar prueba hidrostática del enfriador de aceite de 0 a 120 PSI."],
    conclusion: ["El radiador de H2O queda OPERATIVO.", "El intercooler queda OPERATIVO.", "El enfriador de aceite queda OPERATIVO."] },
];
const infRow = (name = "", test = "", state = "") => ({ name, code: "", test, finding: "", state });

/* ---------- Crear y copiar ---------- */
function infNextNumber() {
  const used = db.tickets.map(t => Number(/^\s*(\d+)/.exec(t.report?.number || "")?.[1] || 0));
  return Math.max(infFirstNumber, ...used.map(n => n + 1)) + "-" + iso().slice(2, 4);
}
// Las fotos van en `figures`: store.js vacía todo campo llamado `photos` al guardar.
function infInit(t) {
  t.kind = "informe"; t.quote.lines = [];
  t.report = { number: infNextNumber(), reference: "", objective: infObjective, showFinding: true, rows: [infRow()], steps: "", notes: "", recs: "", conclusion: "", figures: [] };
}
/* La copia sirve de plantilla: conserva la redacción y deja en blanco lo propio de cada equipo. */
function infCopy(source, t) {
  infInit(t);
  t.serial = "";
  const old = structuredClone(source.report);
  Object.assign(t.report, old, { number: t.report.number, figures: [], rows: old.rows.map(r => ({ ...r, code: "" })) });
}
const infWritten = t => JSON.stringify([t.equipment, t.report.reference, t.report.rows.map(r => [r.name, r.test, r.finding, r.state]), t.report.steps, t.report.notes, t.report.recs, t.report.conclusion]);
function infUse(id) {
  const t = czCurrent(), x = infTemplates.find(x => x.id === id); if (!czEditable(t) || !x) return;
  const r = t.report, some = [t.equipment, r.reference, r.steps, r.notes, r.recs, r.conclusion, ...r.rows.flatMap(y => [y.name, y.test, y.finding, y.state])].some(v => String(v || "").trim());
  if (some && infWritten(t) !== r.auto && !confirm("¿Reemplazar lo escrito por la plantilla «" + x.label + "»?")) return czRender();
  const codes = new Map(r.rows.map(row => [row.name, row.code]));
  t.equipment = x.title; r.reference = x.reference;
  r.rows = x.rows.map(([name, test]) => ({ ...infRow(name, test, "Operativo"), code: codes.get(name) || (r.rows.length === 1 && x.rows.length === 1 ? r.rows[0].code : "") }));
  for (const key of ["steps", "notes", "recs", "conclusion"]) r[key] = x[key].join("\n");
  r.auto = infWritten(t);
  save(); czRender(); toast("Plantilla lista. Revisa las presiones y las observaciones.");
}

/* ---------- Edición ---------- */
function infSet(key, value) { const t = czCurrent(); if (!czEditable(t)) return; t.report[key] = value; save(); }
function infTitle(value) { const t = czCurrent(); if (!czEditable(t)) return; t.equipment = value; save(); }
function infUnit(value) {
  const t = czCurrent(); if (!czEditable(t)) return;
  t.serial = value.trim(); save();
  document.querySelectorAll(".inf-unit").forEach(e => { e.textContent = t.serial; });
}
/* El número se escribe en la portada o en el encabezado de cualquier hoja; las demás se actualizan solas. */
function infNumber(field) {
  const t = czCurrent(); if (!czEditable(t)) return;
  const number = field.value.trim();
  infSet("number", number);
  document.querySelectorAll(".inf-no").forEach(e => { if (e !== field) e.value = number; });
  czFilenameRefresh();
}
function infList(el, key) { infSet(key, [...el.querySelectorAll("li")].map(li => li.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n")); }
function infCell(i, key, value) { const t = czCurrent(); if (!czEditable(t)) return; t.report.rows[i][key] = value; save(); }
function infAddRow() { const t = czCurrent(); if (!czEditable(t)) return; t.report.rows.push(infRow()); save(); czRender(); }
function infRemoveRow(i) { const t = czCurrent(); if (!czEditable(t)) return; t.report.rows.splice(i, 1); save(); czRender(); }
function infFinding(show) { infSet("showFinding", show); czRender(); }

/* ---------- Fotos ---------- */
let infBusy = 0, infQueue = Promise.resolve();
// Se puede pegar una foto tras otra: cada grupo espera su turno.
function infAddPhotos(files) {
  const id = czCurrent()?.id, all = [...files], list = all.filter(f => f.type.startsWith("image/")); if (!czEditable(czCurrent()) || !all.length) return;
  czError(list.length < all.length ? "Solo se pueden agregar fotos." : "");
  if (!list.length) return;
  infBusy++; toast(list.length === 1 ? "Subiendo foto…" : "Subiendo " + list.length + " fotos…");
  infQueue = infQueue.then(() => infUpload(id, list)).catch(e => czError(e.message));
}
async function infUpload(id, list) {
  let failed = "";
  for (const file of list) {
    try {
      const path = await invSavePhoto(await invReduce(file)), t = ticket(id);
      if (!t) break;
      t.report.figures.push({ path, caption: "" }); save();
    } catch (e) { failed = e.message || String(e); }
  }
  infBusy--;
  if (!inv.active && cz.id === id && cz.view === "edit") {
    // Al redibujar se conserva el cursor si se estaba escribiendo una descripción.
    const a = document.activeElement, label = a?.matches?.(".inf-caption") && a.getAttribute("aria-label"), at = label && a.selectionStart;
    czRender();
    if (label) { const e = document.querySelector(`[aria-label="${label}"]`); e?.focus({ preventScroll: true }); e?.setSelectionRange(at, at); }
    if (failed) czError("No se cargó una foto: " + failed);
  }
}
function infCaption(i, value) { const t = czCurrent(); if (!czEditable(t)) return; t.report.figures[i].caption = value.replace(/\s+/g, " ").trim(); save(); }
function infRemovePhoto(i) { const t = czCurrent(); if (!czEditable(t)) return; t.report.figures.splice(i, 1); save(); czRender(); }
function infMovePhoto(i) {
  const t = czCurrent(), p = t?.report.figures; if (!czEditable(t) || !i) return;
  [p[i - 1], p[i]] = [p[i], p[i - 1]]; save(); czRender();
}
const infOpen = () => !!czCurrent()?.report && czEditable(czCurrent()) && !!document.querySelector(".inf-sheet");
document.addEventListener("paste", e => {
  if (!infOpen()) return;
  // Excel y Word copian el texto también como imagen: dentro de un campo gana el texto.
  const text = e.clipboardData?.getData("text/plain") || "", files = [...(e.clipboardData?.items || [])].filter(i => i.kind === "file" && i.type.startsWith("image/")).map(i => i.getAsFile()).filter(Boolean);
  if (!files.length) return;
  if (text.trim() && e.target.closest?.("input, textarea, [contenteditable]")) {
    if (e.target.closest(".ed-block")) { e.preventDefault(); document.execCommand("insertText", false, text); }
    return;
  }
  e.preventDefault(); infAddPhotos(files);
});
/* Arrastrar: se puede soltar en cualquier parte de la pantalla del informe. */
const infDrag = on => document.querySelector(".cz-paper")?.classList.toggle("inf-drag", on);
const infDragging = e => infOpen() && [...(e.dataTransfer?.types || [])].includes("Files");
document.addEventListener("dragover", e => { if (infDragging(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; infDrag(true); } });
document.addEventListener("dragleave", e => { if (!e.relatedTarget) infDrag(false); });
document.addEventListener("drop", e => { if (infDragging(e)) { e.preventDefault(); infDrag(false); infAddPhotos(e.dataTransfer.files); } });
async function infLoadPhotos(root, strict) {
  await Promise.all([...root.querySelectorAll("[data-inf-photo]")].map(async img => {
    const path = img.dataset.infPhoto;
    try {
      if (!inv.urls.has(path)) inv.urls.set(path, invPhotoURL(path));
      img.src = await inv.urls.get(path); await img.decode();
    } catch {
      if (!strict && !img.isConnected) return;
      inv.urls.delete(path); img.alt = "No se pudo cargar la foto";
      if (strict) throw Error("no se pudo cargar una foto. Revisa la conexión e inténtalo de nuevo.");
    }
  }));
}

/* ---------- Hojas ---------- */
// Campo que crece con el texto; en el PDF es texto simple.
const infField = (mode, value, handler, label, cls = "") => mode === "pdf"
  ? `<div class="inf-text ${cls}">${esc(value ?? "")}</div>`
  : `<div class="inf-text ed-block ${cls}" contenteditable="true" role="textbox" aria-label="${esc(label)}" data-ph="${esc(label)}" oninput="if(!this.innerText.trim())this.textContent='';${handler}">${esc(value ?? "")}</div>`;
const infValue = "this.innerText.trim()";
const infNumberField = (t, mode, id = "") => mode === "pdf" ? esc(t.report.number)
  : `<input class="ed inf-no" ${id ? `id="${id}"` : ""} maxlength="20" aria-label="Número de informe" title="Número del informe: puedes cambiarlo" value="${esc(t.report.number)}" oninput="infNumber(this)">`;
const infHead = (t, mode, unit = `<span class="inf-unit">${esc(t.serial)}</span>`) => `<header class="inf-head"><img src="${czIcon}" alt=""><div><b>LEXSAN RADIADORES</b><small>Especialistas en intercambio térmico</small></div><p><b>Informe N.º ${infNumberField(t, mode)}</b>${unit}<span class="inf-page"></span></p></header>`;
const infFoot = `<footer class="inf-foot"><span>Calle Libertador San Martín Mz. 16 Lt. 01, Zona H,<br>Semirural Pachacútec, Cerro Colorado, Arequipa</span><span>administracion@lexsanradiadores.com.pe<br>979 616 007 · 972 760 765</span></footer>`;
function infCover(t, mode) {
  const r = t.report, pdf = mode === "pdf";
  const row = (label, html, value) => pdf && !String(value || "").trim() ? "" : `<div class="inf-kv"><span>${label}</span><div>${html}</div></div>`;
  const pick = pdf ? "" : `<div class="no-pdf cz-tplbar"><b>Servicio</b><select id="inf-template" aria-label="Plantilla de servicio" onchange="infUse(this.value)"><option value="">Elegir plantilla…</option>${infTemplates.map(x => `<option value="${x.id}">${esc(x.label)}</option>`).join("")}</select><span>Llena el informe; luego cambia lo que haga falta.</span></div>`;
  return `<div class="sheet inf-sheet inf-cover"><svg class="inf-band" aria-hidden="true" width="74" height="1123" viewBox="0 0 74 1123"><path d="M0 0H74V690L0 584Z" fill="#1b1d1f"/><path d="M0 606L74 712V1123H0Z" fill="#ff4b05"/></svg>
    <div class="inf-brand"><img src="${czIcon}" alt="LEXSAN Radiadores"><b>LEXSAN<br>RADIADORES</b></div>
    <p class="inf-claim"><b>Especialistas en intercambio térmico</b>Industria minera, automotriz, siderúrgica y cementera.<br>Centrales térmicas e hidráulicas.</p>
    <div class="inf-space">${pick}</div>
    <div class="inf-number">N.º ${infNumberField(t, mode, "inf-number")}</div>
    <h1>INFORME TÉCNICO FINAL</h1>
    ${infField(mode, t.equipment, `infTitle(${infValue})`, "Trabajo realizado", "inf-title")}
    <div class="inf-data">${row("Cliente", esc(czCompany(t)), czCompany(t))}${row("Atención", czContactField(t, mode, "Elegir contacto…"), czPerson(t))}${row("Celular", czPhoneField(t, mode), t.quote.customer?.phone)}${row("Referencia", infField(mode, r.reference, `infSet('reference',${infValue})`, "Componente"), r.reference)}${row("Fecha", "Arequipa, " + czField(mode, czDate(t.quote.date), "czDateInput(this.value)", { size: 10 }), "fecha")}</div>${infFoot}</div>`;
}
function infTable(t, mode) {
  const r = t.report, edit = mode !== "pdf", filled = key => r.rows.some(x => String(x[key] || "").trim());
  const rows = r.rows.map((x, i) => [x, i]).filter(([x]) => edit || Object.values(x).some(v => String(v || "").trim()));
  const add = edit ? `<div class="no-pdf inf-tools"><button class="button outline sm" onclick="infAddRow()">＋ Componente</button>${r.showFinding ? "" : '<button class="button outline sm" onclick="infFinding(true)">＋ Hallazgo</button>'}</div>` : "";
  if (!rows.length) return add;
  // En el PDF no sale una columna que quedó vacía.
  const cols = [["name", "Componente"], ["code", "Código"], ["test", "Prueba hidrostática"], ["finding", "Hallazgo"], ["state", "Estado final"]]
    .filter(([key]) => (key !== "finding" || r.showFinding) && (edit || filled(key)));
  return `<table class="inf-table"><thead><tr>${cols.map(([key, label]) => `<th>${label}${edit && key === "finding" ? ' <button class="no-pdf cz-x" title="Quitar la columna Hallazgo" aria-label="Quitar la columna Hallazgo" onclick="infFinding(false)">×</button>' : ""}</th>`).join("")}${edit ? '<th class="no-pdf inf-x"></th>' : ""}</tr></thead>
    <tbody>${rows.map(([x, i]) => `<tr>${cols.map(([key, label]) => `<td class="inf-${key}">${infField(mode, x[key], `infCell(${i},'${key}',${infValue})`, key === "code" ? "LX" : label)}</td>`).join("")}${edit ? `<td class="no-pdf inf-x"><button class="cz-x" title="Quitar componente" aria-label="Quitar componente" onclick="infRemoveRow(${i})">×</button></td>` : ""}</tr>`).join("")}</tbody></table>${add}`;
}
function infBody(t, mode) {
  const r = t.report; let n = 0;
  // Una sección vacía no sale en el PDF y la numeración se ajusta sola.
  const section = (title, html, cls = "") => html ? `<section class="inf-sec ${cls}"><h2><i>${++n}.</i> ${title}</h2>${html}</section>` : "";
  const list = (key, ordered, ph) => czList(mode, r[key], `infList(this,'${key}')`, ordered, ph);
  const html = section("Objetivo", mode === "pdf" && !r.objective.trim() ? "" : infField(mode, r.objective, `infSet('objective',${infValue})`, "Objetivo"))
    + section("Códigos y pruebas", infTable(t, mode))
    + section("Procedimiento", list("steps", true, "Un paso por línea"))
    + section("Observaciones", list("notes", false, "Una observación por línea"))
    + section("Recomendaciones", list("recs", false, "Una recomendación por línea"))
    + section("Conclusión", list("conclusion", false, "Conclusión"), "inf-end");
  return { count: n, html: `<div class="sheet inf-sheet inf-report">${mode === "pdf" ? infHead(t, mode) : infHead(t, mode, czField(mode, t.serial, "infUnit(this.value)", { id: "inf-unit", ph: "Unidad (opcional)", cls: "up", attrs: 'aria-label="Unidad"' }))}<div class="inf-body">${html}</div>${infFoot}</div>` };
}
function infPhotoSheets(t, mode, number) {
  const photos = t.report.figures, edit = mode !== "pdf";
  // Al editar siempre queda un espacio libre; en el PDF solo salen las hojas con fotos.
  const sheets = edit ? Math.floor(photos.length / infPhotosPerSheet) + 1 : Math.ceil(photos.length / infPhotosPerSheet);
  const slot = i => {
    const p = photos[i];
    if (!p) return edit ? `<figure class="no-pdf"><label class="inf-photo inf-empty"><input type="file" accept="image/*" multiple aria-label="Agregar foto ${i + 1}" onchange="infAddPhotos(this.files)"><span>＋ Agregar foto<small>Clic, Ctrl + V o arrastrar</small></span></label><figcaption class="inf-hint">Aquí se escribe la descripción de la foto.</figcaption></figure>` : "";
    const tools = edit ? `<span class="no-pdf inf-photo-tools">${i ? `<button class="cz-x" title="Mover antes" aria-label="Mover foto ${i + 1} antes" onclick="infMovePhoto(${i})">‹</button>` : ""}<button class="cz-x" title="Quitar foto" aria-label="Quitar foto ${i + 1}" onclick="infRemovePhoto(${i})">×</button></span>` : "";
    const caption = edit ? `<textarea class="ed inf-caption" rows="3" maxlength="120" aria-label="Descripción de la foto ${i + 1}" placeholder="Escribe una pequeña descripción (opcional)" oninput="infCaption(${i},this.value)">${esc(p.caption)}</textarea>` : esc(p.caption);
    return `<figure><div class="inf-photo"><img data-inf-photo="${esc(p.path)}" alt="Foto ${i + 1}">${tools}</div><figcaption><b>Fig. ${i + 1}.</b> ${caption}</figcaption></figure>`;
  };
  return Array.from({ length: sheets }, (_, s) => `<div class="sheet inf-sheet inf-photos">${infHead(t, mode)}<h2><i>${number}.</i> Registro fotográfico</h2><div class="inf-grid">${Array.from({ length: infPhotosPerSheet }, (_, k) => slot(s * infPhotosPerSheet + k)).join("")}</div>${infFoot}</div>`).join("");
}
function infSheets(t, mode) {
  const body = infBody(t, mode);
  // La hoja en pantalla carga sus fotos después de dibujarse; el PDF las espera en infLayout.
  setTimeout(() => { const paper = document.querySelector(".cz-paper"); if (paper) infLoadPhotos(paper, false); });
  return infCover(t, mode) + body.html + infPhotoSheets(t, mode, body.count + 1);
}

/* ---------- PDF ---------- */
async function infReady(t) {
  if (infBusy) return czError("Espera a que terminen de subir las fotos.");
  if (!czEditable(t)) return true;
  if (!t.report.number) return czError("Escribe el número del informe.");
  if (!t.equipment.trim()) return czError("Escribe el trabajo realizado o elige una plantilla.");
  if (db.tickets.some(x => x !== t && x.report?.number === t.report.number) && !confirm("Ya hay otro informe con el N.º " + t.report.number + ". ¿Descargar de todos modos?")) return false;
  if (!save()) return czError("No se pudo guardar el informe.");
  try { await LexStore.flush?.(); } catch (e) { return czError("No se pudo guardar: " + e.message); }
  return true;
}
/* Cada hoja mide siempre A4. Lo que no entra en la del informe pasa a otra con el mismo encabezado;
   las listas y la tabla se cortan entre puntos, nunca a mitad de uno. */
async function infLayout(host) {
  await infLoadPhotos(host, true);
  let sheet = host.querySelector(".inf-report"), body = sheet.querySelector(".inf-body");
  const fits = () => body.scrollHeight <= body.clientHeight + 1;
  // Si se pasa por pocas líneas, se junta un poco para no dejar la conclusión sola en otra hoja.
  if (!fits()) { sheet.classList.add("inf-tight"); if (!fits()) sheet.classList.remove("inf-tight"); }
  const queue = [...body.children], items = s => s.querySelector("ol, ul, tbody");
  body.innerHTML = "";
  const addSheet = () => {
    const next = sheet.cloneNode(true); next.querySelector(".inf-body").innerHTML = "";
    sheet.after(next); sheet = next; body = next.querySelector(".inf-body");
  };
  while (queue.length) {
    const section = queue.shift(), list = items(section);
    body.append(section);
    if (fits()) continue;
    const rest = section.cloneNode(true), restList = items(rest);
    if (list && !section.classList.contains("inf-end")) {
      restList.innerHTML = "";
      while (list.children.length && !fits()) restList.prepend(list.lastElementChild);
      if (list.children.length) {
        if (list.tagName === "OL") restList.start = list.start + list.children.length;
        if (!rest.dataset.more) { rest.dataset.more = "1"; rest.querySelector("h2").append(" (continuación)"); }
        queue.unshift(rest); addSheet(); continue;
      }
      list.append(...restList.children);
    }
    // No entra ni un punto: la sección completa va a la hoja siguiente, salvo que ya esté sola.
    if (body.children.length > 1) { section.remove(); queue.unshift(section); addSheet(); }
    else if (queue.length) addSheet();
  }
  const sheets = [...host.querySelectorAll(".inf-sheet")];
  sheets.forEach((s, i) => { const e = s.querySelector(".inf-page"); if (e) e.textContent = "Página " + (i + 1) + " de " + sheets.length; });
}
