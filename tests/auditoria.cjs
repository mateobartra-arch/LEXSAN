const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => { window.showDirectoryPicker = undefined; });
    await page.goto('http://127.0.0.1:4173');
    // La validación no debe registrar clientes ni quitar filas del borrador.
    const invalid = await page.evaluate(async () => {
      czNew('general'); const t = czCurrent();
      t.quote.newClient = { id: '20999999989', name: 'CLIENTE AUDITORÍA' };
      t.quote.lines = [{ desc: '', qty: 1, price: 0 }, { desc: 'Radiador', qty: 0, price: 100 }];
      const before = JSON.stringify(db);
      await czPdf();
      return { unchanged: before === JSON.stringify(db), locked: czExporting, error: document.getElementById('cz-error').textContent };
    });
    assert.equal(invalid.unchanged, true);
    assert.equal(invalid.locked, false);
    assert.match(invalid.error, /cantidad/);
    // Dos clics mientras se selecciona carpeta deben iniciar una sola operación.
    const simultaneous = await page.evaluate(async () => {
      const original = czFolderReady; let release, calls = 0;
      czFolderReady = () => { calls++; return new Promise((resolve, reject) => { release = () => reject(Error('Fallo simulado de carpeta')); }); };
      const first = czPdf(); await czPdf(); const locked = czExporting;
      release(); await first; czFolderReady = original;
      return { calls, locked, released: !czExporting, disabled: document.querySelector('.cz-pdf').disabled };
    });
    assert.deepEqual(simultaneous, { calls: 1, locked: true, released: true, disabled: false });
    // Un error del generador no debe anunciar una descarga en el historial.
    await page.route('**/assets/js/pdf-export.js', route => route.abort());
    const failedPDF = await page.evaluate(async () => {
      const t = czCurrent(); t.quote.lines = [{ desc: 'Radiador de prueba', qty: 1, price: 100 }];
      const before = t.events.length; await czPdf();
      return { events: t.events.slice(before), error: document.getElementById('cz-error').textContent, locked: czExporting };
    });
    assert.ok(!JSON.stringify(failedPDF.events).includes('PDF'));
    assert.match(failedPDF.error, /No se pudo crear/);
    assert.equal(failedPDF.locked, false);
    // Si la nube rechaza el guardado, no se continúa con la descarga.
    const failedSave = await page.evaluate(async () => {
      const original = LexStore.flush;
      LexStore.flush = async () => { throw Error('Sin conexión simulada'); };
      await czPdf(); LexStore.flush = original;
      return { error: document.getElementById('cz-error').textContent, locked: czExporting };
    });
    assert.match(failedSave.error, /No se pudo guardar.*Sin conexión/);
    assert.equal(failedSave.locked, false);
    console.log('PASS: validación sin mutaciones, doble clic, fallo de carpeta, PDF fallido sin historial falso y guardado fallido.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
