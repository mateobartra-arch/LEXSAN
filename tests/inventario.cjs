const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', dialog => dialog.accept());
    await page.goto('http://127.0.0.1:4173');
    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar producto', exact: true }).click();
    await page.locator('#inv-name').fill('Intercooler prueba Volvo FH');
    await page.locator('#inv-category').selectOption('Intercooler');
    await page.locator('#inv-brand').fill('Marca de prueba');
    await page.locator('#inv-vehicle').fill('Volvo FH');
    await page.locator('#inv-code').fill('PRUEBA-INV-01');
    await page.locator('#inv-quantity').fill('3');
    await page.locator('#inv-zone').fill('A');
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 30; c.height = 30; c.getContext('2d').fillRect(0, 0, 30, 30); return c.toDataURL().split(',')[1]; });
    await page.getByLabel('Elegir foto de galería').setInputFiles({ name: 'pieza.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForFunction(() => !inv.photoBusy && inv.file);
    await page.getByRole('button', { name: 'Guardar producto', exact: true }).click();
    await page.getByRole('button', { name: 'Ver Intercooler prueba Volvo FH', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar entrada', exact: true }).click();
    await page.locator('#inv-move-quantity').fill('2');
    await page.locator('#inv-move-zone').fill('B');
    await page.locator('#inv-move-level').fill('4');
    await page.getByRole('button', { name: 'Guardar entrada', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    await page.getByLabel('Buscar inventario').fill('Volvo FH');
    assert.equal(await page.locator('.inv-card').count(), 1);
    assert.match(await page.locator('.inv-card').innerText(), /5 disponibles/);
    await page.waitForFunction(() => document.querySelector('.inv-card img')?.naturalWidth > 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Ver Intercooler prueba Volvo FH', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar salida / venta', exact: true }).click();
    await page.locator('#inv-move-quantity').fill('4');
    await page.getByRole('button', { name: 'Guardar salida', exact: true }).click();
    assert.match(await page.locator('#inv-movement .inv-error').innerText(), /supera/);
    await page.locator('#inv-move-quantity').fill('3');
    await page.getByRole('button', { name: 'Guardar salida', exact: true }).click();
    assert.match(await page.locator('.inv-card').innerText(), /2 disponibles/);
    await page.getByRole('button', { name: 'Ver Intercooler prueba Volvo FH', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar salida / venta', exact: true }).click();
    await page.locator('#inv-move-quantity').fill('2');
    await page.getByRole('button', { name: 'Guardar salida', exact: true }).click();
    assert.match(await page.locator('.inv-card').innerText(), /Agotado/);
    // Aumentar y restar desde la tarjeta: varios toques son un solo movimiento. Con dos ubicaciones pide elegir.
    const up = page.getByRole('button', { name: 'Aumentar Intercooler prueba Volvo FH' }), down = page.getByRole('button', { name: 'Restar Intercooler prueba Volvo FH' });
    assert.ok(await down.isDisabled());
    await up.click(); await up.click(); await up.click(); await down.click();
    assert.match(await page.locator('.inv-card').innerText(), /2 disponibles/);
    await page.waitForFunction(() => !inv.steps.size && !inv.busy);
    const step = await page.evaluate(() => { const p = db.inventory.find(p => p.code === 'PRUEBA-INV-01'); return [p.stock, p.movements.at(-1).delta, p.movements.at(-1).zone, p.movements.at(-1).note]; });
    assert.deepEqual([step[0], step[1], step[3]], [2, 2, 'Ajuste desde la tarjeta']);
    await down.click(); await down.click(); await page.waitForFunction(() => !inv.steps.size && !inv.busy); assert.match(await page.locator('.inv-card').innerText(), /Agotado/);
    // Una ficha abierta no puede sobrescribir una actualización de otra sesión.
    await page.getByRole('button', { name: 'Ver Intercooler prueba Volvo FH', exact: true }).click();
    await page.evaluate(() => { db.inventory.find(p => p.code === 'PRUEBA-INV-01').brand = 'Actualizada por otro usuario'; });
    await page.getByRole('button', { name: 'Guardar producto', exact: true }).click();
    assert.match(await page.locator('#inv-error').innerText(), /Otro usuario/);
    await page.getByRole('button', { name: 'Volver al inventario', exact: true }).click();
    await page.getByRole('button', { name: 'Cotizaciones', exact: true }).click();
    assert.equal(await page.getByRole('heading', { name: 'Nueva cotización', exact: true }).count(), 1);
    // Nube simulada: la foto grande se reduce, se sube una vez y se descarga una sola vez por equipo.
    const cloud = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; const x = c.getContext('2d');
      for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 37 % 360} 60% ${20 + i % 60}%)`; x.fillRect(i * 71 % 3000, i * 113 % 4000, 90, 90); }
      const big = await new Promise(r => c.toBlob(r, 'image/jpeg', .95));
      invGo(true); invEdit(-1);
      await invPhoto({ files: [new File([big], 'celular.jpg', { type: 'image/jpeg' })] });
      const reduced = inv.file, bitmap = await createImageBitmap(reduced), photos = new Map(); let downloads = 0;
      LexStore.mode = 'firebase';
      LexStore.adapter = { uploadInventoryPhoto: async b => { photos.set('nube/1', b); return 'nube/1'; }, inventoryPhoto: async p => { downloads++; return photos.get(p); } };
      const path = await invSavePhoto(reduced), shown = [];
      for (let i = 0; i < 2; i++) { inv.urls.clear(); const image = new Image(); image.dataset.invImage = path; await invShowImage(image); await image.decode(); shown.push(image.naturalWidth); await new Promise(r => setTimeout(r, 200)); }
      LexStore.mode = 'local'; LexStore.adapter = null; inv.file = null; invGo(false);
      return { original: big.size, size: reduced.size, width: bitmap.width, height: bitmap.height, downloads, shown };
    });
    console.log('Foto de celular simulada:', cloud);
    assert.ok(cloud.size <= 400000 && cloud.height === 1000 && cloud.width === 750);
    assert.equal(cloud.downloads, 1); assert.deepEqual(cloud.shown, [750, 750]);
    await page.evaluate(() => { LexSession.user.role = 'tecnico'; });
    await page.getByRole('button', { name: 'Inventario', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Registrar producto', exact: true }).count(), 0);
    assert.equal(await page.locator('.inv-step').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Inventario: foto persistente, móvil, ubicaciones, entradas, salidas, agotado, concurrencia y permisos OK.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
