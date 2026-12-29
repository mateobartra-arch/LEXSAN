const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// Hojas de Seguimiento con datos ficticios: separadas por tipo, celdas que se escriben directo y ventas por producto.
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const C = JSON.parse(/const segColumns = (\[.*?\]);/.exec(fs.readFileSync('assets/js/seguimiento.js', 'utf8'))[1]);
    const row = (id, values) => ({ id, v: C.map(c => values[c] ?? '') }), base = { 'FECHA EMISION': '2026-12-05', ESTADO: 'P.PAGO', TOTAL: 118, 'SUBTOTAL SIN IGV': 100 };
    const records = [
      row('i1', { ...base, CUENTA: 'INGRESO', EMPRESA: 'CLIENTE UNO SAC', RUC: '20999999991', DESCRIPCION: 'MANTENIMIENTO DE RADIADOR' }),
      row('i2', { ...base, CUENTA: 'INGRESO', EMPRESA: 'CLIENTE DOS SAC', ESTADO: 'CANCELADO' }),
      row('r1', { ...base, CUENTA: 'INGRESOS-LEXSAN', EMPRESA: 'RACIONALIZACIÓN EMPRESARIAL S.A.', RUC: '20999999992' }),
      row('s1', { ...base, CUENTA: 'SUPERMIX', EMPRESA: 'SUPERMIX S.A.' }),
      row('v1', { ...base, CUENTA: 'VENTA RADIADOR', EMPRESA: 'COMPRADOR SAC', RUC: '20999999993', RECEPCION: 'JUAN PRUEBA', CELULAR: '900000001', COD: '460', DESCRIPCION: 'PANAL DE RADIADOR', 'DATOS ADICIONALES': 'C.REFRIGERNATE: SI | PROVEEDOR: R.Z | COD R.Z.: 2026' }),
      row('v2', { ...base, CUENTA: 'VENTA INTERCOOLER', EMPRESA: 'COMPRADOR SAC', DESCRIPCION: 'PANAL DE INTERCOOLER' }),
      row('v3', { ...base, CUENTA: 'VENTA RADIADOR', EMPRESA: 'OTRO SAC', DESCRIPCION: 'INTERCCOLLRE MACK' }),
    ];
    await page.route('**/seguimiento-local.json', r => r.fulfill({ json: { records } }));
    await page.goto('http://127.0.0.1:4173');
    await page.locator('.portal-nav').getByRole('button', { name: 'Seguimiento', exact: true }).click(); await page.locator('.seg-grid').waitFor();
    const sheet = name => page.locator('#seg-sheets').getByRole('button', { name: new RegExp('^' + name) }).click();
    const pay = key => page.locator('.seg-pay-' + key).click();
    const ids = () => page.locator('.seg-line').evaluateAll(a => a.map(e => e.dataset.id));
    const td = (id, c) => page.locator(`tr[data-id="${id}"] td[data-c="${c}"]`);
    const get = (id, c) => page.evaluate(([id, c]) => segField(seg.all.find(x => x.id === id), c), [id, c]);
    const saved = () => page.waitForFunction(() => !seg.wait.size && !seg.saving.size);

    // Cada hoja por separado; no hay «Todas» que las junte.
    assert.deepEqual(await page.locator('#seg-sheets button').allInnerTexts(), ['Ingresos diarios 2', 'Raciemsa 1', 'Supermix 1', 'Venta radiador 1', 'Venta intercooler 2']);
    assert.deepEqual(await ids(), ['i1']);
    assert.deepEqual(await page.locator('.seg-grid thead th').evaluateAll(a => a.slice(1).map(e => e.textContent)), C);
    await sheet('Raciemsa'); assert.deepEqual(await ids(), ['r1']);
    await sheet('Venta intercooler'); assert.deepEqual((await ids()).sort(), ['v2', 'v3']);
    await sheet('Venta radiador'); assert.deepEqual(await ids(), ['v1']);
    const heads = await page.locator('.seg-grid thead th').allInnerTexts();
    for (const name of ['EMPRESA', 'RUC', 'COMPRADOR', 'CELULAR', 'COD', 'PROVEEDOR']) assert.ok(heads.includes(name), name);
    assert.equal(await td('v1', 'PROVEEDOR').innerText(), 'R.Z');
    await page.screenshot({ path: 'test-results/seg-hoja-venta.png' });

    // El proveedor se escribe dentro de DATOS ADICIONALES sin tocar lo demás, y se busca por él.
    await td('v1', 'PROVEEDOR').click(); await page.keyboard.type('r.s'); await page.keyboard.press('Enter'); await saved();
    assert.equal(await get('v1', 'DATOS ADICIONALES'), 'C.REFRIGERNATE: SI | PROVEEDOR: R.S | COD R.Z.: 2026');
    assert.deepEqual(await page.evaluate(() => [segSupplierText('', 'A'), segSupplierText('X: 1', 'A'), segSupplierText('PROVEEDOR: A | X: 1', ''), segSupplierText('X: 1 | PROVEEDOR: A', '')]), ['PROVEEDOR: A', 'X: 1 | PROVEEDOR: A', 'X: 1', 'X: 1']);
    await page.locator('#seg-co').fill('r.s'); assert.deepEqual(await ids(), ['v1']); await page.locator('#seg-co-x').click();

    // Escribir en la celda: Tab a la derecha, Escape deja como estaba, el total sale solo y nada abre un formulario.
    await sheet('Ingresos diarios');
    await td('i1', 'SUBTOTAL SIN IGV').click(); await page.keyboard.type('200'); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.closest('td').dataset.c), 'PRECIO');
    await page.keyboard.type('9'); await page.keyboard.press('Escape'); await saved();
    assert.deepEqual([await get('i1', 'SUBTOTAL SIN IGV'), await get('i1', 'TOTAL'), await get('i1', 'PRECIO')], [200, 236, '']);
    assert.equal(await page.locator('.seg-form').count(), 0);
    // De P. PAGO a CANCELADO: la fila sigue a la vista y los totales cambian; al volver a filtrar pasa a su lado.
    await td('i1', 'ESTADO').click(); await page.locator('.seg-cell-input').selectOption('CANCELADO'); await saved();
    assert.deepEqual(await ids(), ['i1']); assert.match(await page.locator('.seg-pay-due').innerText(), /0 registros/); assert.match(await page.locator('.seg-pay-paid').innerText(), /CANCELADO[\s\S]*2 registros[\s\S]*354\.00/);
    await pay('due'); assert.deepEqual(await ids(), []); await pay('paid'); assert.deepEqual((await ids()).sort(), ['i1', 'i2']);
    // Si llega un cambio de otro usuario mientras se escribe, no se pierde lo escrito.
    await td('i2', 'PLACA').click(); await page.keyboard.type('abc-123'); await page.evaluate(() => segList());
    assert.equal(await page.locator('.seg-cell-input').inputValue(), 'abc-123'); await page.keyboard.press('Enter'); await saved();
    assert.equal(await get('i2', 'PLACA'), 'ABC-123');
    // Si no se pudo guardar, avisa y la celda vuelve a lo que hay en el registro.
    await page.evaluate(() => { window.realStore = segStore; segStore = async () => { throw Error('sin conexión'); }; });
    await td('i2', 'PLACA').click(); await page.keyboard.type('zzz-999'); await page.keyboard.press('Enter'); await saved();
    assert.match(await page.locator('#toast').textContent(), /No se guardó.*sin conexión/); assert.equal(await td('i2', 'PLACA').innerText(), 'ABC-123');
    await page.evaluate(() => { segStore = realStore; });

    // Una venta con radiador e intercooler sale en dos filas, cada una en su hoja, con su código y su parte del total.
    const quote = await page.evaluate(() => {
      const t = structuredClone(db.tickets.find(t => t.quote?.number)); t.id = 987654; t.serial = ''; delete t.report;
      Object.assign(t.quote, { number: '555-26', czType: 'venta', format: '', pricingMode: 'items', gross: null, grossTarget: 0, discount: 100, date: iso(), customer: { contact: 'Ana Compra', phone: '900000002' }, newClient: { name: 'Compradora Prueba SAC' }, lines: [{ desc: 'Radiador para Volvo', qty: 1, price: 2000, code: 'rad-1' }, { desc: 'Intercooler para Volvo', qty: 2, price: 500, code: 'int-1' }] });
      db.tickets.push(t);
      const g = structuredClone(t); g.id = 987655; Object.assign(g.quote, { number: '556-26', czType: 'general', newClient: { name: 'RACIONALIZACIÓN EMPRESARIAL S.A.' } }); db.tickets.push(g);
      return { total: calc(t), sheets: [...segQuoteSheets(t)], raciemsa: [...segQuoteSheets(g)] };
    });
    assert.deepEqual([quote.sheets, quote.raciemsa], [['radiador', 'intercooler'], ['raciemsa']]);
    await page.getByRole('button', { name: 'Registrar servicio' }).click();
    await page.locator('#seg-quote').fill('556-26'); assert.equal(await page.locator('.seg-quote').count(), 0);
    await page.locator('#seg-types').getByRole('button', { name: /^Raciemsa/ }).click(); assert.equal(await page.locator('.seg-quote').count(), 1);
    await page.locator('#seg-types').getByRole('button', { name: /^Venta radiador/ }).click(); await page.locator('#seg-quote').fill('555-26');
    await page.locator('.seg-quote').first().click(); await page.locator('.seg-fresh').first().waitFor();
    assert.equal(await page.locator('.seg-fresh').count(), 2);
    const rows = await page.evaluate(() => seg.fresh.map(x => ['CUENTA', 'COD', 'CANT', 'EMPRESA', 'RECEPCION', 'CELULAR', 'SUBTOTAL SIN IGV', 'TOTAL'].map(c => segGet(x, c))));
    assert.deepEqual(rows.map(r => r.slice(0, 6)), [['VENTA RADIADOR', 'RAD-1', '1', 'COMPRADORA PRUEBA SAC', 'ANA COMPRA', '900000002'], ['VENTA INTERCOOLER', 'INT-1', '2', 'COMPRADORA PRUEBA SAC', 'ANA COMPRA', '900000002']]);
    assert.ok(Math.abs(rows[0][6] + rows[1][6] - quote.total.base) < .001 && Math.abs(rows[0][7] + rows[1][7] - quote.total.gross) < .001);
    await page.screenshot({ path: 'test-results/seg-hoja-nuevas.png' });
    await page.locator('.seg-fresh').first().getByRole('button', { name: 'Guardar' }).click(); await page.waitForFunction(() => !seg.fresh.length && !seg.busy);
    assert.equal((await ids()).length, 2); await sheet('Venta intercooler'); assert.equal((await ids()).length, 3);
    // Agregar fila y arrepentirse no deja nada.
    const before = await page.evaluate(() => seg.all.length);
    await page.getByRole('button', { name: '+ Agregar fila' }).click(); await page.locator('.seg-fresh').getByRole('button', { name: 'Quitar' }).click();
    assert.deepEqual([await page.locator('.seg-fresh').count(), await page.evaluate(() => seg.all.length)], [0, before]);
    // Celular: la página no se desborda.
    await page.setViewportSize({ width: 375, height: 800 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS: hojas separadas, celdas directas, proveedor, estado de pago y ventas por producto.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
