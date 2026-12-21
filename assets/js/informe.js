/* Informe técnico final (solo Supermix). Se llena sobre la hoja, igual que una cotización:
   carátula, informe y fotos en espacios fijos. Se guarda como un registro de tipo «informe»
   con sus datos en `t.report`; no usa la numeración ni los precios de las cotizaciones.
   Las plantillas son solo redacción técnica: nunca clientes, códigos ni precios. */
const infPhotoRows = 3; // Cada hoja de fotos tiene tres filas de dos espacios.
// Tamaño de la foto en espacios de la hoja: columnas y filas.
const infSizes = { normal: ["Normal", 1, 1], ancha: ["Ancha", 2, 1], grande: ["Grande", 2, 2] };
const infSizeOf = p => infSizes[p.size] ? p.size : "normal";
const infFirstNumber = 1000; // El último informe hecho fuera del portal fue el 999-26.
const infObjective = "Realizar las pruebas correspondientes y determinar la puesta en operación de los equipos de transferencia térmica.";
const infCare = "Realizar Mtto cada 3000 hras. Limpieza química exterior.";
const infCoolant = "Utilizar el refrigerante recomendable por el fabricante del motor.";
/* Informes de Supermix hechos en Word (los envió Sandra el 07/12/2026; el de equipo completo es el 999-26).
   Texto igual al original: no corregirlo ni resumirlo. Solo se quitan los números de figura y los códigos
   de cada equipo, que cambian en cada informe. */
const infWord = [
  { id: "word-completo", label: "Equipo completo", title: "Mantenimiento de equipo completo", reference: "Radiador completo",
    rows: [["Radiador", "0 a 15 PSI"], ["Intercooler", "0 a 25 PSI"], ["Enfriador de Aceite", "0 a 120 PSI"], ["Enfriador de Aceite de Diesel", ""]],
    steps: ["Desmontaje de accesorios.", "Accesorios tapones bridas, para prueba.", "Primera Prueba hidrostática de 0 a 115 PSI.", "Prueba principal-Hidráulica de 0 a 120 PSI.", "Prueba Hidrostática del Radiador H2O de 0 a 15 PSI.", "Prueba Hidrostática del intercooler de 0 a 25 PSI.", "Prueba Hidrostática del enfriador de aceite de 0 a 120 psi.", "Incremento de H2O y temperatura 90 °C para observar fugas rajaduras.", "Limpieza química interior y exterior con desincrustantes biodegradables.", "Catalizador y abrillantador de protección de material blanco."],
    notes: ["El radiador de H2O, no presenta fugas.", "El intercooler no presenta fugas.", "El enfriador de aceite 01, no presenta fugas.", "El enfriador de aceite 02, no presenta fugas.", "El enfriador de Diesel no presenta fugas.", "Aletas de transferencia térmica deformadas.", "Polución, grasa impregnada en Exterior e Interior de componente (radiador de h2o, intercooler, enfriador de aceite, enfriador de Diesel, concentrador de aire y estructuras.)", "Presencia de sedimentos, oxidación en exterior de equipos.", "Presencia de contaminación interna y externa de concentrador", "Presencia de residuos impregnados, arenados y pintura desgastada en base de concentrador.", "Presencia de polución, grasa, pintura desgatada en enfriador de aceite."],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior", "Realizar prueba hidrostática de 0 a 120 psi."],
    conclusion: ["Radiador H2O, Intercooler, Enfriador de Aceite Nº01, Enfriador de Aceite Nº02, Enfriador de Diesel se determina realizar mantenimiento, sondeo. Pará intercambiadores."] },
  { id: "word-fabricacion", label: "Fabricación de radiador de H2O", title: "Fabricación de radiador de H2O", reference: "Radiador de H2O",
    rows: [["Radiador de H2O", "Inicial: 10 PSI\nFinal: 15 PSI"]],
    steps: ["Prueba hidrostática del radiador de H2O 10 PSI, antes de instalar tanques y aleros.", "Limpieza química interior y exterior con desincrustantes biodegradables", "Catalizador y abrillantador de protección de material blanco.", "Aplicación de soldadura de Al. Radiador.", "Fabricación de tanque superior y inferior en material aluminio (espesor 3 mm) Norma UNE-442-2. Para Intercambiadores de calor según muestra y modelo.", "Instalación de tanques al panal nuevo, Radiador", "Prueba Hidrostática final a 15 PSI – Radiador"],
    notes: ["El radiador de H2O,se cambió panal de núcleo bar plate cat,se fabrico tanques todo en Al."],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior", "Utilizar el refrigerante recomendable por el fabricante del motor", "Realizar prueba hidrostática de 0 a 15 psi."],
    conclusion: ["El radiador de H2O, queda operativo."] },
  { id: "word-radiador", label: "Reparación y mantenimiento de radiador", title: "Reparación y mantenimiento de radiador", reference: "Radiador de H2O",
    rows: [["Radiador de H2O", "Inicial: 15 PSI\nFinal: 20 PSI"]],
    steps: ["Prueba hidrostática del radiador de H2O a 15 PSI.", "Primera Prueba hidrostática, a 90 PSI", "Limpieza química interior y exterior con desincrustante biodegradables.", "Catalizador y abrillantador de protección de material blanco.", "Prueba hidrostática a 20 psi.", "Aplicación de Soldadura Sn."],
    notes: ["El radiador de H2O no presenta fuga.", "El radiador se procede a reparar con Sold Sn.", "El radiador de H2O Cambio de Tanque . Material Al. Espesor(2mm)"],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior e interior.", "Realizar prueba hidrostática de 0 a 20 psi."],
    conclusion: ["El radiador de H2O se procede a mtto – reparación correspondiente, Queda Operativo"] },
  { id: "word-rad-int", label: "Radiador de H2O e intercooler", title: "Radiador de H2O - Intercooler", reference: "Radiador de H2O - Intercooler",
    rows: [["Radiador de H2O", "20 PSI"], ["Intercooler", "25 PSI"]],
    steps: ["Prueba hidrostática del radiador de H2O a 20 psi.", "Prueba hidrostática del intercooler a 25 psi.", "Limpieza química interior y exterior con desincrustantes biodegradables", "Catalizador y abrillantador de protección de material blanco.", "Aplicación de soldadura de Cu.", "Prueba hidrostática a 30psi"],
    notes: ["El intercooler no presenta fuga", "El radiador de H2O presenta fugas en las esquinas del panal", "Polución, grasa impregnada en el panal", "Aletas de transferencia deformadas."],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior", "Realizar prueba hidrostática de 0 a 25 psi."],
    conclusion: ["El radiador de H2O y intercooler se procede a reparar con los procedimientos mencionados."] },
  { id: "word-intercooler", label: "Intercooler", title: "Reparación y mantenimiento de intercooler", reference: "Intercooler",
    rows: [["Intercooler", "Inicial: 25 PSI\nFinal: 30 PSI"]],
    steps: ["Prueba hidrostática del intercooler de 0 a 25 PSI.", "Limpieza química interior y exterior con desincrustantes biodegradables", "Catalizador y abrillantador de protección de material blanco.", "Prueba hidrostática a 30 PSI.", "Aplicación de soldadura de Al."],
    notes: ["El intercooler presenta fugas a 10 PSI. Entre el panal y tanque superior e inferior (ambos extremos).", "Polución, grasa impregnada en el panal."],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior", "Realizar prueba hidrostática de 0 a 25 psi."],
    conclusion: ["El intercooler - Queda Operativo."] },
  { id: "word-enfriador", label: "Enfriador de aceite", title: "Limpieza y mantenimiento de enfriador de aceite", reference: "Enfriador de aceite",
    rows: [["Enfriador de Aceite", "Inicial: 90 PSI\nFinal: 120 PSI"]],
    steps: ["Accesorios tapones bridas, para prueba", "Primera Prueba hidrostática, a 90 PSI", "Incremento de H2O y temperatura 90 °C para observar fugas rajaduras,", "Prueba principal-Hidráulica a 120 PSI."],
    notes: ["El Enfriador de Aceite no presenta fuga.", "Polución, grasa impregnada en Exterior e Interior de componente."],
    recs: ["Realizar Mtto cada 3000 hras. Limpieza química exterior e interior.", "Realizar prueba hidrostática de 0 a 120 psi."],
    conclusion: ["El enfriador de aceite, se procedio a realizar limpieza y mtto previa coordinación con el encargado de supermix s.a."] },
];
/* Servicios del informe: la redacción sale tal cual de la lista de la asesora (quote-templates.js),
   la misma de las cotizaciones. Aquí solo se agrega lo propio del informe: componentes y presiones. */
const infParts = {
  rad: ["Radiador de H2O", "Inicial: 10 PSI\nFinal: 15 PSI", "0 a 15 psi"],
  ic: ["Intercooler", "Final: 25 PSI", "0 a 25 psi"],
  aceite: ["Enfriador de aceite", "Inicial: 90 PSI\nFinal: 120 PSI", "0 a 120 psi"],
  ac: ["Enfriador de aceite A/C", "Final: 15 PSI", "0 a 15 psi"],
  caja: ["Enfriador de caja", "Final: 25 PSI", "0 a 25 psi"],
  cajaMant: ["Enfriador de caja", "Final: 120 PSI", "0 a 120 psi"],
  cambios: ["Enfriador de aceite de caja de cambios", "Final: 25 PSI", "0 a 25 psi"],
  condensador: ["Condensador de aire", "Final: 15 PSI", "0 a 15 psi"],
  panel: ["Panel enfriador", "Final: 15 PSI", "0 a 15 psi"],
  combustible: ["Tanque de combustible", "Inicial: 20 PSI\nFinal: 25 PSI", "0 a 25 psi"],
  aire: ["Tanque de aire", "Prueba de hermeticidad", ""],
};
const infServices = {
  "rad-eval": ["rad"], "rad-mant": ["rad"], "rad-rep": ["rad"], "ic-mant": ["ic"], "ic-rep": ["ic"],
  "rad-ic-mant": ["rad", "ic"], "rad-ic-rep": ["rad", "ic"], "rad-mant-ic-rep": ["rad", "ic"], "ic-mant-rad-rep": ["rad", "ic"], "rad-ic-rep-tanque": ["rad", "ic"],
  "ic-desmontaje": ["ic"], descarte: ["rad", "ic"],
  "colector-superior-solo": ["rad"], "colector-inferior-solo": ["rad"], "colector-inferior": ["rad", "ic"], "colector-superior": ["rad", "ic"], "colector-ambos": ["rad", "ic"],
  "enfriador-mant": ["aceite"], "enfriador-rep": ["aceite"], "enfriador-ac": ["ac"], "enfriador-caja-mant": ["cajaMant"], "enfriador-caja": ["caja"], "enfriador-caja-cambios": ["cambios"],
  condensador: ["condensador"], "panel-enfriador": ["panel"], "tanque-combustible": ["combustible"], "tanque-aire": ["aire"],
};
// Radiador que no queda operativo: su estado y su conclusión son otros.
const infNotOperative = {
  "rad-eval": ["", "Se recomienda el reemplazo de un radiador nuevo."],
  descarte: ["Descartado", "El radiador de H2O queda DESCARTADO. Se recomienda cambiar por 1 nuevo."],
};
const infLower = s => s[0].toLowerCase() + s.slice(1);
function infFromList(id) {
  const x = LexQuoteTemplates.templates.find(x => x.id === "lx-" + id), parts = infServices[id].map(k => infParts[k]), other = infNotOperative[id];
  return {
    id, label: x.label, title: (x.options?.[0] || x.title).toUpperCase(), reference: parts.map((p, i) => i ? infLower(p[0]) : p[0]).join(" e "),
    rows: parts.map(([name, test], i) => [name, test, other && !i ? other[0] : "Operativo"]),
    steps: x.body.split("\n"), notes: x.findings,
    recs: [infCare, ...(infServices[id].includes("rad") ? [infCoolant] : []), ...parts.filter(p => p[2]).map(p => `Realizar prueba hidrostática ${parts.length > 1 ? `del ${infLower(p[0])} ` : ""}de ${p[2]}.`)],
    conclusion: parts.map(([name], i) => other && !i ? other[1] : `El ${infLower(name)} queda OPERATIVO.`),
  };
}
const infListed = Object.keys(infServices).map(infFromList);
const infTemplates = [...infWord, ...infListed];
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
  r.rows = x.rows.map(([name, test, state = "Operativo"]) => ({ ...infRow(name, test, state), code: codes.get(name) || (r.rows.length === 1 && x.rows.length === 1 ? r.rows[0].code : "") }));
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
function infPhotoSet(i, key, value) { const t = czCurrent(); if (!czEditable(t)) return; t.report.figures[i][key] = value; save(); czRender(); }

/* Señalar una falla: óvalos rojos sobre la foto, guardados como fracción de su ancho y alto.
   La foto original no se toca, así que siempre se pueden quitar. */
const infMarks = p => `<svg class="inf-marks" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${(p.marks || []).map(m => `<ellipse cx="${m.x * 100}%" cy="${m.y * 100}%" rx="${m.rx * 100}%" ry="${m.ry * 100}%" fill="none" stroke="#e3120b" stroke-width="3"/>`).join("")}</svg>`;
async function infMark(i) {
  const t = czCurrent(), p = t?.report.figures[i]; if (!czEditable(t) || !p || document.querySelector(".inf-marker")) return;
  let url; try { url = await inv.urls.get(p.path); } catch { /* se avisa abajo */ }
  if (!url) return czError("Espera a que cargue la foto.");
  const box = document.createElement("div");
  box.className = "inf-marker"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Señalar en la foto " + (i + 1));
  box.innerHTML = `<div class="inf-marker-bar"><span><b>Foto ${i + 1}.</b> Arrastra sobre la falla para encerrarla en un círculo. La × lo quita.</span><button class="button primary">Listo</button></div><div class="inf-marker-area"><div class="inf-marker-photo"><img src="${url}" alt="Foto ${i + 1}" draggable="false"><div class="inf-marker-layer"></div></div></div>`;
  const photo = box.querySelector(".inf-marker-photo"), layer = box.querySelector(".inf-marker-layer"), marks = [...(p.marks || [])];
  let from = null, draft = null;
  const draw = () => {
    layer.innerHTML = infMarks({ marks: draft ? [...marks, draft] : marks }) + marks.map((m, k) => `<button class="inf-unmark" data-k="${k}" style="left:${(m.x + m.rx * .71) * 100}%;top:${(m.y - m.ry * .71) * 100}%" title="Quitar círculo" aria-label="Quitar círculo ${k + 1}">×</button>`).join("");
  };
  const keep = () => { p.marks = marks.map(m => ({ ...m })); save(); };
  const at = e => { const r = photo.getBoundingClientRect(), c = v => Math.min(1, Math.max(0, v)); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
  const close = () => { document.removeEventListener("keydown", key); box.remove(); czRender(); };
  const key = e => { if (e.key === "Escape") close(); };
  photo.addEventListener("pointerdown", e => { if (e.button || e.target.closest("button")) return; e.preventDefault(); from = at(e); photo.setPointerCapture(e.pointerId); });
  photo.addEventListener("pointermove", e => {
    if (!from) return;
    const [x, y] = at(e); draft = { x: (from[0] + x) / 2, y: (from[1] + y) / 2, rx: Math.abs(x - from[0]) / 2, ry: Math.abs(y - from[1]) / 2 }; draw();
  });
  photo.addEventListener("pointerup", () => {
    if (!from) return; // Al soltar sobre una × no se redibuja: se perdería el clic.
    // Un clic suelto no deja un círculo diminuto.
    if (draft && draft.rx > .01 && draft.ry > .01) { marks.push(draft); keep(); }
    from = draft = null; draw();
  });
  photo.addEventListener("pointercancel", () => { from = draft = null; draw(); });
  layer.addEventListener("click", e => { const b = e.target.closest(".inf-unmark"); if (b) { marks.splice(Number(b.dataset.k), 1); keep(); draw(); } });
  box.querySelector(".button").addEventListener("click", close);
  document.addEventListener("keydown", key);
  draw(); document.body.append(box); box.querySelector(".button").focus();
}
/* Acomoda la foto y sus círculos en el espacio: completa, o llenándolo (se recorta lo que sobra). */
function infPlace(img) {
  const box = img.parentElement, W = box.offsetWidth, H = box.offsetHeight, w = img.naturalWidth, h = img.naturalHeight; if (!W || !w) return;
  const scale = Math[img.dataset.fill ? "max" : "min"](W / w, H / h), a = Math.round(w * scale), b = Math.round(h * scale);
  for (const e of [img, box.querySelector(".inf-marks")]) if (e) Object.assign(e.style, { width: a + "px", height: b + "px", left: Math.round((W - a) / 2) + "px", top: Math.round((H - b) / 2) + "px" });
}
const infOpen = () => !document.querySelector(".inf-marker") && !!czCurrent()?.report && czEditable(czCurrent()) && !!document.querySelector(".inf-sheet");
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
      img.src = await inv.urls.get(path); await img.decode(); infPlace(img);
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
const infOptions = (label, list) => `<optgroup label="${label}">${list.map(x => `<option value="${x.id}">${esc(x.label)}</option>`).join("")}</optgroup>`;
function infCover(t, mode) {
  const r = t.report, pdf = mode === "pdf";
  const row = (label, html, value) => pdf && !String(value || "").trim() ? "" : `<div class="inf-kv"><span>${label}</span><div>${html}</div></div>`;
  const pick = pdf ? "" : `<div class="no-pdf cz-tplbar"><b>Servicio</b><select id="inf-template" aria-label="Plantilla de servicio" onchange="infUse(this.value)"><option value="">Elegir plantilla…</option>${infOptions("Informes de Supermix (Word)", infWord)}${infOptions("Lista de servicios", infListed)}</select><span>Llena el informe; luego cambia lo que haga falta.</span></div>`;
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
/* Reparte las fotos en orden: cada una ocupa los espacios de su tamaño y ninguna se parte entre hojas. */
function infPages(photos) {
  const pages = [[]]; let row = 0, col = 0;
  photos.forEach((p, i) => {
    const [, cols, rows] = infSizes[infSizeOf(p)];
    if (cols === 2 && col) { row++; col = 0; }
    if (row + rows > infPhotoRows) { pages.push([]); row = col = 0; }
    pages.at(-1).push(i);
    if (cols === 2) row += rows; else if (col) { row++; col = 0; } else col = 1;
  });
  return { pages, free: (infPhotoRows - row) * 2 - col };
}
function infPhotoSheets(t, mode, number) {
  const photos = t.report.figures, edit = mode !== "pdf", { pages, free } = infPages(photos);
  const empty = i => `<figure class="no-pdf"><label class="inf-photo inf-empty"><input type="file" accept="image/*" multiple aria-label="Agregar foto ${i + 1}" onchange="infAddPhotos(this.files)"><span>＋ Agregar foto<small>Clic, Ctrl + V o arrastrar</small></span></label><figcaption class="inf-hint">Aquí se escribe la descripción de la foto.</figcaption></figure>`;
  const slot = i => {
    const p = photos[i], size = infSizeOf(p);
    const tools = edit ? `<span class="no-pdf inf-photo-tools">${i ? `<button class="cz-x" title="Mover antes" aria-label="Mover foto ${i + 1} antes" onclick="infMovePhoto(${i})">‹</button>` : ""}<button class="cz-x" title="Quitar foto" aria-label="Quitar foto ${i + 1}" onclick="infRemovePhoto(${i})">×</button></span>
      <span class="no-pdf inf-photo-bar"><select aria-label="Tamaño de la foto ${i + 1}" title="Tamaño de la foto" onchange="infPhotoSet(${i},'size',this.value)">${Object.entries(infSizes).map(([k, [label]]) => `<option value="${k}" ${k === size ? "selected" : ""}>${label}</option>`).join("")}</select><button title="${p.fill ? "Mostrar la foto completa" : "Llenar el recuadro, sin bordes"}" aria-label="${p.fill ? "Mostrar completa" : "Llenar el recuadro con"} la foto ${i + 1}" onclick="infPhotoSet(${i},'fill',${!p.fill})">${p.fill ? "Completa" : "Llenar"}</button><button title="Encerrar una falla en un círculo rojo" aria-label="Señalar en la foto ${i + 1}" onclick="infMark(${i})"><i></i>Señalar</button></span>` : "";
    const caption = edit ? `<textarea class="ed inf-caption" rows="3" maxlength="120" aria-label="Descripción de la foto ${i + 1}" placeholder="Escribe una pequeña descripción (opcional)" oninput="infCaption(${i},this.value)">${esc(p.caption)}</textarea>` : esc(p.caption);
    return `<figure class="inf-${size}"><div class="inf-photo"><img data-inf-photo="${esc(p.path)}" ${p.fill ? 'data-fill="1"' : ""} alt="Foto ${i + 1}">${p.marks?.length ? infMarks(p) : ""}${tools}</div><figcaption><b>Fig. ${i + 1}.</b> ${caption}</figcaption></figure>`;
  };
  // Al editar siempre queda un espacio libre; en el PDF solo salen las hojas con fotos.
  const sheets = pages.map(list => list.map(slot).join("")), blanks = (from, n) => Array.from({ length: n }, (_, k) => empty(from + k)).join("");
  if (edit) { if (free) sheets[sheets.length - 1] += blanks(photos.length, free); else sheets.push(blanks(photos.length, infPhotoRows * 2)); }
  return sheets.filter(Boolean).map(html => `<div class="sheet inf-sheet inf-photos">${infHead(t, mode)}<h2><i>${number}.</i> Registro fotográfico</h2><div class="inf-grid">${html}</div>${infFoot}</div>`).join("");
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
