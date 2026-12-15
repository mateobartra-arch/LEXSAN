const { chromium } = require('playwright');
const assert = require('node:assert/strict');
// Registro de compras: QR de SUNAT (interpretación), líneas, producto nuevo, comprobante guardado y búsqueda por factura. Datos ficticios.
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:4173');
    const nav = name => page.locator('.portal-nav').getByRole('button', { name, exact: true }).click();

    // Interpretación del QR de SUNAT: formato estándar, fecha peruana y texto ajeno.
    assert.deepEqual(await page.evaluate(() => [
      compraQR('20605682406|01|F001|8272|259.32|1700.00|2026-12-03|6|20614867443'),
      compraQR('20557553887|01|F001|13937|366.10|2400.00|12/11/2026|6|20614867443|x'),
      compraQR('https://tienda.example/promo'),
    ]), [
      { ruc: '20605682406', numero: 'F001-8272', fecha: '2026-12-03', total: '1700.00' },
      { ruc: '20557553887', numero: 'F001-13937', fecha: '2026-11-12', total: '2400.00' },
      null,
    ]);

    // Un producto existente para la compra.
    await nav('Inventario');
    await page.getByRole('button', { name: 'Registrar producto' }).click();
    await page.locator('#inv-name').fill('Radiador');
    await page.locator('#inv-vehicle').fill('Kenworth T680');
    await page.locator('#inv-zone').fill('A');
    await page.getByRole('button', { name: 'Guardar producto' }).click();
    await page.locator('.inv-card').first().waitFor();

    // La compra: factura adjunta (sin QR legible), un producto existente y uno nuevo.
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    await page.getByRole('heading', { name: 'Registrar compra' }).waitFor();
    assert.equal(await page.locator('#compra-llegada').inputValue(), await page.evaluate(() => iso()));
    await page.locator('#compra-doc').waitFor({ state: 'attached' });
    const photo = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#333'; x.fillRect(60, 60, 500, 40); return c.toDataURL('image/png').split(',')[1]; });
    await page.locator('input[accept="image/*,.pdf,application/pdf"]').setInputFiles({ name: 'factura.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
    await page.waitForFunction(() => !compra.reading && !!compra.file);
    assert.ok(await page.locator('#compra-doc img').count());
    await page.locator('#compra-proveedor').fill('RADIADORES SALIRROSAS');
    await page.locator('#compra-ruc').fill('20605682406');
    await page.locator('#compra-numero').fill('F001-8272');
    await page.locator('#compra-emision').fill('2026-12-03');

    const row = n => page.locator('.compra-line').nth(n);
    const existing = await row(0).locator('select[id^="compra-producto"] option', { hasText: 'Kenworth T680' }).first().innerText();
    await row(0).locator('select[id^="compra-producto"]').selectOption({ label: existing });
    await row(0).locator('input[id^="compra-cantidad"]').fill('2');
    await row(0).locator('input[id^="compra-codigo"]').fill('H5406');
    await row(0).locator('input[id^="compra-zona"]').fill('A');
    await row(0).locator('input[id^="compra-nivel"]').fill('1');
    await page.getByRole('button', { name: '＋ Agregar otro producto' }).click();
    assert.equal(await page.locator('.compra-line').count(), 2);
    // Lo escrito en la primera línea no se pierde al agregar otra.
    assert.equal(await row(0).locator('input[id^="compra-codigo"]').inputValue(), 'H5406');
    await row(1).locator('input[id^="compra-titulo"]').fill('Panal de intercooler');
    await row(1).locator('select[id^="compra-tipo"]').selectOption('Intercooler');
    await row(1).locator('input[id^="compra-camion"]').fill('Volvo FM 380');
    await row(1).locator('input[id^="compra-zona"]').fill('B');
    await row(1).locator('input[id^="compra-nivel"]').fill('2');
    await page.getByRole('button', { name: 'Guardar compra' }).click();
    await page.locator('.inv-card').first().waitFor();

    // Queda la lista filtrada por la factura: los dos productos de la compra.
    assert.equal(await page.locator('#inv-search').inputValue(), 'F001-8272');
    assert.equal(await page.locator('.inv-card').count(), 2);

    // La ficha dice con qué factura llegó, cuántos y el comprobante se ve.
    await page.getByRole('button', { name: /Ver Radiador$/ }).click();
    await page.getByRole('heading', { name: '3 unidades disponibles' }).waitFor();
    const history = await page.locator('.inv-history').innerText();
    assert.match(history, /\+2 · Compra F001-8272 · RADIADORES SALIRROSAS · cód\. H5406 · llegó \d\d\/\d\d\/\d{4}/);
    await page.waitForFunction(() => { const i = document.querySelector('.inv-doc img'); return i && i.src.startsWith('blob:'); });
    const movement = await page.evaluate(() => db.inventory.find(p => p.name === 'Radiador').movements.at(-1));
    assert.equal(movement.supplier, 'RADIADORES SALIRROSAS'); assert.equal(movement.ref, 'F001-8272'); assert.ok(movement.invoice);
    // El producto nuevo nació con su entrada y el código del proveedor queda en su movimiento.
    const fresh = await page.evaluate(() => db.inventory.find(p => p.name === 'Panal de intercooler'));
    assert.equal(fresh.stock, 1); assert.equal(fresh.category, 'Intercooler'); assert.equal(fresh.movements.length, 1);

    // El proveedor queda recordado por su RUC y salir a medio llenar pide confirmación.
    await page.getByRole('button', { name: 'Volver al inventario' }).click();
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    await page.locator('#compra-ruc').fill('20605682406');
    await page.locator('#compra-ruc').dispatchEvent('change');
    assert.equal(await page.locator('#compra-proveedor').inputValue(), 'RADIADORES SALIRROSAS');
    await page.locator('#compra-numero').fill('F001-9');
    page.once('dialog', d => d.dismiss());
    await nav('Cotizaciones');
    await page.getByRole('heading', { name: 'Registrar compra' }).waitFor();
    page.once('dialog', d => d.accept());
    await nav('Cotizaciones');
    await page.getByRole('heading', { name: 'Nueva cotización' }).waitFor();

    // Lectura con IA simulada: llena el comprobante entero y propone las líneas.
    await page.route('**/ia-prueba', route => route.fulfill({ json: {
      proveedor: 'JULIO TRUCK SAC', ruc: '20601887861', numero: 'F001-109307', fecha: '2026-12-02', guia: 'T001-555',
      lineas: [
        { codigo: 'H5406', descripcion: 'RADIADOR KENWORTH T680 NUEVO', cantidad: 1, tipo: 'Radiador', vehiculo: 'Kenworth T680' },
        { codigo: '3560217SAM', descripcion: 'SOPORTE RADIADOR INTER 9200', cantidad: 2, tipo: 'Otro', vehiculo: 'International 9200' },
      ],
    } }));
    await nav('Inventario');
    await page.evaluate(() => { window.lexsanIA = '/ia-prueba'; });
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    await page.locator('input[accept="image/*,.pdf,application/pdf"]').setInputFiles({ name: 'factura2.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
    await page.waitForFunction(() => document.getElementById('compra-estado').textContent.startsWith('Lectura lista'));
    assert.equal(await page.locator('#compra-proveedor').inputValue(), 'JULIO TRUCK SAC');
    assert.equal(await page.locator('#compra-numero').inputValue(), 'F001-109307');
    assert.equal(await page.locator('#compra-emision').inputValue(), '2026-12-02');
    assert.equal(await page.locator('#compra-guia').inputValue(), 'T001-555');
    assert.equal(await page.locator('.compra-line').count(), 2);
    // La primera línea queda enlazada al radiador existente por el código de compras anteriores.
    const linked = await row(0).locator('select[id^="compra-producto"]').inputValue();
    assert.equal(await page.evaluate(i => db.inventory[Number(i)].name, linked), 'Radiador');
    assert.equal(await row(0).locator('input[id^="compra-codigo"]').inputValue(), 'H5406');
    // La segunda es producto nuevo con título, tipo, camión y cantidad propuestos.
    assert.equal(await row(1).locator('input[id^="compra-titulo"]').inputValue(), 'SOPORTE RADIADOR INTER 9200');
    assert.equal(await row(1).locator('select[id^="compra-tipo"]').inputValue(), 'Otro');
    assert.equal(await row(1).locator('input[id^="compra-camion"]').inputValue(), 'International 9200');
    assert.equal(await row(1).locator('input[id^="compra-cantidad"]').inputValue(), '2');
    await page.evaluate(() => { delete window.lexsanIA; });
    page.once('dialog', d => d.accept());
    await nav('Cotizaciones');
    await page.getByRole('heading', { name: 'Nueva cotización' }).waitFor();

    // En el celular no se desborda.
    await page.setViewportSize({ width: 375, height: 800 });
    await nav('Inventario');
    await page.getByRole('button', { name: 'Registrar compra' }).click();
    await page.getByRole('heading', { name: 'Registrar compra' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS: compras con QR interpretado, líneas, producto nuevo, comprobante y búsqueda por factura.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
