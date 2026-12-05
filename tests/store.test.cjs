const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function setup() {
  const context = { window: { LEXSAN_CONFIG: { mode: 'firebase' }, addEventListener() {} }, document: { getElementById() {} }, toast() {}, setTimeout, clearTimeout, db: { tickets: [{ id: 1, value: 'primero' }] } };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('assets/js/store.js', 'utf8'), context);
  return { context, store: context.window.LexStore };
}
test('los cambios durante un guardado lento se guardan en una segunda escritura', async () => {
  const { context, store } = setup(); const snapshots = []; let release;
  store.adapter = { commit: async data => { snapshots.push(data); if (snapshots.length === 1) await new Promise(r => { release = r; }); } };
  store.save(context.db); const flight = store.flush();
  context.db.tickets[0].value = 'segundo'; store.save(context.db);
  release(); await flight;
  assert.deepEqual(snapshots.map(s => s.tickets[0].value), ['primero', 'segundo']);
  assert.equal(JSON.parse(store.committed).tickets[0].value, 'segundo');
  assert.equal(store.pending, false);
});
test('un rechazo de la nube conserva el último guardado y bloquea más escrituras', async () => {
  const { context, store } = setup(); store.committed = 'último guardado';
  store.adapter = { commit: async () => { throw Error('Conflicto de revisión'); } };
  store.save(context.db); await assert.rejects(store.flush(), /Conflicto/);
  assert.equal(store.failed, true);
  assert.equal(store.committed, 'último guardado');
  assert.equal(store.save(context.db), false);
  await assert.rejects(store.flush(), /sin guardar/);
});
