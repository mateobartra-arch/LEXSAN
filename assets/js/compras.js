/* Registro de compras del inventario: se adjunta la factura (foto o PDF), se lee el QR de SUNAT
   (RUC, serie-número, fecha de emisión y total; el QR no trae los productos), se previsualizan las
   entradas y se guardan como movimientos con el código del proveedor y la fecha de llegada.
   Así, ante un reclamo, la ficha del producto dice con qué factura y qué día llegó, con el comprobante a la vista. */
const compra = { active: false, busy: false, reading: false, file: null, preview: "", qr: "", lines: [], seq: 0 };
const compraSuppliersKey = "lexsan_proveedores";
const compraSuppliers = () => { try { return JSON.parse(localStorage.getItem(compraSuppliersKey) || "{}"); } catch { return {}; } };

function compraGo() {
  if (!invCanEdit()) return;
  compra.active = true; compra.file = null; compra.qr = ""; compra.lines = [{ id: ++compra.seq }];
  if (compra.preview) URL.revokeObjectURL(compra.preview); compra.preview = "";
  compraRender(); window.scrollTo(0, 0);
}
const compraDirty = () => compra.active && !!(compra.file || document.getElementById("compra-numero")?.value.trim() || compra.lines.some(l => compraLine(l.id, "cantidad")?.value > 1 || compraLine(l.id, "producto")?.value));
function compraLeave() {
  if (!compra.active) return true;
  if (compra.busy || (compraDirty() && !confirm("¿Salir sin guardar la compra?"))) return false;
  compra.active = false; return true;
}
function compraClose() { if (compraLeave()) invRender(); }

function compraRender() {
  invNavigation();
  const suppliers = compraSuppliers();
  document.getElementById("page").innerHTML = `<section class="inv compra"><div class="inv-head"><div><h1>Registrar compra</h1><p>Adjunta la factura: el portal lee su QR de SUNAT. Luego confirma qué productos llegaron.</p></div><button class="button outline" onclick="compraClose()">Volver</button></div>
  <form class="inv-form" autocomplete="off" onsubmit="event.preventDefault();compraSave()">
    <h2 class="compra-sub">1 · Comprobante</h2>
    <div class="inv-fields"><label>Tomar foto de la factura<input type="file" accept="image/*" capture="environment" onchange="compraRead(this)"></label><label>Elegir foto o PDF<input type="file" accept="image/*,.pdf,application/pdf" onchange="compraRead(this)"></label></div>
    <p id="compra-estado" role="status"></p><div id="compra-doc">${compra.preview ? `<img src="${compra.preview}" alt="Comprobante">` : ""}</div>
    <div class="inv-fields">
      <label>Proveedor<input id="compra-proveedor" required maxlength="120" list="compra-proveedores" placeholder="RADIADORES SALIRROSAS"><datalist id="compra-proveedores">${Object.values(suppliers).map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist></label>
      <label>RUC del proveedor<input id="compra-ruc" inputmode="numeric" maxlength="11" onchange="compraSupplierName()"></label>
      <label>N° de factura o boleta<input id="compra-numero" required maxlength="20" placeholder="F001-8272"></label>
      <label>Fecha de emisión<input type="date" id="compra-emision"></label>
      <label>Fecha en que llegó<input type="date" id="compra-llegada" required value="${iso()}"></label>
      <label>N° de guía de remisión (opcional)<input id="compra-guia" maxlength="30"></label>
    </div>
    <h2 class="compra-sub">2 · Productos que llegaron</h2><div id="compra-lines"></div>
    <button type="button" class="button outline" onclick="compraAdd()">＋ Agregar otro producto</button>
    <div class="inv-actions"><button class="button" id="compra-save">Guardar compra</button></div>
    <p id="compra-error" class="inv-error" role="alert"></p>
  </form></section>`;
  compraLines();
}
function compraAdd() { compra.lines.push({ id: ++compra.seq }); compraLines(); }
function compraDrop(id) { compra.lines = compra.lines.filter(l => l.id !== id); if (!compra.lines.length) compra.lines = [{ id: ++compra.seq }]; compraLines(); }
const compraLine = (id, field) => document.getElementById(`compra-${field}-${id}`);
/* Redibuja las líneas conservando lo escrito. */
function compraLines() {
  const kept = compra.lines.map(l => ({ ...l, ...Object.fromEntries(["producto", "titulo", "tipo", "marca", "camion", "cantidad", "codigo", "zona", "nivel"].map(f => [f, compraLine(l.id, f)?.value]).filter(([, v]) => v !== undefined)) }));
  const products = db.inventory.map((p, i) => ({ p, i })).sort((a, b) => a.p.name.localeCompare(b.p.name, "es") || String(a.p.vehicle).localeCompare(String(b.p.vehicle), "es"));
  const zones = [...new Set(db.inventory.flatMap(p => LexInventory.locations(p).map(x => x.zone)))].filter(Boolean);
  const types = [...new Set(["Radiador", "Intercooler", "Tina", "Insumo", "Otro", ...db.inventory.map(p => p.category)])].filter(Boolean);
  document.getElementById("compra-lines").innerHTML = kept.map(l => `<fieldset class="compra-line" id="compra-row-${l.id}"><div class="inv-fields">
    <label class="compra-which">Producto<select id="compra-producto-${l.id}" onchange="compraLines()"><option value="">— Producto nuevo (no está en el inventario) —</option>${products.map(({ p, i }) => `<option value="${i}" ${l.producto === String(i) ? "selected" : ""}>${esc([p.name, p.vehicle || p.brand].filter(Boolean).join(" · "))} (${esc(p.code)})</option>`).join("")}</select></label>
    ${l.producto ? "" : `<label>Título del producto nuevo<input id="compra-titulo-${l.id}" maxlength="160" placeholder="Radiador" value="${esc(l.titulo || "")}"></label><label>Tipo<select id="compra-tipo-${l.id}">${types.map(t => `<option ${l.tipo === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label>Marca<input id="compra-marca-${l.id}" maxlength="100" value="${esc(l.marca || "")}"></label><label>Camión / modelo compatible<input id="compra-camion-${l.id}" maxlength="160" value="${esc(l.camion || "")}"></label>`}
    <label>Cantidad<input id="compra-cantidad-${l.id}" type="number" min="1" step="1" required value="${esc(l.cantidad || "1")}"></label>
    <label>Código en la factura<input id="compra-codigo-${l.id}" maxlength="60" placeholder="H5406" value="${esc(l.codigo || "")}"></label>
    <label>Zona donde se guardó<input id="compra-zona-${l.id}" required maxlength="40" list="compra-zonas" placeholder="A, B, Insumos…" value="${esc(l.zona || "")}"></label>
    <label>Nivel<input id="compra-nivel-${l.id}" type="number" min="1" step="1" required value="${esc(l.nivel || "1")}"></label>
  </div>${kept.length > 1 ? `<button type="button" class="cz-x" aria-label="Quitar este producto" onclick="compraDrop(${l.id})">✕</button>` : ""}</fieldset>`).join("") + `<datalist id="compra-zonas">${zones.map(z => `<option value="${esc(z)}"></option>`).join("")}</datalist>`;
}
function compraSupplierName() {
  const ruc = document.getElementById("compra-ruc").value.trim(), name = compraSuppliers()[ruc], box = document.getElementById("compra-proveedor");
  if (name && !box.value.trim()) box.value = name;
}

/* ---------- Lectura del comprobante ---------- */
async function compraRead(input) {
  const file = input.files && input.files[0]; input.value = ""; if (!file || compra.reading) return;
  const estado = document.getElementById("compra-estado"); compra.reading = true;
  try {
    estado.textContent = "Leyendo el comprobante…";
    const canvas = await compraCanvas(file);
    if (compra.preview) URL.revokeObjectURL(compra.preview);
    compra.file = await compraShrink(canvas);
    compra.preview = URL.createObjectURL(compra.file);
    document.getElementById("compra-doc").innerHTML = `<img src="${compra.preview}" alt="Comprobante">`;
    const data = compraQR(await compraDecode(canvas) || "");
    const set = (id, value) => { const box = document.getElementById(id); if (box && value && !box.value.trim()) box.value = value; };
    if (data) { set("compra-ruc", data.ruc); set("compra-numero", data.numero); set("compra-emision", data.fecha); compraSupplierName(); }
    estado.textContent = data ? `QR de SUNAT leído: ${data.numero || "comprobante"} del RUC ${data.ruc}${data.total ? " por S/ " + data.total : ""}. Revisa y completa los productos.`
      : "No se pudo leer el QR (foto borrosa o sin QR). Completa los datos a mano; el comprobante igual queda guardado.";
    await compraIA(set, estado);
  } catch (error) { console.error(error); estado.textContent = error.message || "No se pudo leer el archivo."; }
  finally { compra.reading = false; }
}
/* La primera página del PDF o la foto, como lienzo (hasta 2200 px para que el QR se distinga). */
async function compraCanvas(file) {
  const draw = (w, h, paint) => { const c = document.createElement("canvas"), scale = Math.min(1, 2600 / Math.max(w, h)); c.width = Math.round(w * scale); c.height = Math.round(h * scale); paint(c.getContext("2d"), scale); return c; };
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
    const lib = await import("../vendor/pdfjs/pdf.mjs");
    lib.GlobalWorkerOptions.workerSrc = "assets/vendor/pdfjs/pdf.worker.mjs";
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const page = await pdf.getPage(1), natural = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, 2600 / Math.max(natural.width, natural.height)) });
    const canvas = document.createElement("canvas"); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    return canvas;
  }
  if (!file.type.startsWith("image/")) throw Error("Adjunta una foto o un PDF.");
  const bitmap = await createImageBitmap(file);
  const canvas = draw(bitmap.width, bitmap.height, (ctx, scale) => ctx.drawImage(bitmap, 0, 0, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)));
  bitmap.close(); return canvas;
}
/* Imagen reducida del comprobante para guardarla junto al movimiento (las reglas aceptan hasta 400 KB). */
async function compraShrink(canvas, side = 1400, limit = 150000) {
  const copy = document.createElement("canvas"), scale = Math.min(1, side / Math.max(canvas.width, canvas.height));
  copy.width = Math.round(canvas.width * scale); copy.height = Math.round(canvas.height * scale);
  copy.getContext("2d").drawImage(canvas, 0, 0, copy.width, copy.height);
  let blob;
  for (const quality of [.75, .6, .45, .3]) {
    blob = await new Promise(resolve => copy.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size <= limit) break;
  }
  if (!blob || blob.size > Math.max(400000, limit)) throw Error("No se pudo preparar la imagen del comprobante.");
  return blob;
}
/* Busca el QR probando varios tamaños. jsQR se carga solo cuando hace falta. */
async function compraDecode(canvas) {
  try {
    await (compra.lib ||= new Promise((ok, bad) => { if (window.jsQR) return ok(); const s = document.createElement("script"); s.src = "assets/vendor/jsqr/jsQR.js"; s.onload = ok; s.onerror = () => bad(Error("sin lector")); document.head.append(s); }));
  } catch { compra.lib = null; return ""; }
  // Cada factura se deja leer a una escala distinta: se prueba una escalera por el lado largo.
  const long = Math.max(canvas.width, canvas.height);
  for (const target of [long, 2100, 1750, 1500, 1250, 1050, 850]) {
    if (target > long) continue;
    const scale = target / long, c = document.createElement("canvas");
    c.width = Math.round(canvas.width * scale); c.height = Math.round(canvas.height * scale);
    const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(canvas, 0, 0, c.width, c.height);
    const image = ctx.getImageData(0, 0, c.width, c.height);
    const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
    if (found?.data) return found.data;
    await new Promise(r => setTimeout(r));
  }
  return "";
}
/* QR de SUNAT: RUC | tipo | serie | número | IGV | total | fecha | … (la fecha puede venir en otra posición o formato). */
function compraQR(text) {
  const parts = String(text).split("|").map(s => s.trim()); if (parts.length < 4 || !/^\d{11}$/.test(parts[0])) return null;
  const date = s => /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s) ? s.split("/").map(n => n.padStart(2, "0")).reverse().join("-") : "";
  const serie = /^[A-Z]{1,2}\d{3}$/i.test(parts[2]) ? parts[2].toUpperCase() : "", numero = /^\d+$/.test(parts[3]) ? String(Number(parts[3])) : "";
  return { ruc: parts[0], numero: serie && numero ? serie + "-" + numero : "", fecha: parts.map(date).find(Boolean) || "", total: /^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(parts[5] || "") ? parts[5].replace(/,/g, "") : "" };
}

/* ---------- Lectura de productos con IA ---------- */
// Dirección del intermediario (worker/LEEME.md). Vacío = lector apagado; el QR y lo manual siguen funcionando.
const compraIAProd = "https://lexsan-ia.mateobartra.workers.dev";
/* Devuelve los datos leídos, o null si el lector está apagado. También lo usa la sección Compras. */
async function compraLeerIA(blob) {
  const url = window.lexsanIA || compraIAProd;
  const token = url && blob ? (window.lexsanIA ? "prueba" : await (LexStore.mode !== "local" && LexStore.adapter?.idToken?.())) : "";
  if (!url || !token) return null;
  const imagen = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = bad; r.readAsDataURL(blob); });
  const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ imagen }) });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(datos.error || "El lector no respondió.");
  return datos;
}
async function compraIA(set, estado) {
  const antes = estado.textContent;
  estado.textContent = "Leyendo los productos con IA…";
  try {
    const datos = await compraLeerIA(compra.file);
    if (!datos) { estado.textContent = antes; return; }
    if (!compra.active) return;
    set("compra-proveedor", datos.proveedor); set("compra-ruc", datos.ruc); set("compra-numero", datos.numero);
    set("compra-emision", datos.fecha); set("compra-guia", datos.guia);
    // Solo propone líneas si aún no se escribió ninguna.
    const first = compra.lines[0] && compra.lines.length === 1;
    const blank = first && !compraLine(compra.lines[0].id, "producto")?.value && !compraLine(compra.lines[0].id, "titulo")?.value.trim() && !compraLine(compra.lines[0].id, "codigo")?.value.trim();
    if (Array.isArray(datos.lineas) && datos.lineas.length && blank) {
      compra.lines = datos.lineas.map(compraSugerir);
      compraLines();
    }
    estado.textContent = `Lectura lista: ${datos.numero || "comprobante"} de ${datos.proveedor || "proveedor sin leer"}, ${datos.lineas?.length || 0} producto(s). Revisa y corrige antes de guardar.`;
  } catch (error) { console.error(error); estado.textContent = `${antes} La IA no pudo leer los productos (${error.message})`.trim(); }
}
/* Para cada línea leída busca el producto en el inventario: primero por el código del proveedor
   (quedó en compras anteriores), luego por camión y tipo cuando hay un solo candidato. */
function compraSugerir(l) {
  const plain = x => String(x || "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const code = plain(l.codigo);
  let index = code ? db.inventory.findIndex(p => plain(p.description).includes(code) || (p.movements || []).some(m => plain(m.note).includes(code))) : -1;
  if (index < 0 && l.vehiculo) {
    const words = plain(l.vehiculo).split(/\s+/).filter(Boolean);
    const near = db.inventory.map((p, i) => ({ i, ok: p.category === l.tipo && words.every(w => plain(`${p.name} ${p.vehicle} ${p.brand}`).includes(w)) })).filter(x => x.ok);
    if (near.length === 1) index = near[0].i;
  }
  return { id: ++compra.seq, producto: index >= 0 ? String(index) : "",
    titulo: l.tipo === "Radiador" ? "Radiador" : l.tipo === "Intercooler" ? "Panal de intercooler" : l.descripcion,
    tipo: l.tipo, camion: l.vehiculo, cantidad: String(l.cantidad || 1), codigo: l.codigo };
}

/* ---------- Guardado ---------- */
async function compraSave() {
  if (compra.busy || inv.busy) return;
  const error = document.getElementById("compra-error"), button = document.getElementById("compra-save");
  error.textContent = ""; compra.busy = true; button.disabled = true;
  try {
    const value = id => document.getElementById(id).value.trim();
    const proveedor = value("compra-proveedor").toUpperCase(), ruc = value("compra-ruc"), numero = value("compra-numero").toUpperCase();
    const llegada = value("compra-llegada"), emision = value("compra-emision"), guia = value("compra-guia").toUpperCase();
    if (!proveedor) throw Error("Escribe el nombre del proveedor.");
    if (!numero) throw Error("Escribe el número de la factura o boleta.");
    if (!llegada) throw Error("Indica la fecha en que llegó la compra.");
    if (ruc && !/^\d{11}$/.test(ruc)) throw Error("El RUC debe tener 11 dígitos.");
    await LexStore.flush();
    // Primero se valida todo; si una línea falla, no se guarda nada.
    const updates = [];
    for (const l of compra.lines) {
      const pick = compraLine(l.id, "producto").value, codigo = compraLine(l.id, "codigo").value.trim().toUpperCase();
      const input = { type: "entrada", quantity: compraLine(l.id, "cantidad").value, zone: compraLine(l.id, "zona").value.trim().toUpperCase(), level: compraLine(l.id, "nivel").value, reason: `Compra ${numero} · ${proveedor}${codigo ? " · cód. " + codigo : ""} · llegó ${czDate(llegada)}${guia ? " · guía " + guia : ""}` };
      let product = pick ? structuredClone(db.inventory[Number(pick)]) : {
        code: "INV-" + crypto.randomUUID().slice(0, 8).toUpperCase(), name: compraLine(l.id, "titulo").value.trim(), category: compraLine(l.id, "tipo").value,
        brand: compraLine(l.id, "marca").value.trim(), vehicle: compraLine(l.id, "camion").value.trim(),
        description: codigo ? "Cód. del proveedor: " + codigo : "", stock: 0, price: 0, minimum: 0, locations: [], movements: [],
      };
      if (pick && !product) throw Error("Un producto elegido ya no existe. Vuelve a elegirlo.");
      if (!product.name) throw Error("Escribe el título del producto nuevo.");
      product = LexInventory.movement(product, input, invActor());
      updates.push({ product, isNew: !pick });
    }
    if (compra.file) {
      const path = await invSavePhoto(compra.file);
      for (const u of updates) Object.assign(u.product.movements.at(-1), { invoice: path, arrived: llegada, supplier: proveedor, ref: numero });
    } else for (const u of updates) Object.assign(u.product.movements.at(-1), { arrived: llegada, supplier: proveedor, ref: numero });
    for (const u of updates) {
      const at = db.inventory.findIndex(p => p.code === u.product.code);
      if (u.isNew && at >= 0) throw Error("El código " + u.product.code + " ya existe.");
      if (u.isNew) db.inventory.push(u.product); else db.inventory[at] = u.product;
    }
    if (!LexStore.save(db)) throw Error("No se pudo guardar la compra.");
    await LexStore.flush();
    if (ruc) { const map = compraSuppliers(); map[ruc] = proveedor; localStorage.setItem(compraSuppliersKey, JSON.stringify(map)); }
    const units = updates.reduce((n, u) => n + u.product.movements.at(-1).delta, 0);
    compra.active = false; compra.file = null; inv.search = numero; inv.view = "";
    toast(`Compra ${numero} registrada: ${units} ${units === 1 ? "unidad" : "unidades"}.`);
    invRender();
  } catch (e) { error.textContent = e.message; }
  finally { compra.busy = false; button.disabled = false; }
}

/* El botón en el inventario, la vuelta a esta pantalla y la salida con confirmación. */
const compraBaseInvRender = invRender;
invRender = function () { if (inv.active && compra.active && !inv.draft) return compraRender(); compraBaseInvRender(); };
const compraBaseInvGo = invGo;
invGo = function (stock) { if (!compraLeave()) return; compraBaseInvGo(stock); };
const compraBaseSegGo = segGo;
segGo = function () { if (!compraLeave()) return; compraBaseSegGo(); };
window.addEventListener("beforeunload", e => { if (compra.busy || compraDirty()) { e.preventDefault(); e.returnValue = ""; } });
