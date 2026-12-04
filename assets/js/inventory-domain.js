/* Reglas del inventario visual; también se ejecutan en las pruebas de Node. */
(function (root) {
  const key = (zone, level) => `${String(zone).trim().toUpperCase()}|${String(level).trim()}`;
  function locations(product) {
    return structuredClone(product.locations || (product.stock ? [{ zone: "", level: "", quantity: product.stock }] : []));
  }
  function movement(product, input, actor) {
    const quantity = Number(input.quantity), zone = String(input.zone || "").trim().toUpperCase(), level = String(input.level || "").trim();
    if (!["entrada", "salida"].includes(input.type) || !Number.isSafeInteger(quantity) || quantity <= 0) throw Error("Ingresa una cantidad entera mayor que cero.");
    if (input.type === "entrada" && (!zone || !/^[1-9]\d*$/.test(level))) throw Error("Indica la zona y un nivel mayor que cero.");
    if (!String(input.reason || "").trim()) throw Error("Indica el motivo del movimiento.");
    const result = structuredClone(product), rows = locations(product);
    let row = rows.find(x => key(x.zone, x.level) === key(zone, level));
    if (!row) { row = { zone, level, quantity: 0 }; rows.push(row); }
    const delta = input.type === "entrada" ? quantity : -quantity;
    if (row.quantity + delta < 0) throw Error("La salida supera las existencias de esa ubicación.");
    row.quantity += delta;
    result.locations = rows;
    result.stock = rows.reduce((sum, x) => sum + x.quantity, 0);
    if (!Number.isSafeInteger(result.stock)) throw Error("La cantidad es demasiado grande.");
    result.movements = [...(product.movements || []), { at: new Date().toISOString(), type: input.type, delta, zone, level, note: String(input.reason).trim(), who: actor.name, uid: actor.uid }];
    result.location = rows.filter(x => x.quantity).map(x => x.zone ? `Zona ${x.zone}, nivel ${x.level}: ${x.quantity}` : `Sin ubicación: ${x.quantity}`).join(" · ");
    return result;
  }
  const api = { locations, movement };
  if (typeof module !== "undefined") module.exports = api;
  else root.LexInventory = api;
})(globalThis);
