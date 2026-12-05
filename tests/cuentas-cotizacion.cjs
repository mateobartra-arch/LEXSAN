const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const page=await browser.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173');
  await page.evaluate(()=>{
   db.quoteLibrary={bankAccounts:[{bank:'BCP',account:'111',holder:'Predeterminada',preselect:true},{bank:'BBVA',account:'222',holder:'Elegida'}]};
   db.clients.push({id:'20999999993',name:'CLIENTE PRUEBA',contact:'Contacto de ficha',phone:'900000001'},{id:'20999999994',name:'OTRO CLIENTE'});
   db.quoteLibrary.profiles={'20999999993':{paymentDays:30}};
   czNew('general');toggleQuoteBank(0,false);toggleQuoteBank(1,true);
  });
  await page.locator('#cz-ruc').fill('20999999993');
  assert.deepEqual(await page.evaluate(()=>czCurrent().quote.bankAccounts.map(x=>x.account)),['222']);
  await page.evaluate(()=>{czSet('customer','contact','Ingeniero editado');czSet('customer','phone','900000099');czSet('conditions','payment','Crédito 15 días');});
  await page.locator('#cz-name').fill('CLIENTE PRUEBA');
  assert.deepEqual(await page.evaluate(()=>[czCurrent().quote.customer.contact,czCurrent().quote.customer.phone,czCurrent().quote.conditions.payment]),['Ingeniero editado','900000099','Crédito 15 días']);
  await page.locator('#cz-name').fill('CLIENTE PRUEBA CORREGIDO');
  await page.evaluate(()=>czRender());
  assert.equal(await page.locator('#cz-ruc').inputValue(),'20999999993');
  assert.equal(await page.locator('#cz-name').inputValue(),'CLIENTE PRUEBA CORREGIDO');
  assert.equal(await page.evaluate(()=>db.clients.find(c=>c.id==='20999999993').name),'CLIENTE PRUEBA');
  assert.match(await page.evaluate(()=>czClientBlock(czCurrent(),'pdf','general').name),/CLIENTE PRUEBA CORREGIDO/);
  await page.evaluate(()=>{czCurrent().quote.bankAccounts[0].cci='CCI corregida';toggleQuoteBank(0,true);});
  assert.equal(await page.evaluate(()=>czCurrent().quote.bankAccounts.find(x=>x.account==='222').cci),'CCI corregida');
  await page.evaluate(()=>{toggleQuoteBank(0,false);toggleQuoteBank(1,false);});
  await page.locator('#cz-ruc').fill('20999999994');
  assert.deepEqual(await page.evaluate(()=>czCurrent().quote.bankAccounts),[]);
  await page.evaluate(()=>{czLine(0,'desc','Radiador de prueba');czLine(0,'price','100');czRender();});
  assert.deepEqual(await page.evaluate(()=>czCurrent().quote.bankAccounts),[]);
  const id=await page.evaluate(()=>czCurrent().id);
  await page.reload();await page.evaluate(id=>czOpen(id),id);
  assert.deepEqual(await page.evaluate(()=>czCurrent().quote.bankAccounts),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: cuentas y selección vacía conservadas, contacto y pago manuales, CCI y recarga.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
