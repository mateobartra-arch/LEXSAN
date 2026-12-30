const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// Seguimiento de servicios con datos ficticios: tabla de 34 columnas, pestañas, búsqueda, ficha y paso desde una cotización.
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const columns = /const segColumns = (\[.*?\]);/.exec(fs.readFileSync('assets/js/seguimiento.js', 'utf8'))[1], C = JSON.parse(columns);
    const row = (id, values, flags = {}) => ({ id, v: C.map(c => values[c] ?? ''), ...flags });
    const records = [
      row('h1', { CUENTA: 'EMPRESA UNO', 'FECHA EMISION': '2026-11-01', EMPRESA: 'EMPRESA UNO SAC', RUC: '20999999991', 'N° FACTURA': 'E001-900', DESCRIPCION: 'MANTENIMIENTO DE RADIADOR', PLACA: 'ABC-123', 'SUBTOTAL SIN IGV': 500, TOTAL: 590, ESTADO: 'P.PAGO', 'ESTADO EQUIPO': 'EN T. L. R.', CANT: '01 01', 'DATOS ADICIONALES': 'Dato original sin tocar' }),
      row('h2', { CUENTA: 'INGRESO', 'FECHA EMISION': '2026-12-02', EMPRESA: 'EMPRESA UNO SAC', RUC: '20999999991', 'N° FACTURA': 'E001-900', DESCRIPCION: 'RADIADOR', ESTADO: 'CANCELADO' }),
      row('h3', { CUENTA: 'INGRESO', 'FECHA EMISION': '2022-01-02', EMPRESA: 'ANTIGUA SRL', ESTADO: 'P.PAGO', TOTAL: 100 }, { r: 1 }),
      row('h4', { CUENTA: 'INGRESO', 'FECHA EMISION': '2029-09-30', EMPRESA: 'FECHA FUTURA', ESTADO: 'CANCELADO' }, { d: 1 }),
      ...Array.from({ length: 150 }, (_, i) => row('x' + i, { CUENTA: 'CLIENTES OTROS', 'FECHA EMISION': '2026-12-01', EMPRESA: 'OTRA ' + i, ESTADO: 'CANCELADO' })),
      // Antes de diciembre de 2026 solo se ve lo pendiente de pago: estos quedan guardados pero ocultos.
      row('o1', { CUENTA: 'INGRESO', 'FECHA EMISION': '2026-11-20', EMPRESA: 'OCULTA SAC', ESTADO: 'CANCELADO', TOTAL: 50 }),
      row('o2', { CUENTA: 'INGRESO', 'FECHA EMISION': '', EMPRESA: 'OCULTA SAC', ESTADO: 'S/C' }),
    ];
    await page.route('**/seguimiento-local.json', r => r.fulfill({ json: { records } }));
    await page.goto('http://127.0.0.1:4173');
    const nav = name => page.locator('.portal-nav').getByRole('button', { name, exact: true }).click();
    const field = name => page.locator('#seg-' + C.indexOf(name));
    const tab = async name => { await page.getByRole('tab', { name: new RegExp('^' + name) }).click(); return page.locator('.seg-table .seg-item').count(); };
    const cell = (r, name) => page.locator('.seg-table .seg-item').nth(r).locator('td').nth(C.indexOf(name)).innerText();

    // Al entrar se ven los pendientes. No cuentan los repetidos ni los antiguos por revisar.
    // Al entrar se ve Servicios: primero la empresa y luego Deben / Pagado / No registrado.
    await nav('Seguimiento'); await page.locator('.seg-svc-filters').waitFor();
    assert.match(await page.locator('.seg-pay[aria-pressed=true]').innerText(), /P\. PAGO[\s\S]*1 registro[\s\S]*S\/ 590\.00/);
    assert.equal(await page.locator('.seg-grid .seg-line').count(), 1);
    await page.locator('#seg-co').fill('empresa uno');
    assert.match(await page.locator('.seg-svc-co-head').innerText(), /EMPRESA UNO SAC[\s\S]*Debe S\/ 590\.00/);
    await page.locator('.seg-pay-paid').click(); assert.match(await page.locator('.seg-svc-note').innerText(), /cobrado/);
    await page.locator('.seg-pay-none').click(); assert.match(await page.locator('.seg-pay-none').innerText(), /cotizaci/);
    await page.screenshot({ path: 'test-results/seg-servicios.png', fullPage: true });
    await page.locator('#seg-co-x').click(); await page.locator('.seg-pay-due').click();
    await page.getByRole('button', { name: 'Pendientes', exact: true }).click(); await page.locator('.seg-todos').waitFor();
    assert.deepEqual(await page.locator('.seg-tile b').allInnerTexts(), ['1', '0', '0', '1']);
    // Al entrar se ve la primera tarjeta con pendientes; al pulsar otra, su lista la reemplaza.
    assert.match(await page.locator('.seg-todo-box h2').innerText(), /Equipos en taller/);
    // Por cobrar: una fila por empresa con su total; al abrirla, sus servicios para marcar y sumar.
    await page.locator('.seg-tile', { hasText: 'Por cobrar' }).click();
    const company = page.locator('.seg-co', { hasText: 'EMPRESA UNO SAC' });
    assert.match(await company.locator('.seg-co-head').innerText(), /EMPRESA UNO SAC[\s\S]*1 servicio[\s\S]*S\/ 590\.00/);
    assert.equal(await page.locator('.seg-selbar.on').count(), 0);
    await company.locator('.seg-co-btn').click();
    await company.locator('.seg-owe-item input').first().check();
    assert.match(await page.locator('#seg-selbar').innerText(), /1 servicio marcado[\s\S]*S\/ 590\.00/);
    // Marcar la empresa marca todos sus servicios; «Quitar marcas» limpia la suma.
    await page.locator('.seg-co', { hasText: 'EMPRESA UNO SAC' }).locator('.seg-co-head input').uncheck();
    assert.equal(await page.locator('.seg-selbar.on').count(), 0);
    await page.locator('.seg-co', { hasText: 'EMPRESA UNO SAC' }).locator('.seg-co-head input').check();
    assert.match(await page.locator('#seg-selbar').innerText(), /590\.00/);
    await page.getByRole('button', { name: 'Quitar marcas' }).click();
    assert.equal(await page.locator('.seg-selbar.on').count(), 0);
    assert.match(await page.locator('.seg-co', { hasText: 'EMPRESA UNO SAC' }).innerText(), /Ver la ficha y el estado de cuenta/);
    await page.getByRole('button', { name: 'Registros', exact: true }).click(); await page.locator('.seg-table').waitFor();
    assert.deepEqual(await page.locator('.seg-table thead th').evaluateAll(a => a.map(e => e.textContent)), C);
    assert.equal(C.length, 34);
    assert.equal(await page.locator('.seg-table .seg-item').count(), 100);
    assert.match(await cell(0, 'EMPRESA'), /EMPRESA UNO SAC\s+¿Repetido/);
    await page.getByRole('button', { name: /Ver más/ }).click();
    assert.equal(await page.locator('.seg-table .seg-item').count(), 154);
    assert.equal(await tab('En taller'), 1); assert.equal(await tab('Por cobrar'), 1); assert.match(await page.locator('#seg-count').innerText(), /590\.00/);
    assert.equal(await tab('Por revisar'), 1); await tab('Todos');
    await page.locator('#seg-search').fill('abc-123 mantenimiento');
    assert.equal(await page.locator('.seg-table .seg-item').count(), 1);

    // Filtros: grupo, hoja, fechas, columnas y limpiar.
    const count = () => page.locator('.seg-table .seg-item').count();
    await page.getByRole('button', { name: 'Limpiar' }).click(); await page.locator('.seg-table').waitFor();
    await page.locator('#seg-groups').getByRole('button', { name: /^Ingresos/ }).click(); assert.equal(await count(), 3);
    assert.deepEqual(await page.locator('#seg-account option').allInnerTexts(), ['Todas las hojas', 'INGRESO (3)']);
    const period = name => page.locator('#seg-periods').getByRole('button', { name, exact: true }).click();
    await period('2022'); assert.equal(await count(), 1); assert.match(await page.locator('.seg-month').innerText(), /Enero 2022 · 1/i);
    await period('Un día'); assert.equal(await page.locator('#seg-to').isVisible(), false); await page.locator('#seg-from').fill('2026-12-02'); await page.locator('#seg-from').dispatchEvent('change'); assert.equal(await count(), 1);
    await period('Rango de fechas'); await page.locator('#seg-from').fill('2026-12-01'); await page.locator('#seg-to').fill('2026-12-31'); await page.locator('#seg-to').dispatchEvent('change'); assert.equal(await count(), 1);
    await page.getByLabel('Columnas').selectOption('principales'); assert.equal(await page.locator('.seg-table thead th').count(), 13);
    await page.getByLabel('Columnas').selectOption(''); assert.equal(await page.locator('.seg-table thead th').count(), 34);
    await page.getByRole('button', { name: 'Limpiar' }).click(); await page.locator('.seg-table').waitFor(); assert.equal(await count(), 100);
    await page.locator('#seg-search').fill('abc-123 mantenimiento');

    // Tablero: indicadores con los mismos filtros; cada uno lleva a sus registros. No suma repetidos ni montos dudosos.
    await page.getByRole('button', { name: 'Limpiar' }).click(); await page.locator('.seg-table').waitFor();
    await page.getByRole('button', { name: 'Tablero' }).click(); await page.locator('.board-tiles').waitFor();
    const tile = name => page.locator('.board-tile', { has: page.locator('span', { hasText: name }) });
    assert.match(await tile('Monto registrado').innerText(), /690\.00/); assert.match(await tile('Por cobrar').innerText(), /590\.00/);
    assert.deepEqual(await page.evaluate(() => [[26000, '', 2600], [11800, '', 10000], [67795, '', '']].map(([d, t, s]) => segOdd(segNew({ 'PRECIO CON DESCUENTO': d, TOTAL: t, 'SUBTOTAL SIN IGV': s })))), [true, false, true]);
    await page.locator('#seg-groups').getByRole('button', { name: /^Ingresos/ }).click(); assert.match(await tile('Por cobrar').innerText(), /0\.00/);
    await page.locator('#seg-groups').getByRole('button', { name: /^Todas/ }).click();
    await page.getByRole('button', { name: /^Noviembre 2026/ }).click(); assert.match(await tile('Monto registrado').innerText(), /1 registros/);
    assert.equal(await page.locator('.board-columns button').count(), 30);
    await page.locator('.board-card', { hasText: 'Quiénes deben más' }).getByRole('button').first().click(); await page.locator('.seg-table').waitFor();
    assert.equal(await count(), 1); assert.match(await cell(0, 'EMPRESA'), /EMPRESA UNO/);
    await page.getByRole('button', { name: 'Limpiar' }).click(); await page.locator('.seg-table').waitFor();
    await page.getByRole('button', { name: 'Tablero' }).click(); await page.locator('.board-card', { hasText: 'antigüedad' }).getByRole('button').filter({ hasText: '590' }).click(); await page.locator('.seg-table').waitFor(); assert.equal(await count(), 1);
    await page.getByRole('button', { name: 'Limpiar' }).click(); await page.locator('.seg-table').waitFor(); await page.locator('#seg-search').fill('abc-123 mantenimiento');

    // Empresa: lo que debe, lo que está en taller, sus placas y su estado de cuenta. Placa: su historial.
    const download = async (button, file) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: button, exact: true }).click()]); await d.saveAs('test-results/' + file); await page.waitForFunction(() => !seg.busy); return [d.suggestedFilename(), fs.readFileSync('test-results/' + file, 'latin1')]; };
    fs.mkdirSync('test-results', { recursive: true });
    await page.getByRole('button', { name: 'EMPRESA UNO SAC' }).click(); await page.getByRole('heading', { name: 'EMPRESA UNO SAC' }).waitFor();
    assert.match(await page.locator('.seg-tile', { hasText: 'Por cobrar' }).innerText(), /590\.00\s+1 registros/);
    assert.match(await page.locator('.seg-tile', { hasText: 'En taller' }).innerText(), /^En taller\s+1/);
    // Excel con las 34 columnas: los dos registros de la empresa, aunque uno esté en otra hoja.
    const [bookName, book] = await download('Descargar Excel', 'seg-empresa.xlsx');
    assert.match(bookName, /^Seguimiento LEXSAN EMPRESA UNO SAC \d{4}-\d\d-\d\d\.xlsx$/);
    assert.ok(book.startsWith('PK') && book.includes('<row r="3">') && !book.includes('<row r="4">') && book.includes('Dato original sin tocar') && book.includes('ref="A1:AH3"'));
    // Lo anterior a diciembre que no está pendiente de pago queda guardado pero no se ve.
    assert.deepEqual(await page.evaluate(() => [seg.rows.some(x => x.id === 'o1'), seg.all.some(x => x.id === 'o1'), seg.rows.some(x => x.id === 'h3')]), [false, true, true]);
    // Estado de cuenta (23/12/2026): un solo cuadro con las columnas de Mateo, tabla editable y cuenta a elegir.
    await page.evaluate(() => {
      db.quoteLibrary = { issuers: [{ id: 'sac', name: 'EMISOR PRUEBA SAC', ruc: '20000000001' }], bankAccounts: [
        { holder: 'TITULAR PRUEBA SAC', bank: 'BCP', currency: 'Soles', account: '215-0000000-0-01', cci: '002-215-000000000001-11', issuer: 'sac' },
        { holder: 'OTRO EMISOR', bank: 'BBVA', currency: 'Soles', account: '0011-0000-02', cci: '011-000-02', issuer: 'pn' },
        { holder: 'CUENTA MARCADA', bank: 'BCP', currency: 'Soles', account: '215-9999999-0-99', preselect: true },
        { holder: 'SANDRA PRUEBA', bank: 'Interbank', currency: 'Soles', account: '300-0000000001' },
        { holder: 'LEXSAN PRUEBA S.A.C.', bank: 'Banco de la Nación', currency: 'Soles', account: '00-000-000000' }] };
      const x = segNew({ CUENTA: 'EMPRESA UNO', 'FECHA EMISION': '2026-12-10', EMPRESA: 'EMPRESA UNO SAC', RUC: '20999999991', 'N° FACTURA': 'E001-950', DESCRIPCION: 'REPARACION DE INTERCOOLER', PLACA: 'XYZ-987', TOTAL: 300, 'PRECIO CON DESCUENTO': 200, ESTADO: 'CANCELADO', 'FECHA PAGO': '2026-12-15' });
      x.id = 'h5'; seg.edited.set('h5', x);
      // Segundo servicio de la factura E001-900: va junto al primero, como subfila.
      const y = segNew({ CUENTA: 'EMPRESA UNO', 'FECHA EMISION': '2026-12-12', EMPRESA: 'EMPRESA UNO SAC', RUC: '20999999991', 'N° FACTURA': 'E001-900', DESCRIPCION: 'MANTENIMIENTO DE INTERCOOLER', TOTAL: 100, ESTADO: 'P. PAGO' });
      y.id = 'h6'; seg.edited.set('h6', y); localStorage.removeItem('lexsan_estado_cuenta_sin'); segMerge(); segFocusRender();
    });
    const first = await page.evaluate(() => segMonthStart(1));
    assert.equal(await page.locator('#seg-st-from').inputValue(), first);
    await page.locator('#seg-st-from').fill('2026-12-01'); await page.locator('#seg-st-from').dispatchEvent('change');
    const data = () => page.evaluate(() => { const d = segStatementData(); return { rows: d.rows.map(r => [r.n, r.invoice, r.amount, r.bonus, r.total, r.state, r.span]), accounts: d.accounts.map(a => a.holder), cols: d.cols.map(c => c[0]), due: d.dueTotal, sums: d.sums, html: segStatementHTML(d, true) }; });
    let sheet = await data();
    assert.deepEqual(sheet.cols, ['N°', 'FECHA', 'COTIZACION', 'COD', 'FACTURA', 'PLACA', 'DESCRIPCION DEL SERVICIO', 'IMPORTE', 'BONIFICACION', 'TOTAL A PAGAR', 'ESTADO']);
    assert.deepEqual(sheet.rows, [[1, 'E001-900', 590, '', 590, 'PENDIENTE DE PAGO', 2], [2, 'E001-900', 100, '', 100, 'PENDIENTE DE PAGO', 0], [3, 'E001-950', 300, 100, 200, 'CANCELADO', 1]]);
    assert.deepEqual([sheet.due, sheet.sums, sheet.accounts], [690, { amount: 990, bonus: 100, total: 890 }, ['TITULAR PRUEBA SAC', 'LEXSAN PRUEBA S.A.C.']]);
    assert.match(sheet.html, /lexsan-r\.png[\s\S]*ESTADO DE CUENTA[\s\S]*ACTUALIZADO \. FECHA \d\d-\d\d-\d{4}[\s\S]*EMPRESA UNO SAC - 20999999991[\s\S]*rowspan="2">E001-900[\s\S]*MANTENIMIENTO DE INTERCOOLER[\s\S]*CANCELADO[\s\S]*TOTAL[\s\S]*PENDIENTE DE PAGO<\/td><td class="num">S\/ 690\.00[\s\S]*215-0000000-0-01[\s\S]*Cta\. de detracciones 00-000-000000/);
    assert.doesNotMatch(sheet.html, /LEXSAN RADIADORES<|EMISOR PRUEBA SAC|OTRO EMISOR|CUENTA MARCADA|SANDRA PRUEBA|Cancelado desde|FECHA PAGO/);
    // La tabla editable: corregir una celda, agregar y quitar filas cambia el documento, no el registro.
    assert.equal(await page.locator('#seg-st-edit tbody tr').count(), 3);
    await page.getByLabel('Importe 2').fill('120'); await page.getByLabel('Importe 2').dispatchEvent('change');
    await page.getByRole('button', { name: '+ Agregar fila' }).click();
    await page.getByLabel('DESCRIPCION DEL SERVICIO 4').fill('SERVICIO AGREGADO A MANO'); await page.getByLabel('Importe 4').fill('50'); await page.getByLabel('Importe 4').dispatchEvent('change');
    await page.getByLabel('Estado 3').selectOption('PENDIENTE DE PAGO');
    assert.match(await page.locator('.seg-st-foot').innerText(), /Pendiente de pago: S\/ 960\.00/);
    assert.match(await page.locator('#seg-st-edit tfoot').innerText(), /TOTAL[\s\S]*S\/ 1,060\.00[\s\S]*S\/ 100\.00[\s\S]*S\/ 960\.00/);
    await page.getByRole('button', { name: 'Quitar fila 4' }).click();
    sheet = await data();
    assert.deepEqual([sheet.rows.length, sheet.rows[1][2], sheet.due], [3, 120, 910]);
    assert.equal(await page.evaluate(() => segGet(seg.edited.get('h6'), 'TOTAL')), 100);
    // Cuenta de Sandra López.
    await page.locator('#seg-st-payer').selectOption('sandra');
    assert.deepEqual((await data()).accounts, ['SANDRA PRUEBA']);
    await page.locator('#seg-st-payer').selectOption('sac');
    // Se elige qué cuentas salen.
    await page.locator('.seg-st-accounts label', { hasText: 'detracciones' }).locator('input').uncheck();
    assert.deepEqual((await data()).accounts, ['TITULAR PRUEBA SAC']);
    await page.locator('.seg-st-accounts label', { hasText: 'detracciones' }).locator('input').check();
    const [pngName, png] = await download('Estado de cuenta en imagen', 'seg-estado.png');
    assert.match(pngName, /^ESTADO DE CUENTA EMPRESA UNO SAC \d\d-\d\d-\d{4}\.png$/); assert.ok(png.startsWith('\x89PNG'));
    const [xlsxName, xlsx] = await download('Estado de cuenta en Excel', 'seg-estado.xlsx');
    assert.match(xlsxName, /\.xlsx$/); assert.ok(xlsx.startsWith('PK'));
    assert.ok(['EMPRESA UNO SAC - 20999999991', 'DESCRIPCION DEL SERVICIO', 'TOTAL A PAGAR', 'BONIFICACION', 'PENDIENTE DE PAGO', 'ACTUALIZADO . FECHA', 'Cta. 215-0000000-0-01', '<v>590</v>', '<v>120</v>', 'H6-I6', 'SUM(J6:J8)', 'SUMIF(K6:K8', 'E6:E7', 'K6:K7', 'xl/media/logo.png', 'drawing1.xml'].every(t => xlsx.includes(t)));
    const [, statement] = await download('Estado de cuenta en PDF', 'seg-estado.pdf'); assert.ok(statement.startsWith('%PDF'));
    // PLACA y BONIFICACION son opcionales: al desmarcarlas salen del documento y del Excel, y se recuerda.
    await page.locator('#seg-st-plate').uncheck(); await page.locator('#seg-st-bonus').uncheck();
    assert.deepEqual(await page.evaluate(() => { const d = segStatementData(); return [d.cols.map(c => c[0]), /BONIFICACION|PLACA|XYZ-987/.test(segStatementHTML(d)), d.rows[2].total]; }),
      [['N°', 'FECHA', 'COTIZACION', 'COD', 'FACTURA', 'DESCRIPCION DEL SERVICIO', 'IMPORTE', 'TOTAL A PAGAR', 'ESTADO'], false, 300]);
    await page.locator('#seg-st-plate').check(); await page.locator('#seg-st-bonus').check();
    // Con una fecha posterior al pago, lo cancelado ya no entra; lo pendiente siempre (y se vuelve a proponer desde el registro).
    await page.locator('#seg-st-from').fill('2026-12-20'); await page.locator('#seg-st-from').dispatchEvent('change');
    assert.deepEqual(await page.evaluate(() => segStatementData().rows.map(r => [r.state, r.amount])), [['PENDIENTE DE PAGO', 590], ['PENDIENTE DE PAGO', 100]]);
    await page.evaluate(() => { seg.edited.delete('h5'); seg.edited.delete('h6'); db.quoteLibrary = null; segMerge(); segFocusRender(); });
    await page.getByRole('button', { name: /^ABC-123/ }).click(); await page.getByRole('heading', { name: 'Placa ABC-123' }).waitFor();
    assert.equal(await page.locator('.seg-visit').count(), 1); assert.match(await page.locator('.seg-visit').innerText(), /MANTENIMIENTO DE RADIADOR/);
    await page.getByRole('button', { name: '← Volver' }).click(); await page.locator('.seg-table').waitFor();
    assert.equal(await count(), 1);
    const [, filtered] = await download('Descargar Excel', 'seg-filtro.xlsx'); assert.ok(filtered.includes('<row r="2">') && !filtered.includes('<row r="3">'));
    await page.locator('.seg-table .seg-item').first().locator('td').nth(C.indexOf('PLACA')).getByRole('button').click(); await page.getByRole('heading', { name: 'Placa ABC-123' }).waitFor();
    await page.locator('.seg-visit').click(); await page.getByRole('heading', { name: 'Ficha de servicio' }).waitFor();
    await page.getByRole('button', { name: 'Volver', exact: true }).click(); await page.getByRole('heading', { name: 'Placa ABC-123' }).waitFor();
    await page.getByRole('button', { name: '← Volver' }).click(); await page.locator('.seg-table').waitFor();

    // Editar: lo que no se toca queda igual; pagado y entregado.
    const open = () => page.locator('.seg-table .seg-item').first().locator('td').nth(C.indexOf('DESCRIPCION')).click();
    await open();
    assert.equal(await page.locator('.seg-form [id^="seg-"]:is(input,textarea)').count(), 34);
    // Ficha: arriba la empresa y el total; «¿En qué va?» resalta el siguiente paso (entrega) y marca la factura sin enviar.
    assert.match(await page.locator('.seg-hero').innerText(), /EMPRESA UNO SAC[\s\S]*MANTENIMIENTO DE RADIADOR[\s\S]*Placa ABC-123[\s\S]*S\/ 590\.00/);
    assert.equal(await page.locator('.seg-step.next').getAttribute('id'), 'seg-step-entrega');
    assert.match(await page.locator('#seg-step-factura').getAttribute('class'), /half/);
    assert.match(await page.locator('#seg-say-factura').innerText(), /E001-900 · falta enviarla/);
    await page.screenshot({ path: 'test-results/seg-ficha.png', fullPage: true });
    await page.getByRole('button', { name: 'Pagado hoy' }).click(); await field('MEDIO PAGO').fill('yape');
    await page.getByRole('button', { name: 'Entregado hoy' }).click();
    assert.match(await page.locator('#seg-step-pago').getAttribute('class'), /done/);
    assert.match(await page.locator('#seg-say-pago').innerText(), /Pagado el .* · YAPE/);
    page.once('dialog', d => d.dismiss()); await nav('Inventario');
    assert.equal(await field('MEDIO PAGO').inputValue(), 'yape');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.locator('.seg-table').waitFor();
    assert.deepEqual([await cell(0, 'ESTADO'), await cell(0, 'MEDIO PAGO'), await cell(0, 'ESTADO EQUIPO'), await cell(0, 'CANT')], ['CANCELADO', 'YAPE', 'ENTREGADO', '01 01']);
    assert.equal(await page.evaluate(() => segGet(seg.rows.find(x => x.id === 'h1'), 'DATOS ADICIONALES')), 'Dato original sin tocar');
    await page.locator('#seg-search').fill('');
    assert.equal(await tab('Por cobrar'), 0);

    // Un pendiente antiguo deja de estar por revisar al guardarlo.
    await tab('Por revisar'); await open();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.locator('#seg-list').waitFor();
    assert.equal(await tab('Por revisar'), 0); assert.equal(await tab('Por cobrar'), 1); await tab('Todos');

    // Registro nuevo: una fila en la tabla de Servicios. Completa RUC, hoja y total; un monto mal escrito no pasa.
    const list = async () => { await page.getByRole('button', { name: 'Registros', exact: true }).click(); await page.locator('.seg-table:not(.seg-grid)').waitFor(); };
    const fresh = name => page.locator('.seg-fresh').first().locator(`td[data-c="${name}"]`);
    await page.getByRole('button', { name: 'Registrar servicio' }).click(); await page.getByRole('button', { name: 'Sin cotización' }).click();
    await page.locator('.seg-fresh .seg-cell-input').fill('empresa uno sac'); await page.keyboard.press('Tab');
    assert.deepEqual([await fresh('RUC').locator('input').inputValue(), await fresh('CUENTA').innerText()], ['20999999991', 'EMPRESA UNO']);
    await fresh('SUBTOTAL SIN IGV').click(); await page.keyboard.type('1,500'); await page.keyboard.press('Tab'); await page.keyboard.type('abc'); await page.keyboard.press('Tab');
    assert.equal(await fresh('PRECIO').locator('input').getAttribute('aria-invalid'), 'true');
    await page.keyboard.press('Escape'); assert.equal(await fresh('TOTAL').innerText(), '1,770.00');
    await page.locator('.seg-fresh').getByRole('button', { name: 'Guardar' }).click(); await page.waitForFunction(() => !seg.fresh.length && !seg.busy);
    await list();
    assert.deepEqual([await cell(0, 'SUBTOTAL SIN IGV'), await cell(0, 'TOTAL'), await cell(0, 'ESTADO')], ['1,500.00', '1,770.00', 'P.PAGO']);

    // Se conserva al recargar y una cotización pasa con sus datos, una sola vez.
    await page.reload(); await nav('Seguimiento'); await page.getByRole('button', { name: 'Registros', exact: true }).click(); await page.locator('.seg-table').waitFor();
    assert.equal(await cell(0, 'TOTAL'), '1,770.00');
    await nav('Cotizaciones');
    const quote = await page.evaluate(() => { const t = db.tickets.find(t => t.quote?.number && czTypeOf(t) === 'general'); return { id: t.id, number: t.quote.number, gross: segRound(calc(t).gross) }; });
    assert.ok(await page.getByTitle('Pasar a seguimiento').count());
    await page.screenshot({ path: 'test-results/seg-cotizaciones.png' });
    await nav('Seguimiento'); await page.getByRole('button', { name: 'Registrar servicio' }).click();
    const picks = page.locator('.seg-quote'), total = await picks.count(); assert.ok(total > 1);
    await page.locator('#seg-types').getByRole('button', { name: /^Raciemsa/ }).click(); assert.equal(await picks.count(), 0);
    await page.locator('#seg-types').getByRole('button', { name: /^Ingresos diarios/ }).click();
    await page.locator('#seg-day').fill('2020-01-01'); await page.locator('#seg-day').dispatchEvent('change'); assert.equal(await picks.count(), 0);
    await page.locator('#seg-day').fill(''); await page.locator('#seg-day').dispatchEvent('change'); assert.equal(await picks.count(), total);
    await page.locator('#seg-quote').fill(quote.number); assert.match(await picks.first().innerText(), /Registrar/);
    await picks.first().click(); await page.locator('.seg-fresh').waitFor(); assert.equal(await fresh('PROFORMA / COTIZACION').innerText(), quote.number); assert.equal(await page.evaluate(() => segGet(seg.fresh[0], 'TOTAL')), quote.gross);
    await page.locator('.seg-fresh').getByRole('button', { name: 'Guardar' }).click(); await page.waitForFunction(() => !seg.fresh.length && !seg.busy);
    await page.getByRole('button', { name: 'Registrar servicio' }).click(); await page.locator('#seg-quote').fill(quote.number);
    assert.match(await picks.first().innerText(), /Ya registrada/); await picks.first().click();
    assert.ok(await page.getByRole('heading', { name: 'Ficha de servicio' }).count());
    // Reconoce un registro del Excel por número y fecha, pero no si el RUC es de otra empresa o es de otro año.
    assert.deepEqual(await page.evaluate(() => { const t = { id: -1, clientId: '20999999991', quote: { number: '77-26', date: '2026-11-01' } }, test = (n, ruc, f) => { const x = segNew({ 'PROFORMA / COTIZACION': n, RUC: ruc, 'FECHA EMISION': f }); seg.all.push(x); const ok = segMatch(t) === x; seg.all.pop(); return ok; }; return [test('77', '20999999991', '2026-11-05'), test('77', '', '2026-11-05'), test('77', '20888888888', '2026-11-05'), test('77', '20999999991', '2024-11-05')]; }), [true, true, false, false]);
    await page.getByRole('button', { name: 'Volver', exact: true }).click(); await page.locator('.seg-table').waitFor();

    // Celular: la página no se desborda. Un técnico no ve la sección.
    await page.setViewportSize({ width: 375, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Pendientes', exact: true }).click(); await page.locator('.seg-todos').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: 'test-results/seg-pendientes-movil.png', fullPage: true });
    await page.evaluate(() => { LexSession.user = { ...LexSession.user, role: 'tecnico' }; invNavigation(); });
    // Con el Taller apagado (publicación del 26/12/2026) el técnico no ve ese menú.
    assert.equal(await page.locator('.portal-nav').getByRole('button', { name: 'Taller', exact: true }).count(), 0);
    await page.evaluate(() => { segShopOn = true; invNavigation(); });
    assert.equal(await page.locator('.portal-nav').getByRole('button', { name: 'Seguimiento' }).count(), 0);
    // El técnico ve «Taller»: los equipos activos, sin montos ni datos de cobro.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.portal-nav').getByRole('button', { name: 'Taller', exact: true }).click(); await page.getByRole('heading', { name: 'Equipos en taller' }).waitFor();
    // En taller quedan el registro nuevo y el que vino de la cotización (el primero ya se entregó).
    await page.locator('.seg-shop-item').first().waitFor(); assert.equal(await page.locator('.seg-shop-item').count(), 2);
    const shop = await page.locator('#seg-list').innerText();
    assert.match(shop, /EMPRESA UNO SAC/); assert.match(shop, /Cot\. /); assert.doesNotMatch(shop, /S\/|1,770|P\.PAGO/);
    await page.locator('#seg-shop-find').fill('zzz'); assert.equal(await page.locator('.seg-shop-item').count(), 0);
    await page.locator('#seg-shop-find').fill('empresa uno'); assert.equal(await page.locator('.seg-shop-item').count(), 1);
    await page.screenshot({ path: 'test-results/seg-taller.png' });
    assert.deepEqual(errors, []);
    console.log('PASS: seguimiento con 34 columnas, pestañas, búsqueda, ficha, pago, entrega y paso desde cotización.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
