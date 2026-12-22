/* Informe técnico final (solo Supermix). Se llena sobre la hoja, igual que una cotización:
   carátula, informe y fotos en espacios fijos. Se guarda como un registro de tipo «informe»
   con sus datos en `t.report`; no usa la numeración ni los precios de las cotizaciones.
   Las plantillas son solo redacción técnica: nunca clientes, códigos ni precios. */
/* Tamaño de la foto en px de la hoja A4. En una hoja entran tres filas de dos fotos normales.
   La medida libre (`w`, `h`) queda al estirar la foto desde su esquina y gana sobre `size`. */
const infSizes = { normal: ["Normal", 334, 232], ancha: ["Ancha", 682, 232], grande: ["Grande", 682, 527] };
const infPage = { w: 682, h: 877, gapX: 14, gapY: 8, min: 218 }; // Con el ancho mínimo entran tres por fila.
const infSizeOf = p => p.w && p.h ? "libre" : infSizes[p.size] ? p.size : "normal";
const infFrame = p => p.w && p.h ? [Number(p.w), Number(p.h)] : infSizes[infSizeOf(p)].slice(1);
// Alto de la descripción (hasta 120 caracteres): en una foto angosta ocupa más líneas.
const infCaptionHeight = w => w >= 300 ? 49 : w >= 250 ? 65 : 81;
const infFigureHeight = p => { const [w, h] = infFrame(p); return h + 6 + infCaptionHeight(w); };
const infFirstNumber = 1000; // El último informe hecho fuera del portal fue el 999-26.
const infObjective = "Realizar las pruebas correspondientes y determinar la puesta en operación de los equipos de transferencia térmica.";
const infCare = "Realizar Mtto cada 3000 hras. Limpieza química exterior.";
const infCoolant = "Utilizar el refrigerante recomendable por el fabricante del motor.";
/* Servicios del informe: son los del archivo «SERVICIOS» del 18/12/2026, en su orden, con la redacción de quote-templates.js,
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
  "rad-ic-mant": ["rad", "ic"], "rad-ic-rep": ["rad", "ic"], "rad-mant-ic-rep": ["rad", "ic"], "ic-mant-rad-rep": ["rad", "ic"],
  "colector-superior-solo": ["rad"], "enfriador-mant": ["aceite"], "enfriador-ac": ["ac"], "enfriador-caja-mant": ["cajaMant"], "enfriador-caja": ["caja"], "enfriador-caja-cambios": ["cambios"],
  condensador: ["condensador"], "panel-enfriador": ["panel"], "colector-superior": ["rad", "ic"], "colector-inferior": ["rad", "ic"],
  "ic-desmontaje": ["ic"], descarte: ["rad", "ic"], "tanque-combustible": ["combustible"], "tanque-aire": ["aire"], "colector-inferior-solo": ["rad"], "colector-ambos": ["rad", "ic"],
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
    id, label: x.label, title: (x.options?.[0] || x.title).replace(/^Cambio de colector (superior|inferior),/, "Cambio de colector,").toUpperCase(), reference: parts.map((p, i) => i ? infLower(p[0]) : p[0]).join(" e "),
    rows: parts.map(([name, test], i) => [name, test, other && !i ? other[0] : "Operativo"]),
    steps: x.body.split("\n"), notes: x.findings,
    recs: [infCare, ...(infServices[id].includes("rad") ? [infCoolant] : []), ...parts.filter(p => p[2]).map(p => `Realizar prueba hidrostática ${parts.length > 1 ? `del ${infLower(p[0])} ` : ""}de ${p[2]}.`)],
    conclusion: parts.map(([name], i) => other && !i ? other[1] : `El ${infLower(name)} queda OPERATIVO.`),
  };
}
const infTemplates = Object.keys(infServices).map(infFromList);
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
// Huella de una foto ya reducida: la misma foto da siempre la misma.
const infHash = async blob => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].join();
async function infStoredHash(path) {
  try {
    if (!inv.urls.has(path)) inv.urls.set(path, invPhotoURL(path));
    return await infHash(await (await fetch(await inv.urls.get(path))).blob());
  } catch { inv.urls.delete(path); return ""; } // Sin conexión no se puede comparar: la foto entra igual.
}
async function infUpload(id, list) {
  let failed = "";
  const hashes = await Promise.all((ticket(id)?.report.figures || []).map(p => infStoredHash(p.path)));
  for (const file of list) {
    try {
      const blob = await invReduce(file), hash = await infHash(blob), same = hashes.indexOf(hash);
      if (same >= 0 && !confirm("Esta foto ya está en el informe (Fig. " + (same + 1) + "). ¿Agregarla otra vez?")) continue;
      const path = await invSavePhoto(blob), t = ticket(id);
      if (!t) break;
      t.report.figures.push({ path, caption: "" }); hashes.push(hash); save();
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

/* Lo que se ve de la foto: el recorte guardado o toda. Fracciones del ancho y alto; la foto original no se toca. */
const infWhole = { x: 0, y: 0, w: 1, h: 1 };
const infClamp = (v, min, max) => Math.min(max, Math.max(min, v));
function infPreset(i, size) {
  const t = czCurrent(), p = t?.report.figures[i]; if (!czEditable(t) || !p || !infSizes[size]) return;
  delete p.w; delete p.h; infPhotoSet(i, "size", size);
}
// Medida libre con la proporción de la foto, dentro de lo que entra en una hoja.
function infFit(w, ratio) {
  const high = infPage.h - 6 - infCaptionHeight(0);
  w = Math.min(infClamp(w, infPage.min, infPage.w), high * ratio);
  return [Math.round(w), Math.round(w / ratio)];
}
/* Estirar la foto desde su esquina. Conserva la proporción; si estaba llenando el recuadro, lo visible queda como recorte. */
function infResizer(i) {
  const t = czCurrent(), p = t?.report.figures[i], box = document.querySelectorAll(".inf-photos [data-inf-photo]")[i]?.closest(".inf-photo"), img = box?.querySelector("img");
  if (!czEditable(t) || !p || !img?.naturalWidth) return null;
  const view = box.querySelector(".inf-view"), start = view.offsetWidth, ratio = view.offsetWidth / view.offsetHeight;
  if (img.dataset.fill) {
    const W = img.offsetWidth, H = img.offsetHeight;
    img.dataset.crop = [-img.offsetLeft / W, -img.offsetTop / H, view.offsetWidth / W, view.offsetHeight / H].join(); delete img.dataset.fill;
  }
  let size = null;
  return {
    start,
    to(w) { size = infFit(w, ratio); Object.assign(box.style, { width: size[0] + "px", height: size[1] + "px" }); box.classList.add("inf-sizing"); infPlace(img); },
    keep() {
      if (size) {
        [p.w, p.h] = size; delete p.fill;
        if (img.dataset.crop) { const [x, y, w, h] = img.dataset.crop.split(",").map(Number); p.crop = { x, y, w, h }; }
        save();
      }
      czRender();
    },
  };
}
function infResize(e, i) {
  if (e.button) return;
  const r = infResizer(i), knob = e.currentTarget; if (!r) return;
  e.preventDefault(); knob.setPointerCapture(e.pointerId);
  // La hoja puede verse reducida en pantallas chicas: se convierte a px de la hoja.
  const from = e.clientX, zoom = knob.getBoundingClientRect().width / knob.offsetWidth || 1;
  knob.onpointermove = m => r.to(r.start + (m.clientX - from) / zoom);
  knob.onpointerup = () => { knob.onpointermove = knob.onpointerup = knob.onpointercancel = null; r.keep(); };
  knob.onpointercancel = () => { knob.onpointermove = knob.onpointerup = knob.onpointercancel = null; czRender(); };
}
function infResizeKey(e, i) {
  const step = { ArrowRight: 20, ArrowDown: 20, ArrowLeft: -20, ArrowUp: -20 }[e.key]; if (!step) return;
  e.preventDefault();
  const r = infResizer(i), label = e.currentTarget.getAttribute("aria-label"); if (!r) return;
  r.to(r.start + step); r.keep();
  document.querySelector(`[aria-label="${label}"]`)?.focus({ preventScroll: true });
}

/* Señalar una falla: figuras rojas sobre la foto. Sin `type` es un círculo (así se guardaron las primeras). */
const infShapes = { circle: "Círculo", rect: "Rectángulo", arrow: "Flecha", line: "Línea" };
const infIsLine = m => m.type === "line" || m.type === "arrow";
function infShape(m) {
  const pc = v => v * 100 + "%", pen = 'fill="none" stroke="#e3120b" stroke-width="3"';
  if (infIsLine(m)) return `<line x1="${pc(m.x1)}" y1="${pc(m.y1)}" x2="${pc(m.x2)}" y2="${pc(m.y2)}" ${pen} ${m.type === "arrow" ? 'marker-end="url(#inf-tip)"' : ""}/>`;
  if (m.type === "rect") return `<rect x="${pc(m.x - m.rx)}" y="${pc(m.y - m.ry)}" width="${pc(m.rx * 2)}" height="${pc(m.ry * 2)}" ${pen}/>`;
  return `<ellipse cx="${pc(m.x)}" cy="${pc(m.y)}" rx="${pc(m.rx)}" ry="${pc(m.ry)}" ${pen}/>`;
}
const infMarks = p => { const marks = p.marks || []; return `<svg class="inf-marks" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${marks.some(m => m.type === "arrow") ? '<defs><marker id="inf-tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#e3120b"/></marker></defs>' : ""}${marks.map(infShape).join("")}</svg>`; };
function infDraw(type, [x1, y1], [x2, y2]) {
  if (type === "line" || type === "arrow") return { type, x1, y1, x2, y2 };
  return { ...(type === "rect" ? { type } : {}), x: (x1 + x2) / 2, y: (y1 + y2) / 2, rx: Math.abs(x2 - x1) / 2, ry: Math.abs(y2 - y1) / 2 };
}
// Un clic suelto no deja una figura diminuta.
const infBig = m => infIsLine(m) ? Math.hypot(m.x2 - m.x1, m.y2 - m.y1) > .02 : m.rx > .01 && m.ry > .01;
/* Ventana con la foto en grande, para señalar o recortar. `place` la acomoda al tamaño de la pantalla. */
async function infDialog(i, cls, title, bar) {
  const t = czCurrent(), p = t?.report.figures[i]; if (!czEditable(t) || !p || document.querySelector(".inf-dialog")) return null;
  let url; try { url = await inv.urls.get(p.path); } catch { /* se avisa abajo */ }
  if (!url || document.querySelector(".inf-dialog")) { if (!url) czError("Espera a que cargue la foto."); return null; }
  const box = document.createElement("div");
  box.className = "inf-dialog " + cls; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
  box.innerHTML = `<div class="inf-dialog-bar">${bar}<button class="button primary inf-done">Listo</button></div><div class="inf-dialog-area"><div class="inf-dialog-photo"><img src="${url}" alt="Foto ${i + 1}" draggable="false"><div class="inf-layer"></div></div></div>`;
  const area = box.querySelector(".inf-dialog-area"), photo = box.querySelector(".inf-dialog-photo"), img = box.querySelector("img"), layer = box.querySelector(".inf-layer");
  const view = cls === "inf-marker" && p.crop || infWhole;
  const place = () => {
    const w = img.naturalWidth * view.w, h = img.naturalHeight * view.h, scale = Math.min((area.clientWidth - 40) / w, (area.clientHeight - 40) / h);
    Object.assign(photo.style, { width: w * scale + "px", height: h * scale + "px" });
    for (const e of [img, layer]) Object.assign(e.style, { width: w * scale / view.w + "px", height: h * scale / view.h + "px", left: -view.x * w * scale / view.w + "px", top: -view.y * h * scale / view.h + "px" });
  };
  const close = () => { document.removeEventListener("keydown", key); window.removeEventListener("resize", place); box.remove(); czRender(); };
  const key = e => { if (e.key === "Escape") close(); };
  // Punto del mouse en fracciones de la foto original, sin salir de lo visible.
  const at = e => { const r = layer.getBoundingClientRect(); return [infClamp((e.clientX - r.left) / r.width, view.x, view.x + view.w), infClamp((e.clientY - r.top) / r.height, view.y, view.y + view.h)]; };
  document.body.append(box);
  try { await img.decode(); } catch { box.remove(); czError("No se pudo abrir la foto."); return null; }
  place(); window.addEventListener("resize", place); document.addEventListener("keydown", key);
  box.querySelector(".inf-done").addEventListener("click", close); box.querySelector(".inf-done").focus();
  return { p, box, photo, layer, view, at };
}
let infShapeNow = "circle";
async function infMark(i) {
  const icons = { circle: '<ellipse cx="11" cy="8" rx="10" ry="7"/>', rect: '<rect x="1" y="1" width="20" height="14"/>', arrow: '<path d="M1 15L20 2M11 1.5L20 2L16.5 10"/>', line: '<path d="M1 15L21 1"/>' };
  const d = await infDialog(i, "inf-marker", "Señalar en la foto " + (i + 1), `<span><b>Foto ${i + 1}.</b> Elige una figura y arrastra sobre la falla. La × la quita.</span><div class="inf-shapes" role="group" aria-label="Figura">${Object.entries(infShapes).map(([k, label]) => `<button data-shape="${k}" aria-pressed="${k === infShapeNow}"><svg viewBox="0 0 22 16" fill="none" stroke="#e3120b" stroke-width="2.4" aria-hidden="true">${icons[k]}</svg>${label}</button>`).join("")}</div>`);
  if (!d) return;
  const { p, box, photo, layer, view, at } = d, marks = [...(p.marks || [])];
  let from = null, draft = null;
  const draw = () => {
    layer.innerHTML = infMarks({ marks: draft ? [...marks, draft] : marks }) + marks.map((m, k) => {
      const [x, y] = infIsLine(m) ? [m.x1, m.y1] : m.type === "rect" ? [m.x + m.rx, m.y - m.ry] : [m.x + m.rx * .71, m.y - m.ry * .71], name = infShapes[m.type || "circle"].toLowerCase();
      // Si el recorte tapa la esquina de la figura, la × queda en el borde visible.
      return `<button class="inf-unmark" data-k="${k}" style="left:${infClamp(x, view.x, view.x + view.w) * 100}%;top:${infClamp(y, view.y, view.y + view.h) * 100}%" title="Quitar ${name}" aria-label="Quitar ${name} ${k + 1}">×</button>`;
    }).join("");
  };
  const keep = () => { p.marks = marks.map(m => ({ ...m })); save(); };
  box.querySelector(".inf-shapes").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    infShapeNow = b.dataset.shape; box.querySelectorAll(".inf-shapes button").forEach(x => x.setAttribute("aria-pressed", x === b));
  });
  photo.addEventListener("pointerdown", e => { if (e.button || e.target.closest("button")) return; e.preventDefault(); from = at(e); photo.setPointerCapture(e.pointerId); });
  photo.addEventListener("pointermove", e => { if (from) { draft = infDraw(infShapeNow, from, at(e)); draw(); } });
  photo.addEventListener("pointerup", () => {
    if (!from) return; // Al soltar sobre una × no se redibuja: se perdería el clic.
    if (draft && infBig(draft)) { marks.push(draft); keep(); }
    from = draft = null; draw();
  });
  photo.addEventListener("pointercancel", () => { from = draft = null; draw(); });
  layer.addEventListener("click", e => { const b = e.target.closest(".inf-unmark"); if (b) { marks.splice(Number(b.dataset.k), 1); keep(); draw(); } });
  draw();
}
/* Recortar: se mueven los bordes o el recuadro entero. Se puede volver a abrir y cambiar, o quitar el recorte. */
async function infCrop(i) {
  const d = await infDialog(i, "inf-cropper", "Recortar la foto " + (i + 1), `<span><b>Foto ${i + 1}.</b> Mueve los bordes: lo oscuro no sale en el informe.</span><button class="button outline inf-uncrop">Quitar recorte</button>`);
  if (!d) return;
  const { p, box, photo, layer, at } = d, least = .05;
  const knobs = { nw: "0,0", n: "50,0", ne: "100,0", e: "100,50", se: "100,100", s: "50,100", sw: "0,100", w: "0,50" };
  layer.innerHTML = infMarks(p) + `<div class="inf-crop-box">${Object.entries(knobs).map(([k, v]) => { const [x, y] = v.split(","); return `<i data-side="${k}" style="left:calc(${x}% - 13px);top:calc(${y}% - 13px);cursor:${k}-resize"></i>`; }).join("")}</div>`;
  const frame = layer.querySelector(".inf-crop-box");
  let c = { ...(p.crop || infWhole) }, from = null;
  const draw = () => Object.assign(frame.style, { left: c.x * 100 + "%", top: c.y * 100 + "%", width: c.w * 100 + "%", height: c.h * 100 + "%" });
  const keep = () => {
    if (c.w > .995 && c.h > .995) delete p.crop; else p.crop = { ...c };
    // Con medida libre se conserva el ancho y el alto sigue a la nueva proporción.
    const img = photo.querySelector("img");
    if (p.w) [p.w, p.h] = infFit(p.w, img.naturalWidth * c.w / (img.naturalHeight * c.h));
    save();
  };
  photo.addEventListener("pointerdown", e => {
    if (e.button || !e.target.closest(".inf-crop-box")) return;
    e.preventDefault(); from = { at: at(e), side: e.target.dataset.side || "", c: { ...c } }; photo.setPointerCapture(e.pointerId);
  });
  photo.addEventListener("pointermove", e => {
    if (!from) return;
    const [x, y] = at(e), dx = x - from.at[0], dy = y - from.at[1], o = from.c, side = from.side;
    if (!side) c = { ...o, x: infClamp(o.x + dx, 0, 1 - o.w), y: infClamp(o.y + dy, 0, 1 - o.h) };
    else {
      let l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h;
      if (side.includes("w")) l = infClamp(l + dx, 0, r - least);
      if (side.includes("e")) r = infClamp(r + dx, l + least, 1);
      if (side.includes("n")) t = infClamp(t + dy, 0, b - least);
      if (side.includes("s")) b = infClamp(b + dy, t + least, 1);
      c = { x: l, y: t, w: r - l, h: b - t };
    }
    draw();
  });
  photo.addEventListener("pointerup", () => { if (from) { from = null; keep(); } });
  photo.addEventListener("pointercancel", () => { if (from) { c = from.c; from = null; draw(); } });
  box.querySelector(".inf-uncrop").addEventListener("click", () => { c = { ...infWhole }; keep(); draw(); });
  draw();
}
/* Acomoda lo visible de la foto y sus figuras en el espacio: completa, o llenándolo (se corta lo que sobra). */
function infPlace(img) {
  const box = img.closest(".inf-photo"), view = img.parentElement, W = box.offsetWidth, H = box.offsetHeight; if (!W || !img.naturalWidth) return;
  const [x, y, cw, ch] = (img.dataset.crop || "0,0,1,1").split(",").map(Number), w = img.naturalWidth * cw, h = img.naturalHeight * ch;
  const scale = Math[img.dataset.fill ? "max" : "min"](W / w, H / h), a = Math.round(w * scale), b = Math.round(h * scale), vw = Math.min(a, W), vh = Math.min(b, H);
  const left = Math.round((W - vw) / 2), top = Math.round((H - vh) / 2);
  Object.assign(view.style, { inset: "auto", left: left + "px", top: top + "px", width: vw + "px", height: vh + "px" });
  for (const e of [img, view.querySelector(".inf-marks")]) if (e) Object.assign(e.style, { width: a / cw + "px", height: b / ch + "px", left: Math.round((vw - a) / 2) - x * a / cw + "px", top: Math.round((vh - b) / 2) - y * b / ch + "px" });
  const knob = box.querySelector(".inf-resize"); if (knob) Object.assign(knob.style, { left: left + vw + "px", top: top + vh + "px" });
}
const infOpen = () => !document.querySelector(".inf-dialog") && !!czCurrent()?.report && czEditable(czCurrent()) && !!document.querySelector(".inf-sheet");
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
// Una foto de la misma página también viaja como archivo: al soltarla no se agrega de nuevo.
let infInside = false;
document.addEventListener("dragstart", () => { infInside = true; });
for (const end of ["dragend", "pointermove"]) document.addEventListener(end, () => { infInside = false; });
const infDragging = e => !infInside && infOpen() && [...(e.dataTransfer?.types || [])].includes("Files");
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
/* Reparte las fotos en orden, por filas: cada fila recibe las que entran a lo ancho y ninguna se parte entre hojas.
   `free` son los espacios normales que quedan libres: en la última fila y debajo de ella. */
function infPages(photos) {
  const pages = [[]], slot = infFigureHeight({}), [slotWidth] = infFrame({});
  let y = 0, x = 0, high = 0; // Alto usado por las filas anteriores; ancho y alto de la fila actual.
  photos.forEach((p, i) => {
    const w = infFrame(p)[0], h = infFigureHeight(p);
    const fits = x && x + infPage.gapX + w <= infPage.w && y + Math.max(high, h) <= infPage.h;
    if (!fits) {
      if (x) y += high + infPage.gapY;
      if (y + h > infPage.h) { pages.push([]); y = 0; }
      pages.at(-1).push([]); x = high = 0;
    }
    pages.at(-1).at(-1).push(i);
    x += (x ? infPage.gapX : 0) + w; high = Math.max(high, h);
  });
  const beside = x && y + Math.max(high, slot) <= infPage.h ? Math.floor((infPage.w - x) / (slotWidth + infPage.gapX)) : 0;
  if (beside) high = Math.max(high, slot);
  if (x) y += high + infPage.gapY;
  return { pages, free: [beside, Math.max(0, Math.floor((infPage.h - y + infPage.gapY) / (slot + infPage.gapY))) * 2] };
}
function infPhotoSheets(t, mode, number) {
  const photos = t.report.figures, edit = mode !== "pdf", { pages, free } = infPages(photos);
  const empty = i => `<figure class="no-pdf"><label class="inf-photo inf-empty"><input type="file" accept="image/*" multiple aria-label="Agregar foto ${i + 1}" onchange="infAddPhotos(this.files)"><span>＋ Agregar foto<small>Clic, Ctrl + V o arrastrar</small></span></label><figcaption class="inf-hint">Aquí se escribe la descripción de la foto.</figcaption></figure>`;
  const slot = i => {
    const p = photos[i], size = infSizeOf(p), [w, h] = infFrame(p), n = i + 1;
    const sizes = [...Object.entries(infSizes).map(([k, [label]]) => [k, label]), ...(p.w ? [["libre", "A medida"]] : [])];
    const tools = edit ? `<span class="no-pdf inf-photo-tools">${i ? `<button class="cz-x" title="Mover antes" aria-label="Mover foto ${n} antes" onclick="infMovePhoto(${i})">‹</button>` : ""}<button class="cz-x" title="Quitar foto" aria-label="Quitar foto ${n}" onclick="infRemovePhoto(${i})">×</button></span>
      <span class="no-pdf inf-photo-bar inf-photo-top"><select aria-label="Tamaño de la foto ${n}" title="Tamaño de la foto" onchange="infPreset(${i},this.value)">${sizes.map(([k, label]) => `<option value="${k}" ${k === size ? "selected" : ""}>${label}</option>`).join("")}</select>${p.w ? "" : `<button title="${p.fill ? "Mostrar la foto completa" : "Llenar el recuadro, sin bordes"}" aria-label="${p.fill ? "Mostrar completa" : "Llenar el recuadro con"} la foto ${n}" onclick="infPhotoSet(${i},'fill',${!p.fill})">${p.fill ? "Completa" : "Llenar"}</button>`}</span>
      <span class="no-pdf inf-photo-bar"><button title="Recortar la foto" aria-label="Recortar la foto ${n}" onclick="infCrop(${i})">Recortar</button><button title="Señalar una falla con círculo, rectángulo, flecha o línea" aria-label="Señalar en la foto ${n}" onclick="infMark(${i})"><i></i>Señalar</button></span>
      <button class="no-pdf inf-resize" title="Arrastra para cambiar el tamaño" aria-label="Cambiar el tamaño de la foto ${n}" onpointerdown="infResize(event,${i})" onkeydown="infResizeKey(event,${i})"></button>` : "";
    const caption = edit ? `<textarea class="ed inf-caption" style="width:${w - 50}px;height:${infCaptionHeight(w)}px" rows="3" maxlength="120" aria-label="Descripción de la foto ${n}" placeholder="Escribe una pequeña descripción (opcional)" oninput="infCaption(${i},this.value)">${esc(p.caption)}</textarea>` : esc(p.caption);
    return `<figure style="width:${w}px"><div class="inf-photo" style="width:${w}px;height:${h}px"><div class="inf-view"><img data-inf-photo="${esc(p.path)}" ${p.fill && !p.w ? 'data-fill="1"' : ""} ${p.crop ? `data-crop="${[p.crop.x, p.crop.y, p.crop.w, p.crop.h].map(Number).join()}"` : ""} draggable="false" alt="Foto ${n}">${p.marks?.length ? infMarks(p) : ""}</div>${tools}</div><figcaption style="height:${infCaptionHeight(w)}px"><b>Fig. ${n}.</b> ${caption}</figcaption></figure>`;
  };
  // Al editar siempre queda un espacio libre; en el PDF solo salen las hojas con fotos.
  const row = html => `<div class="inf-row">${html}</div>`, sheets = pages.map(rows => rows.map(list => list.map(slot).join("")));
  if (edit) {
    let next = photos.length; const blanks = n => Array.from({ length: n }, () => empty(next++)).join(""), [beside, below] = free;
    if (beside) sheets.at(-1)[sheets.at(-1).length - 1] += blanks(beside);
    if (!beside && !below) sheets.push([]);
    for (let n = beside || below ? below : 6; n > 0; n -= 2) sheets.at(-1).push(blanks(2));
  }
  return sheets.filter(rows => rows.length).map(rows => `<div class="sheet inf-sheet inf-photos">${infHead(t, mode)}<h2><i>${number}.</i> Registro fotográfico</h2><div class="inf-grid">${rows.map(row).join("")}</div>${infFoot}</div>`).join("");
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
