const { chromium } = require('playwright');
const assert = require('node:assert/strict');
// Datos inventados: la lista real es privada y no va en el repositorio.
const suppliers = [
  { id: 'gases-prueba', name: 'GASES PRUEBA S.R.L.', category: 'Soldadura y gases', phone: '999 888 777', aka: ['GASES PRUEBAS SRL'], buys: [
    { d: '2026-11-02', f: 'F001-0020', a: 'ARGON M3', q: 10, p: 37, s: 'Pagado', m: 'Efectivo' },
    { d: '2026-05-02', f: 'F001-10', a: 'ARGON - M3', q: 10, p: 35, s: 'Por pagar' },
    { d: '2026-05-02', f: 'F001-10', a: 'OXIGENO M3', q: 6, p: 9.5, s: 'Pagado' }] },
  { id: 'quimicos-prueba', name: 'QUIMICOS PRUEBA S.A.C.', category: 'Químicos y pintura', buys: [{ d: '2026-10-01', f: 'F003-1', a: 'THINNER ACRILICO', q: 8, p: 16, s: 'Pagado' }] },
];
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:4173');
    const nav = name => page.locator('.portal-nav').getByRole('button', { name, exact: true });
    await nav('Proveedores').click();
    const load = body => page.locator('input[type=file][accept*=json]').last().setInputFiles({ name: 'proveedores.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(body)) });
    await load({ otro: 1 });
    await page.getByText('Ese archivo no es la lista de proveedores.').waitFor();
    await load({ tipo: 'lexsan-proveedores', suppliers });
    await page.getByText('2 proveedores', { exact: false }).first().waitFor();
    assert.equal(await page.locator('.prov-row').count(), 2);
    assert.equal(await page.locator('.portal-nav [aria-current=page]').count(), 1);

    // Buscar un artículo dice quién lo vende y su último precio.
    await page.locator('#prov-search').fill('argón');
    assert.equal(await page.locator('.prov-row').count(), 1);
    assert.match(await page.locator('.prov-hit').first().innerText(), /ARGON M3 .*37\.00/);
    await page.locator('#prov-search').fill('');
    await page.locator('#prov-categories').getByRole('button', { name: /Químicos/ }).click();
    assert.equal(await page.locator('.prov-row').count(), 1);
    await page.locator('#prov-categories').getByRole('button', { name: /Todos/ }).click();

    // Ficha: total, precios y compras registradas en Inventario, sin repetir la misma factura.
    await page.evaluate(() => db.inventory.push({ code: 'X-1', name: 'ESTAÑO', category: 'Insumo', stock: 3, price: 0, locations: [], movements: [
      { at: '2026-12-01T10:00:00Z', type: 'entrada', delta: 3, supplier: 'Gases Pruebas SRL', ref: 'F001-30', arrived: '2026-12-01' },
      { at: '2026-11-02T10:00:00Z', type: 'entrada', delta: 10, supplier: 'GASES PRUEBA SRL', ref: 'F001-20', arrived: '2026-11-02' }] }));
    await page.locator('.prov-row').filter({ hasText: 'GASES' }).click();
    const text = await page.locator('.prov').innerText();
    assert.match(text, /777\.00 comprados con IGV/);
    assert.match(text, /1 comprobante figura sin pagar/);
    assert.match(text, /ESTAÑO/);
    await page.locator('.prov-history summary').click();
    assert.equal(await page.locator('.prov-history tbody tr').count(), 4);
    assert.equal(await page.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'), 'https://wa.me/51999888777');

    // Editar y conservar al recargar.
    await page.locator('#prov-ruc').fill('20123456789');
    page.once('dialog', d => d.dismiss());
    await nav('Inventario').click();
    assert.equal(await page.locator('#prov-ruc').inputValue(), '20123456789');
    await page.locator('#prov-save').click();
    await page.locator('#prov-list').waitFor();
    await page.reload();
    await nav('Proveedores').click();
    await page.locator('#prov-search').fill('20123456789');
    assert.equal(await page.locator('.prov-row').count(), 1);
    await page.locator('#prov-search').fill('');

    // Alta a mano; un nombre repetido no entra.
    await page.getByRole('button', { name: 'Registrar proveedor', exact: true }).click();
    await page.locator('#prov-name').fill('Quimicos Prueba SAC');
    await page.locator('#prov-save').click();
    await page.getByText('Ese proveedor ya está en la lista.').waitFor();
    await page.locator('#prov-name').fill('<b>NUEVO</b> EIRL');
    await page.locator('#prov-save').click();
    await page.getByText('<b>NUEVO</b> EIRL').waitFor();

    for (const [name, title] of [['Inventario', 'Inventario'], ['Seguimiento', 'Seguimiento'], ['Proveedores', 'Proveedores'], ['Cotizaciones', null]]) {
      await nav(name).click();
      if (title) await page.getByRole('heading', { name: title, exact: true, level: 1 }).waitFor();
      assert.equal(await page.locator('.portal-nav [aria-current=page]').innerText(), name);
    }
    // En el celular no se desborda.
    await page.setViewportSize({ width: 390, height: 844 });
    await nav('Proveedores').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('.prov-row').first().click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS: proveedores con carga inicial, búsqueda por artículo, ficha, alta y navegación.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
