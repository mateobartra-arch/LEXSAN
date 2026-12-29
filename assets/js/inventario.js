/* Inventario visual compartido. Las fotos se guardan aparte de los documentos. */
const inv = { active: false, search: "", type: "", draft: null, original: null, file: null, preview: "", busy: false, photoBusy: false, urls: new Map(), watcher: null, steps: new Map() };
const invCanEdit = () => LexSession.ready && LexSession.user?.active && ["gerencia", "administracion"].includes(LexSession.user.role);
const invActor = () => ({ name: LexSession.user?.name || "Usuario local", uid: LexSession.user?.uid || "local" });
const invPlace = x => x.zone ? `Zona ${x.zone} · Nivel ${x.level}` : "Sin ubicación (registro anterior)";
function invDirty() {
  if (!inv.draft) return false;
  if (inv.file) return true;
  const keys = ["name", "code", "category", "brand", "vehicle", "description"];
  if (keys.some(k => (document.getElementById("inv-" + k)?.value ?? String(inv.draft[k] || "")) !== String(inv.draft[k] || ""))) return true;
  return !inv.original && (document.getElementById("inv-zone")?.value || document.getElementById("inv-quantity")?.value !== "1" || document.getElementById("inv-level")?.value !== "1");
}
function invNavigation() {
  // seguimiento.js se carga después de este archivo.
  const tracking = typeof seg !== "undefined" && seg.active, quotes = !inv.active && !tracking;
  const brand = document.querySelector(".cz-brand span");
  if (brand) brand.innerHTML = `<b>LEXSAN</b> ${tracking ? (invCanEdit() ? "Seguimiento" : "Taller") : inv.active ? "Inventario" : "Cotizaciones"}`;
  let nav = document.querySelector(".portal-nav");
  if (!nav) {
    nav = document.createElement("nav"); nav.className = "portal-nav"; nav.setAttribute("aria-label", "Secciones del portal");
    document.querySelector(".shell").prepend(nav);
  }
  const quoteIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H6V3h1Z"/><path d="M14 3v5h4M9 12h6M9 16h4"/></svg>';
  const stockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/></svg>';
  const trackIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9.5h16M4 15h16M10 9.5V20"/></svg>';
  const userName = LexSession.user?.name || "LEXSAN", role = {gerencia:"Gerencia",administracion:"Administración",tecnico:"Técnico"}[LexSession.user?.role] || "";
  nav.innerHTML = `<div class="portal-brand"><img src="${czIcon}" alt=""><div><strong>LEXSAN</strong><span>RADIADORES</span></div></div><div class="portal-nav-label">ESPACIO DE TRABAJO</div><div class="portal-nav-links"><button aria-label="Cotizaciones" ${quotes ? 'aria-current="page"' : ""} onclick="invGo(false)">${quoteIcon}<span>Cotizaciones</span></button>${invCanEdit() ? `<button aria-label="Seguimiento" ${tracking ? 'aria-current="page"' : ""} onclick="segGo()">${trackIcon}<span>Seguimiento</span></button>` : LexSession.ready && segShopOn ? `<button aria-label="Taller" ${tracking ? 'aria-current="page"' : ""} onclick="segGo()">${trackIcon}<span>Taller</span></button>` : ""}<button aria-label="Inventario" ${inv.active ? 'aria-current="page"' : ""} onclick="invGo(true)">${stockIcon}<span>Inventario</span></button></div><div class="portal-account"><span class="portal-avatar" aria-hidden="true">${esc(userName.trim().slice(0,1).toUpperCase())}</span><div><b>${esc(userName)}</b><small>${LexStore.mode === "local" ? "Vista de prueba" : esc(role)}</small></div></div>`;
}
function invGo(active) {
  if (inv.busy || inv.photoBusy) return;
  if (invDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?")) return;
  if (!segLeave()) return;
  inv.draft = null; inv.active = active;
  if (active) invRender(); else { cz.view = "home"; cz.id = null; czRender(); }
  invNavigation();
}
const invQuoteRender = czRender;
czRender = function () { invQuoteRender(); invNavigation(); };
const invBaseRender = render;
render = function () {
  if (inv.active) { if (!inv.draft && !inv.busy) invRender(); }
  else invBaseRender();
};
const invBaseGo = go;
go = function (destination) { if (destination === "inventario") return invGo(true); inv.active = false; invBaseGo(); invNavigation(); };
function invRender() {
  invNavigation();
  document.getElementById("page").innerHTML = `<section class="inv"><div class="inv-head"><div><h1>Inventario</h1><p>Existencias del almacén · ${db.inventory.length} productos${LexStore.mode === "local" ? " · Prueba local en este navegador" : ""}</p></div>${invCanEdit() ? '<div class="seg-headbuttons"><button class="button outline" onclick="compraGo()">Registrar compra</button><button class="button" onclick="invEdit(-1)">Registrar producto</button></div>' : ""}</div><div class="inv-tools"><input id="inv-search" aria-label="Buscar inventario" placeholder="Buscar por nombre, código, marca, camión, zona o factura" value="${esc(inv.search)}" oninput="inv.search=this.value;invList()"></div><div id="inv-list"></div></section>`;
  invList();
}
function invList() {
  const query = inv.search.trim().toLocaleLowerCase("es");
  const rows = db.inventory.map((p, index) => ({ p, index })).filter(({ p }) => !query || [p.name, p.code, p.brand, p.vehicle, p.description, p.location, ...LexInventory.locations(p).map(invPlace), ...(p.movements || []).map(m => m.note || "")].join(" ").toLocaleLowerCase("es").includes(query));
  const card = ({ p, index }) => `<article class="inv-card"><button onclick="invEdit(${index})" aria-label="Ver ${esc(p.name)}">${p.imagePath ? `<img class="inv-image" data-inv-image="${esc(p.imagePath)}" alt="${esc(p.name)}" loading="lazy">` : '<div class="inv-image inv-placeholder">Sin fotografía</div>'}<div class="inv-card-body"><span class="inv-count ${invStock(p) ? "" : "inv-zero"}">${invStock(p) ? `${invStock(p)} disponibles` : "Agotado"}</span><h2>${esc(p.name)}</h2><p>${esc([String(p.name).toLocaleLowerCase("es").includes(String(p.category || "").toLocaleLowerCase("es")) ? "" : p.category, p.brand, p.vehicle].filter(Boolean).join(" · "))}</p><p>${esc(p.code)}</p><p>${esc(LexInventory.locations(p).filter(x => x.quantity).map(x => `${invPlace(x)}: ${x.quantity}`).join(" / ") || "Sin existencias")}</p></div></button>${invCanEdit() ? `<div class="inv-step"><button onclick="invStep('${esc(p.code)}',1)" aria-label="Aumentar ${esc(p.name)}" title="Aumentar 1">▲</button><button onclick="invStep('${esc(p.code)}',-1)" aria-label="Restar ${esc(p.name)}" title="Restar 1" ${invStock(p) ? "" : "disabled"}>▼</button></div>` : ""}</article>`;
  // Los insumos van como relación simple: cantidad, nombre y su detalle, sin tarjetas.
  const supply = ({ p, index }) => `<button class="inv-supply" onclick="invEdit(${index})"><span class="inv-count ${p.stock ? "" : "inv-zero"}">${p.stock || ((p.description || "").includes("por confirmar") ? "¿?" : 0)}</span><b>${esc(p.name)}</b><small>${esc((p.description || "").split(". ").slice(0, 2).join(" · "))}</small></button>`;
  const names = { Radiador: "Radiadores", Intercooler: "Intercoolers", Tina: "Tinas", Insumo: "Insumos", Otro: "Otros" };
  const order = [...new Set(["Radiador", "Intercooler", "Tina", ...db.inventory.map(p => p.category).filter(x => x && x !== "Insumo").sort((a, b) => a.localeCompare(b, "es")), "Insumo"])];
  const ordered = (category, inside) => inside.sort((a, b) => category === "Insumo" ? a.p.code.localeCompare(b.p.code, "es") : a.p.name.localeCompare(b.p.name, "es") || String(a.p.vehicle).localeCompare(String(b.p.vehicle), "es"));
  // El cuerpo de una ventana: tarjetas para las piezas; los insumos, en relación agrupada por su categoría del conteo.
  const body = (category, inside) => {
    if (category !== "Insumo") return `<div class="inv-grid">${inside.map(card).join("")}</div>`;
    const label = ({ p }) => { const t = (p.description || "").split(".")[0].trim(); return t && t.length <= 40 ? t : "Otros insumos"; };
    const groups = [];
    for (const r of inside) { const k = label(r); (groups.find(g => g.k === k) || groups[groups.push({ k, rows: [] }) - 1]).rows.push(r); }
    return groups.map(g => `<h3 class="inv-sub">${esc(g.k)} <small>${g.rows.length}</small></h3><div class="inv-supplies">${g.rows.map(supply).join("")}</div>`).join("");
  };
  let html;
  if (!query && !inv.view) {
    // Portada: una ventana por tipo. La de un tipo nuevo aparece sola con su primer producto.
    html = `<div class="inv-tiles">${order.map(category => {
      const inside = db.inventory.filter(p => (p.category || "Radiador") === category);
      if (!inside.length && !names[category]) return "";
      const units = inside.reduce((n, p) => n + (p.stock || 0), 0);
      return `<button class="inv-tile" onclick="inv.view=${esc(JSON.stringify(category))};invList()"><b>${esc(names[category] || category)}</b><span>${inside.length ? `${inside.length} ${inside.length === 1 ? "producto" : "productos"} · ${units} ${units === 1 ? "unidad" : "unidades"}` : "Aún sin productos"}</span><em>Abrir →</em></button>`;
    }).join("")}</div>`;
  } else if (inv.view) {
    const inside = ordered(inv.view, rows.filter(({ p }) => (p.category || "Radiador") === inv.view));
    html = `<div class="inv-crumb"><button class="button outline" onclick="inv.view='';inv.search='';invRender()">← Tipos</button><h2>${esc(names[inv.view] || inv.view)} <small>${inside.length}</small></h2></div>` +
      (inside.length ? body(inv.view, inside) : `<p>${query ? "Nada coincide con la búsqueda en esta ventana." : "Aún no hay productos de este tipo. Usa «Registrar producto» o «Registrar compra»."}</p>`);
  } else {
    // Búsqueda desde la portada: resultados de todo el almacén, agrupados por tipo.
    html = order.map(category => {
      const inside = ordered(category, rows.filter(({ p }) => (p.category || "Radiador") === category));
      if (!inside.length) return "";
      return `<section class="inv-panel"><h2>${esc(names[category] || category)} <small>${inside.length}</small></h2>${body(category, inside)}</section>`;
    }).join("") || `<p>No hay productos que coincidan. Registra la primera pieza del almacén.</p>`;
  }
  document.getElementById("inv-list").innerHTML = html;
  invLoadImages();
}
/* Aumentar o restar desde la tarjeta (29/12/2026). Varios toques seguidos quedan como un solo movimiento en el historial.
   Si el producto está en varias ubicaciones, o aún no tiene ninguna, se abre su ficha para elegirla. */
const invStock = p => (p.stock || 0) + (inv.steps.get(p.code)?.delta || 0);
function invStep(code, one) {
  if (!invCanEdit() || inv.busy) return;
  const index = db.inventory.findIndex(p => p.code === code), p = db.inventory[index]; if (!p || invStock(p) + one < 0) return;
  const places = LexInventory.locations(p).filter(x => x.zone), used = places.filter(x => x.quantity > 0), options = used.length ? used : places.slice(-1);
  if (options.length !== 1) { const type = one > 0 ? "entrada" : "salida"; invEdit(index); invMovementForm(type); return toast("Elige la ubicación."); }
  const step = inv.steps.get(code) || { delta: 0, place: options[0] }; step.delta += one; clearTimeout(step.timer);
  inv.steps.set(code, step); step.timer = setTimeout(() => invStepSave(code), 900); invList();
}
async function invStepSave(code) {
  const step = inv.steps.get(code); if (!step) return;
  // Una ficha guardándose a la vez espera su turno.
  if (inv.busy) { step.timer = setTimeout(() => invStepSave(code), 300); return; }
  inv.busy = true;
  try {
    await LexStore.flush();
    if (!invCanEdit()) throw Error("Tu usuario no tiene permiso para modificar inventario.");
    const index = db.inventory.findIndex(p => p.code === code), { delta, place } = step;
    if (delta) {
      db.inventory[index] = LexInventory.movement(db.inventory[index], { type: delta > 0 ? "entrada" : "salida", zone: place.zone, level: place.level, quantity: Math.abs(delta), reason: "Ajuste desde la tarjeta" }, invActor());
      inv.steps.delete(code);
      if (!LexStore.save(db)) throw Error("No se pudo guardar el producto.");
      await LexStore.flush(); toast(delta > 0 ? `Entrada de ${delta} guardada` : `Salida de ${-delta} guardada`);
    }
  } catch (error) { toast("No se guardó el movimiento: " + error.message); }
  finally { inv.steps.delete(code); inv.busy = false; if (inv.active && !inv.draft && document.getElementById("inv-list")) invList(); }
}
window.addEventListener("beforeunload", e => { if (inv.steps.size) { e.preventDefault(); e.returnValue = ""; } });
function invField(label, key, value, extra = "") { return `<label>${label}<input id="inv-${key}" value="${esc(value ?? "")}" ${extra}></label>`; }
function invEdit(index) {
  inv.original = index < 0 ? null : structuredClone(db.inventory[index]);
  inv.draft = inv.original ? structuredClone(inv.original) : { code: "", name: "", category: "Radiador", brand: "", vehicle: "", description: "", stock: 0, price: 0, minimum: 0, locations: [], movements: [] };
  inv.file = null; if (inv.preview) URL.revokeObjectURL(inv.preview); inv.preview = "";
  const p = inv.draft, editable = invCanEdit();
  document.getElementById("page").innerHTML = `<section class="inv"><div class="inv-head"><h1>${inv.original ? "Ficha de producto" : "Registrar producto"}</h1><button class="button outline" onclick="invGo(true)">Volver al inventario</button></div><form class="inv-form" onsubmit="event.preventDefault();invSave(this)"><fieldset ${!editable ? "disabled" : ""} style="border:0;padding:0;margin:0"><div id="inv-photo-preview">${p.imagePath ? `<img class="inv-photo" data-inv-image="${esc(p.imagePath)}" alt="Foto del producto">` : ""}</div>${editable ? '<div class="inv-fields"><label>Tomar foto<input type="file" accept="image/*" capture="environment" onchange="invPhoto(this)"></label><label>Elegir foto de galería<input type="file" accept="image/*" onchange="invPhoto(this)"></label></div>' : ""}<div class="inv-fields">${invField("Título / producto", "name", p.name, 'required maxlength="160"') }<label>Tipo<select id="inv-category">${[...new Set(["Radiador", "Intercooler", "Tina", p.category])].filter(Boolean).map(x => `<option ${p.category === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>${invField("Código (opcional; se genera si falta)", "code", p.code, `${inv.original ? "readonly" : ""} maxlength="80"`)}${invField("Marca", "brand", p.brand, 'maxlength="100"')}${invField("Camión / modelo compatible", "vehicle", p.vehicle, 'maxlength="160"')}</div><label>Descripción breve<textarea id="inv-description" maxlength="2000">${esc(p.description || "")}</textarea></label>${!inv.original ? `<div class="inv-fields">${invField("Cantidad inicial", "quantity", 1, 'type="number" min="1" step="1" required')}${invField("Zona", "zone", "", 'placeholder="A, B, C…" maxlength="40" required')}${invField("Nivel", "level", 1, 'type="number" min="1" step="1" required')}</div>` : ""}${editable ? '<div class="inv-actions"><button class="button" id="inv-save">Guardar producto</button></div>' : ""}</fieldset><p id="inv-error" class="inv-error" role="alert"></p></form>${inv.original ? `<h2>${p.stock} unidades disponibles</h2><div class="inv-locations">${LexInventory.locations(p).map(x => `<span>${esc(invPlace(x))}: <b>${x.quantity}</b></span>`).join("")}</div>${editable ? '<div class="inv-actions"><button class="button" onclick="invMovementForm(\'entrada\')">Registrar entrada</button><button class="button outline" onclick="invMovementForm(\'salida\')">Registrar salida / venta</button></div><div id="inv-movement"></div>' : ""}<h2>Movimientos</h2><ol class="inv-history">${[...(p.movements || [])].reverse().map(m => `<li><b>${m.delta > 0 ? "+" : ""}${m.delta}</b> · ${esc(m.note || m.type || "Registro")}<br>${esc(m.zone ? invPlace(m) : "") } · ${esc(new Date(m.at).toLocaleString("es-PE", { timeZone: "America/Lima" }))} · ${esc(m.who || "Registro anterior")}${m.invoice ? `<span class="inv-doc"><img data-inv-image="${esc(m.invoice)}" alt="Comprobante de la compra" loading="lazy" title="Abrir el comprobante" onclick="window.open(this.src)"></span>` : ""}</li>`).join("") || "<li>Sin movimientos registrados.</li>"}</ol>` : ""}</section>`;
  invLoadImages();
}
function invMovementForm(type) {
  if (!invCanEdit() || inv.busy) return;
  const rows = LexInventory.locations(inv.original).filter(x => x.quantity > 0);
  document.getElementById("inv-movement").innerHTML = `<form class="inv-form" onsubmit="event.preventDefault();invMove('${type}',this)"><h2>${type === "entrada" ? "Entrada de existencias" : "Salida de existencias"}</h2><div class="inv-fields">${invField("Cantidad", "move-quantity", 1, 'type="number" min="1" step="1" required')}${type === "entrada" ? invField("Zona", "move-zone", "", 'required maxlength="40"') + invField("Nivel", "move-level", 1, 'type="number" min="1" step="1" required') : `<label>Ubicación de salida<select id="inv-move-place" required>${rows.map((x, i) => `<option value="${i}">${esc(invPlace(x))} (${x.quantity} disponibles)</option>`).join("")}</select></label>`}${invField("Motivo", "move-reason", type === "salida" ? "Venta" : "Ingreso de mercadería", 'required maxlength="300"')}</div><button class="button" ${!rows.length && type === "salida" ? "disabled" : ""}>Guardar ${type}</button><p class="inv-error" role="alert"></p></form>`;
}
function invCheckCurrent() {
  if (!invCanEdit()) throw Error("Tu usuario no tiene permiso para modificar inventario.");
  if (LexStore.failed) throw Error("Hay cambios sin sincronizar. Revisa la conexión antes de continuar.");
  if (inv.original && JSON.stringify(db.inventory.find(p => p.code === inv.original.code)) !== JSON.stringify(inv.original)) throw Error("Otro usuario actualizó este producto. Vuelve al inventario y abre la ficha para ver las existencias actuales.");
}
async function invPersist(product) {
  invCheckCurrent();
  if (!inv.original && db.inventory.some(p => p.code.toUpperCase() === product.code.toUpperCase())) throw Error("Ese código ya existe. Abre su ficha para registrar una entrada.");
  const index = inv.original ? db.inventory.findIndex(p => p.code === inv.original.code) : -1;
  if (index < 0) db.inventory.push(product); else db.inventory[index] = product;
  if (!LexStore.save(db)) throw Error("No se pudo guardar el producto.");
  await LexStore.flush();
  inv.draft = null; inv.original = null; inv.busy = false; inv.view = product.category || "Radiador"; invRender();
  toast(LexStore.mode === "local" ? "Guardado en este navegador de prueba" : "Inventario sincronizado");
}
async function invSave(form) {
  if (inv.busy || inv.photoBusy) return;
  inv.busy = true; const button = form.querySelector("#inv-save"); button.disabled = true;
  try {
    await LexStore.flush(); invCheckCurrent();
    const value = k => document.getElementById("inv-" + k).value.trim();
    let p = { ...inv.draft, name: value("name"), code: value("code") || "INV-" + crypto.randomUUID().slice(0, 8).toUpperCase(), category: value("category"), brand: value("brand"), vehicle: value("vehicle"), description: value("description") };
    if (!p.name) throw Error("Escribe el título del producto.");
    if (!inv.original && db.inventory.some(x => x.code.toUpperCase() === p.code.toUpperCase())) throw Error("Ese código ya existe. Abre su ficha para registrar una entrada.");
    if (!inv.original) p = LexInventory.movement(p, { type: "entrada", quantity: value("quantity"), zone: value("zone"), level: value("level"), reason: "Conteo inicial" }, invActor());
    if (inv.file) p.imagePath = await invSavePhoto(inv.file);
    await invPersist(p);
  } catch (error) { form.querySelector("#inv-error").textContent = error.message; }
  finally { inv.busy = false; button.disabled = false; }
}
async function invMove(type, form) {
  if (inv.busy || inv.photoBusy) return;
  inv.busy = true; const button = form.querySelector("button"); button.disabled = true;
  try {
    await LexStore.flush(); invCheckCurrent();
    const value = k => document.getElementById("inv-move-" + k).value.trim();
    const place = type === "entrada" ? { zone: value("zone"), level: value("level") } : LexInventory.locations(inv.original).filter(x => x.quantity > 0)[Number(value("place"))];
    if (!place) throw Error("Selecciona una ubicación con existencias.");
    // Mantener los cambios de descripción y foto pendientes hasta que se guarden explícitamente.
    const fields = ["name", "category", "brand", "vehicle", "description"];
    if (inv.file || fields.some(k => document.getElementById("inv-" + k).value !== String(inv.original[k] || ""))) throw Error("Guarda primero los cambios de la ficha antes de registrar un movimiento.");
    await invPersist(LexInventory.movement(inv.original, { type, ...place, quantity: value("quantity"), reason: value("reason") }, invActor()));
  } catch (error) { form.querySelector(".inv-error").textContent = error.message; }
  finally { inv.busy = false; button.disabled = false; }
}
/* Reduce una foto para guardarla en Firestore. La usan el inventario y los informes. */
async function invReduce(file) {
  if (!file.type.startsWith("image/")) throw Error("Selecciona una imagen.");
  if (file.size > 30 * 1024 * 1024) throw Error("La imagen supera los 30 MB. Selecciona una foto más pequeña.");
  const bitmap = await createImageBitmap(file), scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  // Las fotos van en Firestore: se busca no pasar de 150 KB y las reglas rechazan más de 400 KB.
  let blob;
  for (const quality of [.8, .65, .5, .35]) {
    blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size <= 150000) break;
  }
  if (!blob || blob.size > 400000) throw Error("No se pudo preparar la foto. Prueba con otra imagen.");
  return blob;
}
async function invPhoto(input) {
  const file = input.files[0]; if (!file || inv.busy || inv.photoBusy) return;
  inv.photoBusy = true;
  try {
    const blob = await invReduce(file);
    inv.file = blob; if (inv.preview) URL.revokeObjectURL(inv.preview); inv.preview = URL.createObjectURL(blob);
    document.getElementById("inv-photo-preview").innerHTML = `<img class="inv-photo" src="${inv.preview}" alt="Foto seleccionada">`;
    document.getElementById("inv-error").textContent = "";
  } catch (error) { document.getElementById("inv-error").textContent = "No se cargó la foto: " + error.message; }
  finally { inv.photoBusy = false; }
}
async function invPhotoDB(action, id, blob) {
  const database = await new Promise((resolve, reject) => { const r = indexedDB.open("lexsan-inventario-fotos", 1); r.onupgradeneeded = () => r.result.createObjectStore("images"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  try { return await new Promise((resolve, reject) => { const tx = database.transaction("images", action === "put" ? "readwrite" : "readonly"), store = tx.objectStore("images"), request = action === "put" ? store.put(blob, id) : store.get(id); tx.oncomplete = () => resolve(request.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || Error("No se pudo guardar la foto.")); }); }
  finally { database.close(); }
}
async function invSavePhoto(blob) {
  if (LexStore.mode !== "local") return LexStore.adapter.uploadInventoryPhoto(blob);
  const id = "local:" + crypto.randomUUID(); await invPhotoDB("put", id, blob); return id;
}
/* Una foto nunca cambia: se descarga una vez por equipo y luego sale de este navegador. */
async function invPhotoURL(path) {
  let blob = await invPhotoDB("get", path).catch(() => null);
  if (!blob) {
    if (path.startsWith("local:")) throw Error("Foto no disponible");
    blob = await LexStore.adapter.inventoryPhoto(path);
    invPhotoDB("put", path, blob).catch(() => {});
  }
  return URL.createObjectURL(blob);
}
async function invShowImage(image) {
  const path = image.dataset.invImage;
  try {
    if (!inv.urls.has(path)) inv.urls.set(path, invPhotoURL(path));
    image.src = await inv.urls.get(path);
  } catch { inv.urls.delete(path); image.alt = "No se pudo cargar la foto; vuelve a abrir la ficha para reintentar."; }
}
function invLoadImages() {
  inv.watcher?.disconnect();
  inv.watcher = new IntersectionObserver((entries, watcher) => {
    for (const entry of entries) if (entry.isIntersecting) { watcher.unobserve(entry.target); invShowImage(entry.target); }
  }, { rootMargin: "300px" });
  document.querySelectorAll("[data-inv-image]").forEach(image => inv.watcher.observe(image));
}
window.addEventListener("beforeunload", e => { if (invDirty() || inv.busy || inv.photoBusy) { e.preventDefault(); e.returnValue = ""; } });
if (LexSession.ready) invNavigation();
