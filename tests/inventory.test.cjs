const { test } = require('node:test');
const assert = require('node:assert/strict');
const { movement, locations } = require('../assets/js/inventory-domain.js');
const actor = { name: 'Almacén de prueba', uid: 'test' };
const entry = (p, quantity, zone = 'A', level = '1') => movement(p, { type: 'entrada', quantity, zone, level, reason: 'Conteo' }, actor);
test('suma ubicaciones y descuenta solo de la ubicación elegida sin mutar el original', () => {
  const p = entry(entry({ stock: 0 }, 3), 2, 'B', '4');
  const next = movement(p, { type: 'salida', quantity: 2, zone: 'A', level: '1', reason: 'Venta' }, actor);
  assert.equal(next.stock, 3); assert.equal(p.stock, 5);
  assert.deepEqual(next.locations.map(x => x.quantity), [1, 2]);
  assert.equal(next.movements.at(-1).uid, 'test');
  assert.throws(() => movement(next, { type: 'salida', quantity: 2, zone: 'A', level: '1', reason: 'Venta' }, actor), /supera/);
});
test('rechaza cantidades inválidas y exige zona y nivel para las entradas', () => {
  for (const n of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => entry({ stock: 0 }, n));
  assert.throws(() => entry({ stock: 0 }, 1, '', '1'));
  assert.throws(() => entry({ stock: 0 }, 1, 'A', '0'));
});
test('conserva existencias antiguas y permite agotar y reponer', () => {
  const p = { stock: 5, location: 'Estante anterior' };
  assert.equal(locations(p)[0].quantity, 5);
  const empty = movement(p, { type: 'salida', quantity: 5, zone: '', level: '', reason: 'Venta' }, actor);
  assert.equal(empty.stock, 0);
  assert.equal(entry(empty, 2, 'c', '4').locations.at(-1).zone, 'C');
});
