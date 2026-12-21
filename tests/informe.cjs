const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// Informe técnico final de Supermix: plantillas, edición, hallazgo opcional, tamaño y señalado de fotos, copia y PDF. Datos ficticios.
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { window.showDirectoryPicker = undefined; });
    await page.goto('http://127.0.0.1:4173');
    await page.evaluate(() => {
      db.clients.unshift({ id: '20999999991', type: 'ruc', name: 'CLIENTE PRUEBA SUPERMIX' });
      db.quoteLibrary = { issuers: [{ id: 'pn', name: 'EMISOR DE PRUEBA', ruc: '10000000001', lastNumber: 5000, lines: [] }], profiles: { '20999999991': { segment: 'supermix', issuer: 'pn', contacts: ['Ing. Uno', 'Ing. Dos', 'Ing. Tres'], phones: { 'Ing. Uno': '900 000 001', 'Ing. Dos': '900 000 002' } } } };
      save(); czRender();
    });
    fs.mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/inf-inicio.png' });
    const download = async name => {
      const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: '↓ Descargar PDF' }).click()]);
      await file.saveAs('test-results/' + name);
      await page.waitForFunction(() => !czExporting);
      return file.suggestedFilename();
    };
    const pages = name => (fs.readFileSync('test-results/' + name, 'latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;
    const series = await page.evaluate(() => quoteSeriesMinimum({ quote: { issuerId: 'pn' }, clientId: '20999999991' }, false));

    // Abrir y volver no deja un informe vacío.
    const card = page.getByRole('button', { name: /Informe técnico Supermix/ });
    await card.click();
    assert.match(await page.locator('#inf-number').inputValue(), /^1000-\d\d$/);
    await page.getByRole('button', { name: '← Volver' }).click();
    assert.equal(await page.evaluate(() => db.tickets.filter(t => t.report).length), 0);

    // Plantilla: llena el contenido, no el código.
    await card.click();
    await page.locator('#inf-template').selectOption('rad-ic-rep');
    assert.equal(await page.locator('.inf-table tbody tr').count(), 2);
    assert.equal(await page.locator('.inf-code .inf-text').first().innerText(), '');
    await page.locator('.inf-code .inf-text').first().fill('LX 11.22-3');
    await page.locator('#inf-unit').fill('SMIX-001');
    // Al elegir el contacto entra su celular; uno sin número no se queda con el de otro.
    const contact = async name => { await page.locator('.inf-cover .cz-mini').selectOption(name); return [await page.locator('#cz-contact').inputValue(), await page.locator('#cz-phone').inputValue()]; };
    assert.deepEqual(await page.locator('.inf-cover .cz-mini option').allInnerTexts(), ['Elegir contacto…', 'Ing. Uno · 900 000 001', 'Ing. Dos · 900 000 002', 'Ing. Tres']);
    assert.deepEqual(await contact('Ing. Dos'), ['Ing. Dos', '900 000 002']);
    assert.deepEqual(await contact('Ing. Tres'), ['Ing. Tres', '']);
    assert.doesNotMatch(await page.evaluate(() => czSheets(czCurrent(), 'pdf')), /Celular/);
    assert.deepEqual(await contact('Ing. Uno'), ['Ing. Uno', '900 000 001']);
    assert.match(await page.evaluate(() => czSheets(czCurrent(), 'pdf')), /Atención[\s\S]*Ing\. Uno[\s\S]*Celular[\s\S]*900 000 001/);
    await page.locator('.inf-cover').screenshot({ path: 'test-results/inf-portada.png' });
    assert.equal(await page.locator('.inf-unit').first().innerText(), 'SMIX-001');

    // La descripción de cada servicio es la de la lista de la asesora, sin cambiarle nada (pedido del 21/12/2026).
    assert.deepEqual(await page.evaluate(() => { const r = czCurrent().report, x = LexQuoteTemplates.templates.find(x => x.id === 'lx-rad-ic-rep'); return [r.steps === x.body, r.notes === x.findings.join('\n')]; }), [true, true]);
    assert.deepEqual(await page.evaluate(() => infTemplates.filter(y => { const x = LexQuoteTemplates.templates.find(x => x.id === 'lx-' + y.id); return !x || y.steps.join('\n') !== x.body || y.notes !== x.findings; }).map(y => y.id)), []);
    assert.equal(await page.locator('#inf-template option').count(), 26);

    // Hallazgo: vacío no se imprime; se quita y se vuelve a agregar sin perder lo escrito.
    const printed = () => page.evaluate(() => czSheets(czCurrent(), 'pdf'));
    assert.doesNotMatch(await printed(), /Hallazgo/);
    await page.locator('.inf-finding .inf-text').first().fill('Fuga en la arista');
    assert.match(await printed(), /Hallazgo.*Fuga en la arista/s);
    await page.getByRole('button', { name: 'Quitar la columna Hallazgo' }).click();
    assert.equal(await page.locator('.inf-finding').count(), 0);
    assert.doesNotMatch(await printed(), /Hallazgo|Fuga en la arista/);
    await page.getByRole('button', { name: '＋ Hallazgo' }).click();
    assert.equal(await page.locator('.inf-finding .inf-text').first().innerText(), 'Fuga en la arista');

    // Cambiar de plantilla con algo escrito a mano pide confirmación.
    page.once('dialog', d => d.dismiss());
    await page.locator('#inf-template').selectOption('enfriador-mant');
    assert.equal(await page.locator('.inf-table tbody tr').count(), 2);

    // Fotos de cualquier forma: todos los espacios miden igual y la hoja no cambia.
    const shot = (w, h) => page.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#4b7'; x.fillRect(0, 0, w, h); x.lineWidth = 20; x.strokeRect(0, 0, w, h); return c.toDataURL('image/png').split(',')[1]; }, [w, h]);
    const photo = async (name, w, h) => ({ name, mimeType: 'image/png', buffer: Buffer.from(await shot(w, h), 'base64') });
    const height = () => page.evaluate(() => [...document.querySelectorAll('.inf-photos')].map(e => e.offsetHeight));
    assert.deepEqual(await height(), [1123]);
    await page.getByLabel('Agregar foto 1', { exact: true }).setInputFiles([await photo('a.png', 1600, 500), await photo('b.png', 500, 1600), await photo('c.png', 120, 90)]);
    await page.waitForFunction(() => document.querySelectorAll('.inf-photo img').length === 3 && [...document.querySelectorAll('.inf-photo img')].every(i => i.naturalWidth));
    assert.deepEqual(await height(), [1123]);
    assert.deepEqual(await page.evaluate(() => [...new Set([...document.querySelectorAll('.inf-photo')].map(e => e.offsetWidth + 'x' + e.offsetHeight))]), ['334x232']);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.inf-photo img')].every(i => Math.abs(i.offsetWidth / i.offsetHeight - i.naturalWidth / i.naturalHeight) < .05)), 'sin deformar');
    await page.getByLabel('Descripción de la foto 2', { exact: true }).fill('Prueba final');
    await page.getByRole('button', { name: 'Mover foto 2 antes' }).click();
    assert.equal(await page.getByLabel('Descripción de la foto 1', { exact: true }).inputValue(), 'Prueba final');
    // Descripción de tres líneas: entra completa en el PDF y la hoja sigue midiendo A4.
    const long = 'PRUEBA HIDROSTÁTICA DEL RADIADOR DE H2O DE 0 A 15 PSI DURANTE UNA HORA, SIN FUGAS EN PANAL NI EN TANQUE SUPERIOR O INFERIOR';
    await page.getByLabel('Descripción de la foto 2', { exact: true }).fill(long.slice(0, 120));
    assert.deepEqual(await height(), [1123]);
    // El número se cambia desde el encabezado de cualquier hoja y llega a todas, al archivo y al PDF.
    const numbers = () => page.locator('.inf-no').evaluateAll(a => a.map(e => e.value));
    const first = (await numbers())[0];
    await page.locator('.inf-report .inf-no').fill('INF-77/A');
    assert.deepEqual(await numbers(), ['INF-77/A', 'INF-77/A', 'INF-77/A']);
    assert.match(await page.locator('#cz-filename').inputValue(), /^INFORME TECNICO FINAL NºINF-77 A /);
    const sheet = await page.evaluate(async () => { const h = document.createElement('div'); h.className = 'cz-export'; h.innerHTML = czSheets(czCurrent(), 'pdf'); document.body.append(h); await infLayout(h); const r = { heads: [...h.querySelectorAll('.inf-head p > b')].map(e => e.textContent), cover: h.querySelector('.inf-number').textContent, inputs: h.querySelectorAll('input, textarea, .inf-hint').length, clipped: [...h.querySelectorAll('figcaption, .inf-photos')].filter(e => e.scrollHeight > e.clientHeight + 1).length, caption: h.querySelectorAll('figcaption')[1].textContent }; h.remove(); return r; });
    assert.deepEqual(sheet, { heads: ['Informe N.º INF-77/A', 'Informe N.º INF-77/A'], cover: 'N.º INF-77/A', inputs: 0, clipped: 0, caption: 'Fig. 2. ' + long.slice(0, 120).trim() });
    await page.locator('.inf-photos .inf-no').fill(first);
    assert.deepEqual(await numbers(), [first, first, first]);
    await page.screenshot({ path: 'test-results/inf-hoja.png', fullPage: true });
    assert.match(await download('inf-corto.pdf'), /^INFORME TECNICO FINAL Nº1000-\d\d EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H2O E INTERCOOLER SMIX-001 - CLIENTE PRUEBA SUPERMIX - Ing\. Uno\.pdf$/);
    assert.equal(pages('inf-corto.pdf'), 3);

    // Tamaño de la foto: ancha ocupa dos espacios y grande cuatro; la hoja sigue midiendo A4 y la foto no se deforma.
    const ready = () => page.waitForFunction(() => [...document.querySelectorAll('.inf-photo img')].every(i => i.style.width));
    const frame = n => page.evaluate(n => { const e = document.querySelectorAll('.inf-photo img')[n - 1], b = e.parentElement; return [b.offsetWidth, b.offsetHeight, e.offsetWidth, e.offsetHeight, Math.abs(e.offsetWidth / e.offsetHeight - e.naturalWidth / e.naturalHeight) < .05]; }, n);
    await page.getByLabel('Tamaño de la foto 2', { exact: true }).selectOption('ancha'); await ready();
    assert.deepEqual((await frame(2)).slice(0, 2), [682, 232]);
    await page.getByLabel('Tamaño de la foto 2', { exact: true }).selectOption('grande'); await ready();
    assert.deepEqual(await frame(2), [682, 527, 682, 213, true]);
    await page.getByRole('button', { name: 'Llenar el recuadro con la foto 2' }).click(); await ready();
    assert.deepEqual(await frame(2), [682, 527, 1684, 527, true]);
    await page.getByRole('button', { name: 'Mostrar completa la foto 2' }).click(); await ready();
    // Foto 1 y la grande llenan la hoja; la tercera pasa a otra.
    assert.deepEqual(await height(), [1123, 1123]);
    assert.deepEqual(await page.evaluate(() => { const f = s => s ? { size: s } : {}; return [[], [f(), f('grande'), f()], [f('grande'), f('grande')], [f(), f(), f(), f(), f(), f()], [f('raro')]].map(a => { const { pages, free } = infPages(a); return [pages.map(p => p.length), free]; }); }), [[[0], 6], [[2, 1], 5], [[1, 1], 2], [[6], 0], [[1], 5]]);
    // Señalar: se dibuja un óvalo, se quita con la × y sale en el PDF en el mismo lugar de la foto.
    await page.getByRole('button', { name: 'Señalar en la foto 2' }).click();
    const area = await page.locator('.inf-marker-photo').boundingBox();
    const oval = async (x, y, x2, y2) => { await page.mouse.move(area.x + area.width * x, area.y + area.height * y); await page.mouse.down(); await page.mouse.move(area.x + area.width * x2, area.y + area.height * y2, { steps: 4 }); await page.mouse.up(); };
    await oval(.1, .2, .3, .6); await oval(.5, .3, .9, .8); await page.mouse.click(area.x + 5, area.y + 5);
    assert.equal(await page.locator('.inf-marker ellipse').count(), 2);
    await page.screenshot({ path: 'test-results/inf-senalar.png' });
    await page.getByRole('button', { name: 'Quitar círculo 1' }).click();
    await page.getByRole('button', { name: 'Listo' }).click(); await ready();
    const marks = await page.evaluate(() => czCurrent().report.figures[1].marks);
    assert.equal(marks.length, 1);
    for (const [k, v] of Object.entries({ x: .7, y: .55, rx: .2, ry: .25 })) assert.ok(Math.abs(marks[0][k] - v) < .02, k + ' ' + marks[0][k]);
    assert.equal(await page.locator('.inf-photos ellipse').count(), 1);
    assert.ok(await page.evaluate(() => { const s = document.querySelector('.inf-photos .inf-marks'), i = s.parentElement.querySelector('img'); return s.style.cssText === i.style.cssText; }), 'los círculos calzan con la foto');
    await page.screenshot({ path: 'test-results/inf-tamanos.png', fullPage: true });
    await download('inf-tamanos.pdf');
    assert.equal(pages('inf-tamanos.pdf'), 4);
    await page.getByLabel('Tamaño de la foto 2', { exact: true }).selectOption('normal'); await ready();
    assert.deepEqual(await height(), [1123]);

    // La unidad ya no va en la portada.
    assert.doesNotMatch(await page.locator('.inf-cover').innerText(), /Unidad|SMIX-001/);
    assert.equal(await page.locator('.inf-cover #inf-unit').count(), 0);

    // Pegar (varias seguidas) y arrastrar. Pegar texto en un campo no agrega una foto; otro archivo no entra.
    const send = async (kind, target, type = 'image/png', text = '') => page.evaluate(async ([kind, target, type, text, b64]) => {
      const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'x', { type })); if (text) dt.setData('text/plain', text);
      const e = kind === 'paste' ? new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }) : new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
      document.querySelector(target).dispatchEvent(e); return e.defaultPrevented;
    }, [kind, target, type, text, await shot(300, 200)]);
    const figures = () => page.evaluate(async () => { await infQueue; return czCurrent().report.figures.length; });
    await send('paste', 'body'); await send('paste', '.inf-caption'); await send('drop', '.inf-cover');
    assert.equal(await figures(), 6);
    assert.equal(await send('paste', '.inf-caption', 'image/png', 'texto de Excel'), false);
    assert.equal(await send('drop', '.inf-cover', 'application/pdf'), true);
    assert.equal(await figures(), 6);
    await page.screenshot({ path: 'test-results/inf-fotos.png', fullPage: true });
    for (let n = 6; n > 3; n--) await page.getByRole('button', { name: 'Quitar foto ' + n }).click();
    assert.equal(await figures(), 3);

    // Texto largo y siete fotos: pasan a otras hojas A4, sin perder ningún punto.
    await page.getByLabel('Agregar foto 4', { exact: true }).setInputFiles(await Promise.all([4, 5, 6, 7].map(n => photo(n + '.png', 800, 600))));
    await page.waitForFunction(() => document.querySelectorAll('.inf-photo img').length === 7);
    assert.deepEqual(await height(), [1123, 1123]);
    const layout = await page.evaluate(async () => {
      const t = czCurrent(); t.report.steps = Array.from({ length: 45 }, (_, i) => 'Paso ' + (i + 1) + ' del procedimiento de prueba.').join('\n'); save();
      const host = document.createElement('div'); host.className = 'cz-export'; host.innerHTML = czSheets(t, 'pdf'); document.body.append(host);
      await infLayout(host);
      const steps = [...host.querySelectorAll('.inf-report ol')];
      const result = { steps: steps.flatMap(o => [...o.children].map(li => li.textContent)).length, starts: steps.map(o => o.start), counts: steps.map(o => o.children.length), end: host.querySelectorAll('.inf-end').length, heights: [...new Set([...host.querySelectorAll('.sheet')].map(s => s.offsetHeight))], clipped: [...host.querySelectorAll('.inf-body')].filter(b => b.scrollHeight > b.clientHeight + 1).length, last: [...host.querySelectorAll('.inf-page')].at(-1).textContent };
      host.remove(); return result;
    });
    assert.equal(layout.steps, 45); assert.equal(layout.end, 1); assert.equal(layout.clipped, 0);
    assert.deepEqual(layout.heights, [1123]);
    assert.equal(layout.starts[1], layout.counts[0] + 1);
    assert.match(layout.last, /^Página (\d) de \1$/);
    await download('inf-largo.pdf');
    assert.equal(pages('inf-largo.pdf'), Number(/\d/.exec(layout.last)[0]));

    // Se conserva al recargar. La copia mantiene el texto y deja en blanco unidad, códigos y fotos.
    await page.reload();
    await page.getByRole('tab', { name: /Informes/ }).click();
    assert.equal(await page.locator('.cz-list tbody tr').count(), 1);
    await page.getByRole('button', { name: 'Abrir' }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.inf-photo img')].filter(i => i.naturalWidth).length === 7);
    await page.getByRole('button', { name: '← Volver' }).click();
    await page.getByRole('button', { name: 'Copiar' }).click();
    const copy = await page.evaluate(() => { const t = czCurrent(); return [t.report.number.split('-')[0], t.serial, t.report.figures.length, t.report.rows.map(r => r.code).join(''), t.report.steps.split('\n').length]; });
    assert.deepEqual(copy, ['1001', '', 0, '', 45]);
    await page.getByRole('button', { name: '← Volver' }).click();
    // Los informes no mueven la numeración de las cotizaciones.
    assert.equal(await page.evaluate(() => quoteSeriesMinimum({ quote: { issuerId: 'pn' }, clientId: '20999999991' }, false)), series);
    page.once('dialog', d => d.accept());
    await page.getByRole('button', { name: 'Eliminar' }).click();
    await page.waitForFunction(() => !db.tickets.some(t => t.report));
    assert.deepEqual(errors, []);
    console.log('PASS: informe Supermix con plantillas, hallazgo opcional, fotos con tamaño y círculos, varias hojas, copia y PDF.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
