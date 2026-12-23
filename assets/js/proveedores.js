/* Proveedores: a quién se le compra, qué vende, a qué precio y cómo contactarlo. Solo oficina.
   Cada proveedor es un documento con su lista de compras (buys): d fecha, f comprobante, a artículo,
   q cantidad, p precio unitario con IGV, s estado y m medio de pago, tal como están en la hoja de compras.
   La lista inicial se carga una sola vez desde un archivo privado que nunca va en el repositorio. */
const prov = { active: false, search: "", category: "", draft: null, busy: false, rows: new Map(), revisions: new Map(), loading: null };
const provCategories = ["Radiadores", "Soldadura y gases", "Químicos y pintura", "Ferretería y herramientas", "Hidráulica y mangueras", "Electricidad", "Seguridad y uniformes", "Agua y limpieza", "Transporte y envíos", "Combustible", "Repuestos de vehículos", "Madera y acabados", "Oficina y servicios"];
const provFields = [["name", "Nombre o razón social", 180], ["category", "Qué vende", 60], ["ruc", "RUC", 11], ["phone", "Celular / WhatsApp", 80], ["contact", "Persona de contacto", 120], ["email", "Correo", 120], ["address", "Dirección", 240], ["terms", "Condición de pago", 120], ["account", "Cuenta bancaria", 240], ["notes", "Notas", 1000]];
const provLocalKey = "lexsan_proveedores_local";
const provCount = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const provTotal = x => x.buys.reduce((sum, b) => sum + (b.s === "Devolución" ? 0 : (b.q || 0) * (b.p || 0)), 0);
const provRef = f => String(f || "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/-0+(?=\d)/g, "-");
const provKey = s => segFold(s).replace(/\./g, "").replace(/\b(sac|sa|srl|scrl|eirl)\b/g, "").replace(/[^a-z0-9]/g, "");

/* ---------- Datos ---------- */
function provLoad() {
  return prov.loading ||= (async () => {
    if (LexStore.mode === "local") {
      for (const x of JSON.parse(localStorage.getItem(provLocalKey) || "[]")) prov.rows.set(x.id, x);
    } else await new Promise((resolve, reject) => {
      LexStore.adapter.watchSuppliers(list => {
        for (const { payload, revision } of list) if (revision > (prov.revisions.get(payload.id) || 0)) { prov.rows.set(payload.id, payload); prov.revisions.set(payload.id, revision); }
        resolve();
        if (prov.active && !prov.draft && !prov.busy) provRender();
      }, reject);
    });
  })().catch(error => { prov.loading = null; throw error; });
}
async function provStore(x, revision) {
  if (LexStore.mode === "local") localStorage.setItem(provLocalKey, JSON.stringify([...new Map(prov.rows).set(x.id, x).values()]));
  else prov.revisions.set(x.id, await LexStore.adapter.saveSupplier(x, revision));
  prov.rows.set(x.id, x);
}
/* Compras de la hoja más las registradas en Inventario a nombre del mismo proveedor (sin precio). */
function provBuys(x) {
  const names = new Set([x.name, ...(x.aka || [])].map(provKey)), known = new Set(x.buys.map(b => provRef(b.f)));
  const extra = db.inventory.flatMap(p => (p.movements || []).filter(m => m.supplier && names.has(provKey(m.supplier)) && !known.has(provRef(m.ref))).map(m => ({ d: m.arrived || String(m.at).slice(0, 10), f: m.ref, a: p.name, q: m.delta })));
  return [...x.buys, ...extra].sort((a, b) => (b.d || "").localeCompare(a.d || ""));
}
/* Artículos sin repetir, del más comprado al menos comprado, con su último precio. */
function provArticles(buys) {
  const all = new Map();
  for (const b of buys) {
    const k = segFold(b.a).replace(/[^a-z0-9]/g, ""); let r = all.get(k);
    if (!r) all.set(k, r = { a: b.a, n: 0, d: b.d || "", low: Infinity, high: 0 });
    r.n++; if (b.p) { r.p ??= b.p; r.priced ??= b.d || ""; r.low = Math.min(r.low, b.p); r.high = Math.max(r.high, b.p); }
  }
  return [...all.values()].sort((a, b) => b.n - a.n || b.d.localeCompare(a.d));
}

/* ---------- Lista ---------- */
const provDirty = () => !!prov.draft && !!document.querySelector(".prov-form") && provFields.some(([k]) => document.getElementById("prov-" + k).value !== prov.draft.start[k]);
/* Al pasar a otra sección. Devuelve false si se decide seguir en la ficha. */
function provLeave() {
  if (prov.busy || (provDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return false;
  prov.active = false; prov.draft = null; return true;
}
function provGo() {
  if (!invCanEdit() || inv.busy || inv.photoBusy || prov.busy) return;
  if (prov.active) return provBack();
  if (invDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?")) return;
  if (!segLeave()) return;
  czLeave(); inv.draft = null; inv.active = false; cz.view = "home"; cz.id = null; modal = null; prov.active = true;
  provRender();
}
function provBack() {
  if (prov.busy || (provDirty() && !confirm("¿Salir de la ficha sin guardar los cambios?"))) return;
  prov.draft = null; provRender();
}
async function provRender() {
  invNavigation();
  const page = document.getElementById("page"), shell = html => { page.innerHTML = `<section class="inv prov">${html}</section>`; };
  if (!prov.loading) shell("<h1>Proveedores</h1><p>Cargando proveedores…</p>");
  try { await provLoad(); } catch (error) {
    console.error(error);
    if (prov.active) shell('<h1>Proveedores</h1><p class="inv-error" role="alert">No se pudieron cargar los proveedores. Revisa la conexión.</p><button class="button" onclick="provRender()">Reintentar</button>');
    return;
  }
  if (!prov.active || prov.draft) return;
  if (document.getElementById("prov-list")) return provList();
  shell(`<div class="inv-head"><div><h1>Proveedores</h1><p id="prov-count"></p></div><button class="button" onclick="provEdit()">Registrar proveedor</button></div>
    <div class="seg-filters"><input id="prov-search" aria-label="Buscar proveedor o artículo" placeholder="Busca un proveedor o lo que necesitas comprar: thinner, argón, radiador volvo…" value="${esc(prov.search)}" oninput="prov.search=this.value;provList()"><div class="seg-chips" id="prov-categories"></div></div><div id="prov-list"></div>`);
  provList();
}
function provList() {
  const list = document.getElementById("prov-list"); if (!list) return;
  const words = segFold(prov.search).split(/\s+/).filter(Boolean), has = text => { const t = segFold(text); return words.every(w => t.includes(w)); };
  const all = [...prov.rows.values()].map(x => {
    const buys = provBuys(x), articles = provArticles(buys), byName = has([x.name, x.ruc, x.contact, x.phone, ...(x.aka || [])].join(" "));
    // Al buscar un artículo se muestra ese artículo, del más reciente al más antiguo.
    const hits = words.length ? articles.filter(r => has(r.a)).sort((a, b) => b.d.localeCompare(a.d)) : [];
    return { x, articles, hits, byName, last: buys[0]?.d || "", bills: new Set(buys.map(b => b.f ? provRef(b.f) : b.d + b.a)).size };
  }).filter(r => r.byName || r.hits.length);
  document.getElementById("prov-count").textContent = prov.rows.size ? provCount(prov.rows.size, "proveedor", "proveedores") + (LexStore.mode === "local" ? " · Prueba local en este navegador" : "") : "";
  const names = [...new Set([...provCategories, ...[...prov.rows.values()].map(x => x.category)])].filter(Boolean);
  document.getElementById("prov-categories").innerHTML = [["", "Todos", all.length], ...names.map(c => [c, c, all.filter(r => r.x.category === c).length])].filter(([c, , n]) => !c || n || c === prov.category).map(([c, label, n]) => `<button aria-pressed="${prov.category === c}" onclick="prov.category=${esc(JSON.stringify(c))};provList()">${esc(label)} <small>${n}</small></button>`).join("");
  if (!prov.rows.size) {
    list.innerHTML = '<div class="inv-panel"><h2>Aún no hay proveedores</h2><p>Carga la lista sacada de la hoja de compras (archivo proveedores.json) o registra uno a mano.</p><label class="button">Cargar lista<input type="file" accept=".json,application/json" hidden onchange="provImport(this.files[0])"></label><p id="prov-import" role="status"></p></div>';
    return;
  }
  const rows = all.filter(r => !prov.category || r.x.category === prov.category).sort((a, b) => b.bills - a.bills || a.x.name.localeCompare(b.x.name, "es"));
  list.innerHTML = rows.map(({ x, articles, hits, last, bills }) => {
    const sells = hits.length ? hits.slice(0, 3).map(r => `<span class="prov-hit">${esc(r.a)}${r.p ? ` <b>${czMoney(r.p)}</b>` : ""}</span>`).join("") : esc(articles.slice(0, 3).map(r => r.a).join(" · "));
    return `<button class="prov-row" onclick="provEdit('${esc(x.id)}')"><span><b>${esc(x.name)}</b><small>${esc([x.category, x.phone].filter(Boolean).join(" · "))}</small></span><span class="prov-sells">${sells}</span><span class="prov-last">${last ? czDate(last) : "Sin fecha"}<small>${provCount(bills, "compra", "compras")}</small></span></button>`;
  }).join("") || '<p class="cz-empty">Ningún proveedor coincide con la búsqueda.</p>';
}
/* Carga inicial. Cada proveedor tiene un id fijo: si se corta, se repite y solo sube los que faltan. */
async function provImport(file) {
  if (!file || prov.busy) return;
  const status = document.getElementById("prov-import");
  try {
    const data = JSON.parse(await file.text());
    if (data.tipo !== "lexsan-proveedores" || !Array.isArray(data.suppliers)) throw Error("Ese archivo no es la lista de proveedores.");
    prov.busy = true;
    const missing = data.suppliers.filter(x => !prov.rows.has(x.id)); let done = 0;
    for (const x of missing) { await provStore(x, 0); status.textContent = `Cargando ${++done} de ${missing.length}…`; }
    prov.busy = false; toast(provCount(done, "proveedor cargado", "proveedores cargados")); provRender();
  } catch (error) { status.textContent = error instanceof SyntaxError ? "Ese archivo no es la lista de proveedores." : error.message; }
  finally { prov.busy = false; }
}

/* ---------- Ficha ---------- */
function provEdit(id) {
  const old = id && prov.rows.get(id); if (id && !old) return;
  const x = old || { id: "p" + crypto.randomUUID(), name: "", category: prov.category, buys: [] };
  prov.draft = { x, isNew: !old, revision: prov.revisions.get(x.id) || 0, start: Object.fromEntries(provFields.map(([k]) => [k, x[k] || ""])) };
  const field = ([k, label, max]) => `<label class="${k === "name" || k === "notes" ? "prov-wide" : ""}">${label}${k === "notes" ? `<textarea id="prov-notes" maxlength="${max}">${esc(x.notes || "")}</textarea>` : `<input id="prov-${k}" maxlength="${max}" value="${esc(x[k] || "")}" ${k === "name" ? "required" : k === "category" ? 'list="prov-kinds" autocomplete="off"' : k === "ruc" ? 'inputmode="numeric" pattern="\\d{11}" title="11 dígitos"' : ""}>`}</label>`;
  const buys = provBuys(x), articles = provArticles(buys), mobile = String(x.phone || "").replace(/(\d) (?=\d)/g, "$1").match(/(?:^|\D)(9\d{8})(?!\d)/)?.[1];
  const price = r => r.p ? czMoney(r.p) : "—", unpaid = new Set(x.buys.filter(b => b.s === "Por pagar").map(b => b.f)).size;
  document.getElementById("page").innerHTML = `<section class="inv prov"><div class="inv-head"><div><h1>${old ? esc(x.name) : "Registrar proveedor"}</h1>${buys.length ? `<p>${czMoney(provTotal(x))} comprados con IGV, según la hoja de compras${unpaid ? ` · ${provCount(unpaid, "comprobante figura", "comprobantes figuran")} sin pagar en la hoja` : ""}</p>` : ""}</div><div class="seg-headbuttons">${mobile ? `<a class="button outline" href="https://wa.me/51${mobile}" target="_blank" rel="noopener">WhatsApp</a>` : ""}<button class="button outline" onclick="provBack()">Volver</button></div></div>
    <form class="inv-form prov-form" autocomplete="off" onsubmit="event.preventDefault();provSave()"><div class="inv-fields">${provFields.map(field).join("")}</div><datalist id="prov-kinds">${provCategories.map(c => `<option value="${esc(c)}"></option>`).join("")}</datalist><button class="button" id="prov-save">Guardar</button><p id="prov-error" class="inv-error" role="alert"></p></form>
    ${articles.length ? `<h2>Qué le compramos <small>${articles.length}</small></h2><div class="prov-table" tabindex="0" aria-label="Artículos"><table><thead><tr><th>Artículo</th><th class="num">Último precio</th><th>Fecha</th><th class="num">Rango</th><th class="num">Veces</th></tr></thead><tbody>${articles.map(r => `<tr><td>${esc(r.a)}</td><td class="num"><b>${price(r)}</b></td><td>${r.d ? czDate(r.p ? r.priced || r.d : r.d) : ""}</td><td class="num">${r.high > r.low ? `${czMoney(r.low)} a ${czMoney(r.high)}` : ""}</td><td class="num">${r.n}</td></tr>`).join("")}</tbody></table></div>
    <details class="prov-history"><summary>Todas las compras (${buys.length} líneas)</summary><div class="prov-table" tabindex="0" aria-label="Compras"><table><thead><tr><th>Fecha</th><th>Comprobante</th><th>Artículo</th><th class="num">Cant.</th><th class="num">Precio</th><th>Estado</th><th>Pago</th></tr></thead><tbody>${buys.map(b => `<tr><td>${b.d ? czDate(b.d) : ""}</td><td>${esc(b.f || "")}</td><td>${esc(b.a)}</td><td class="num">${b.q ?? ""}</td><td class="num">${price(b)}</td><td>${esc(b.s || "")}</td><td>${esc(b.m || "")}</td></tr>`).join("")}</tbody></table></div></details>` : ""}</section>`;
  window.scrollTo(0, 0);
}
async function provSave() {
  if (prov.busy) return;
  const { x, isNew, revision } = prov.draft, error = document.getElementById("prov-error"), button = document.getElementById("prov-save");
  error.textContent = "";
  try {
    const next = { ...x };
    for (const [k] of provFields) { const value = document.getElementById("prov-" + k).value.trim(); if (value) next[k] = value; else delete next[k]; }
    if (!next.name) throw Error("Escribe el nombre del proveedor.");
    if ([...prov.rows.values()].some(r => r.id !== x.id && (provKey(r.name) === provKey(next.name) || (next.ruc && r.ruc === next.ruc)))) throw Error("Ese proveedor ya está en la lista.");
    // Conserva el nombre anterior para seguir reconociendo sus compras.
    if (!isNew && next.name !== x.name) next.aka = [...new Set([...(x.aka || []), x.name])];
    prov.busy = true; button.disabled = true;
    await provStore(next, revision);
    prov.draft = null; prov.busy = false;
    toast(LexStore.mode === "local" ? "Guardado en este navegador de prueba" : "Proveedor guardado");
    if (prov.active) provRender();
  } catch (e) { error.textContent = e.message; }
  finally { prov.busy = false; button.disabled = false; }
}

/* ---------- Navegación: se suma a la de Inventario y Seguimiento ---------- */
const provBaseNavigation = invNavigation;
invNavigation = function () {
  provBaseNavigation();
  if (!invCanEdit()) return;
  const links = document.querySelector(".portal-nav-links"), icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/></svg>';
  if (prov.active) {
    links.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const brand = document.querySelector(".cz-brand span"); if (brand) brand.innerHTML = "<b>LEXSAN</b> Proveedores";
  }
  links.classList.add("prov-nav");
  links.insertAdjacentHTML("beforeend", `<button aria-label="Proveedores" ${prov.active ? 'aria-current="page"' : ""} onclick="provGo()">${icon}<span>Proveedores</span></button>`);
};
const provBaseInv = invGo;
invGo = function (active) { if (provLeave()) provBaseInv(active); };
const provBaseSeg = segGo;
segGo = function () { if (provLeave()) provBaseSeg(); };
const provBaseGo = go;
go = function (destination) { if (provLeave()) provBaseGo(destination); };
const provBaseRender = render;
render = function () { if (prov.active) { if (!prov.draft && !prov.busy) provRender(); } else provBaseRender(); };
window.addEventListener("beforeunload", e => { if (provDirty() || prov.busy) { e.preventDefault(); e.returnValue = ""; } });
if (LexSession.ready) invNavigation();
