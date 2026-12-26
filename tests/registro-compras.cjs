const { chromium } = require('playwright');
const assert = require('node:assert/strict');
// Datos inventados. El reloj se fija: antes del 01/01/2027 hay ejemplos y práctica; después, solo lo registrado desde ese día.
const row = (values) => { const v = Array(20).fill(''); for (const [i, x] of Object.entries(values)) v[i] = x; return v; };
const records = [
  { id: 'c-alex-3', at: '2027-01-02T15:00:00.000Z', n: 3, b: 'alex', v: row({ 0: '2026-11-02', 1: 'F001-20', 5: 'GASES PRUEBA SRL', 7: 'ARGON M3', 8: 10, 9: 37, 10: 370, 11: 313.559322, 12: 56.440678, 13: 370, 14: 420, 15: 'P.PAGO' }) },
  { id: 'c-alex-4', at: '2027-01-02T15:00:00.000Z', n: 4, b: 'alex', v: row({ 0: '2026-11-02', 1: 'F001-20', 5: 'GASES PRUEBA SRL', 7: 'OXIGENO M3', 8: 5, 9: 10, 10: 50, 11: 42.372881, 12: 7.627119, 13: 50 }) },
  { id: 'c-alex-5', at: '2027-01-02T15:00:00.000Z', n: 5, b: 'alex', v: row({ 0: '2702/2025', 1: 'E001-7', 5: 'FERRETERIA PRUEBA', 7: 'BROCA', 8: 1, 9: 5, 10: 5, 11: 4.237288, 12: .762712, 13: 5, 15: 'CANCELADO ', 16: '30/09/206' }) },
  { id: 'c-lexsan-3', at: '2027-01-02T15:00:00.000Z', n: 3, b: 'lexsan', v: row({ 0: '2026-10-01', 1: 'F003-1', 5: 'QUIMICOS PRUEBA', 7: 'THINNER', 8: 8, 9: 16, 10: 128, 11: 108.474576, 12: 19.525424, 13: 128, 14: 128, 15: 'CANCELADO' }) },
];
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-23T15:00:00Z'));
    await page.goto('http://127.0.0.1:4173');
    const nav = name => page.locator('.portal-nav').getByRole('button', { name, exact: true });
    const tab = name => page.locator('#rc-tabs').getByRole('tab', { name: new RegExp(name) });
    const items = page.locator('#rc-list .seg-item');
    const field = name => page.locator('.rc-form').getByLabel(name, { exact: true });
    // Antes de empezar: ejemplos en las dos pestañas, que no llegan a Proveedores.
    await nav('Compras').click();
    await page.getByText('Desde el 1 de enero de 2027 la lista empieza vacía').waitFor();
    assert.equal(await items.count(), 3); assert.match(await items.first().innerText(), /EJEMPLO[\s\S]*1,350\.00[\s\S]*2,530\.00/);
    await tab('Alex Neyra').click(); assert.equal(await items.count(), 3);
    assert.equal(await page.evaluate(() => provBuys({ name: 'RADIADORES DE EJEMPLO S.A.C.', buys: [] }).length), 0);
    // Un ejemplo editado y una compra de práctica tampoco pasan al 1 de enero.
    await items.first().click(); await field('OBSERVACION').fill('probando'); await page.locator('#rc-save').click(); await page.locator('#rc-list').waitFor();
    assert.match(await items.first().innerText(), /PROBANDO/); assert.equal(await items.count(), 3);
    await page.clock.setFixedTime(new Date('2027-01-05T15:00:00Z')); await page.reload(); await nav('Compras').click();
    await page.getByText('No hay compras con esos filtros.').waitFor();
    assert.equal(await page.locator('.rc-trial').count(), 0);
    await page.evaluate(list => localStorage.setItem('lexsan_compras_local', JSON.stringify([...JSON.parse(localStorage.getItem('lexsan_compras_local')), ...list])), records);
    await page.reload(); await nav('Compras').click(); await page.locator('#rc-list .seg-item').first().waitFor();

    // Las mismas columnas de la hoja, en su orden, y cada RUC en su pestaña.
    const heads = ['FECHA DE EMISION', 'FACTURA', 'GUI R', 'N.CREDITO', 'FACTURA DE TRANSPORTES', 'EMPRESA', 'COD', 'ARTICULO', 'CANT', 'P.UNITARIO', 'SUB TOTAL', '1.18', 'IGV 18%', 'TOTAL', 'IMPORTE TOTAL', 'ESTADO', 'F.PAGO', 'M.PAGO'];
    assert.equal(await items.count(), 1);
    assert.deepEqual(await page.locator('#rc-list thead th').allTextContents(), [...heads, 'NO.OPE', 'OBSERVACION']);
    await tab('Alex Neyra').click();
    assert.deepEqual(await page.locator('#rc-list thead th').allTextContents(), [...heads, 'COD OPERACIÓN', 'OBSERVACION']);
    assert.equal(await items.count(), 3);
    assert.match(await items.first().innerText(), /2702\/2025[\s\S]*30\/09\/206/); // lo mal escrito se conserva
    await page.locator('#rc-due').check(); assert.equal(await items.count(), 1); await page.locator('#rc-due').uncheck();
    await page.locator('#rc-search').fill('oxigeno'); assert.equal(await items.count(), 1); await page.locator('#rc-search').fill('');

    // Pagar una línea paga toda la factura y no toca ningún otro dato.
    await items.filter({ hasText: 'ARGON' }).click();
    await field('ESTADO').fill('CANCELADO'); await field('ESTADO').dispatchEvent('change');
    assert.equal(await field('F.PAGO').inputValue(), await page.evaluate(() => iso()));
    await page.locator('#rc-save').click(); await page.locator('#rc-list').waitFor();
    const after = await page.evaluate(() => ['c-alex-3', 'c-alex-4'].map(id => rc.rows.find(x => x.id === id).v));
    after.forEach((v, n) => { assert.equal(v[15], 'CANCELADO'); assert.deepEqual(v.map((x, i) => i === 15 || i === 16 ? '' : x), records[n].v.map((x, i) => i === 15 || i === 16 ? '' : x)); });

    // Factura leída: elige la pestaña por el RUC del cliente y lleva los precios sin IGV a precio con IGV.
    await page.route('**/ia-prueba', route => route.fulfill({ json: { proveedor: 'JULIO PRUEBA SAC', ruc: '20123456789', numero: 'F001-900', fecha: '2027-01-04', guia: 'T001-5', comprador: '20614867443', total: 236,
      lineas: [{ codigo: 'H1', descripcion: 'Radiador prueba', cantidad: 1, cantidadExacta: 1, precio: 100, importe: 100 }, { codigo: '', descripcion: 'Diesel', cantidad: 4, cantidadExacta: 4.35, precio: 22.9885, importe: 100 }] } }));
    await page.evaluate(() => { window.lexsanIA = '/ia-prueba'; });
    const photo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1200); return c.toDataURL('image/png').split(',')[1]; });
    const attach = async () => { await page.locator('#rc-file').setInputFiles({ name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') }); await page.getByText(/Factura leída/).waitFor(); };
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    assert.ok(await page.getByLabel('Alex Neyra').isChecked());
    await attach();
    assert.ok(await page.getByLabel('LEXSAN Radiadores').isChecked());
    assert.equal(await field('FACTURA').inputValue(), 'F001-900'); assert.equal(await field('GUI R').inputValue(), 'T001-5');
    assert.equal(await field('IMPORTE TOTAL').inputValue(), '236');
    assert.match(await page.locator('#rc-sum').innerText(), /236\.00 con IGV, igual que la factura/);
    // Si algo no cuadra con el total impreso, avisa.
    await page.getByLabel('CANT').first().fill('2');
    assert.match(await page.locator('#rc-sum').innerText(), /suman .*354\.00, pero la factura dice .*236\.00/);
    await page.getByLabel('CANT').first().fill('1');
    await page.locator('#rc-save').click(); await page.locator('#rc-list').waitFor();
    assert.equal(await items.count(), 3);
    const saved = await page.evaluate(() => rc.rows.filter(x => x.ruc).map(x => [x.b, x.n, x.ruc, !!x.doc, ...x.v]));
    assert.deepEqual(saved[0], ['lexsan', 0, '20123456789', true, '2027-01-04', 'F001-900', 'T001-5', '', '', 'JULIO PRUEBA SAC', 'H1', 'RADIADOR PRUEBA', 1, 118, 118, 100, 18, 118, 236, 'P.PAGO', '', '', '', '']);
    assert.equal(saved[1][12], 4.35); assert.equal(saved[1][17], 118); assert.equal(saved[1][18], '');

    // La misma factura otra vez pide confirmación.
    await page.getByRole('button', { name: 'Registrar compra' }).click(); await attach();
    let asked = ''; page.once('dialog', d => { asked = d.message(); d.dismiss(); });
    await page.locator('#rc-save').click(); await page.waitForTimeout(200);
    assert.match(asked, /ya está registrada en LEXSAN Radiadores/);
    // Salir sin guardar también.
    page.once('dialog', d => d.dismiss()); await nav('Inventario').click(); assert.ok(await page.locator('.rc-form').count());
    page.once('dialog', d => d.accept()); await nav('Inventario').click();
    assert.equal(await page.locator('.portal-nav [aria-current=page]').innerText(), 'Inventario');

    // A mano, en la pestaña de Alex; el resultado persiste.
    await nav('Compras').click(); await tab('Alex Neyra').click();
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    await field('EMPRESA').fill('<b>nuevo</b>'); await field('FACTURA').fill('E001-1');
    await page.locator('#rc-save').click(); await page.getByText('Escribe al menos un artículo.').waitFor();
    await page.getByLabel('ARTICULO').fill('tuerca'); await page.getByLabel('CANT').fill('12'); await page.getByLabel('P.UNITARIO').fill('0.2542');
    await page.locator('#rc-save').click(); await page.locator('#rc-list').waitFor();
    await page.reload(); await nav('Compras').click(); await tab('Alex Neyra').click();
    assert.equal(await items.count(), 4); assert.match(await items.first().innerText(), /<B>NUEVO<\/B>[\s\S]*TUERCA[\s\S]*0\.2542[\s\S]*3\.05/);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar Excel' }).click()]);
    assert.match(download.suggestedFilename(), /^Compras Alex Neyra .*\.xlsx$/); if (process.env.RC_XLSX) await download.saveAs(process.env.RC_XLSX);

    // Proveedores ve la compra nueva con su precio.
    assert.equal(await page.evaluate(() => provBuys({ name: 'Julio Prueba S.A.C.', buys: [] }).find(b => b.a === 'RADIADOR PRUEBA').p), 118);
    // En el celular no se desborda.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS: compras por RUC con ejemplos hasta enero, lectura de factura, pago por factura, duplicados y Excel.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
