const {chromium}=require("playwright"),assert=require("node:assert/strict");
// Cotizador de una sola página: tres tipos de cotización y su PDF. Datos ficticios.
(async()=>{
 const browser=await chromium.launch({channel:"msedge",headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://127.0.0.1:4173");
 const yy=await page.evaluate(()=>iso().slice(2,4));
 await page.evaluate(()=>{
   db.clients.unshift({id:"20999999991",type:"ruc",name:"CLIENTE PRUEBA SUPERMIX"},{id:"20999999992",type:"ruc",name:"CLIENTE PRUEBA RACIEMSA"});
   db.quoteLibrary={issuers:[{id:"sac",name:"EMISOR SAC DE PRUEBA",ruc:"20000000001",lastNumber:900},{id:"pn",name:"EMISOR PN DE PRUEBA",ruc:"10000000001",lastNumber:5000}],
    profiles:{"20999999991":{segment:"supermix",issuer:"pn",format:"detailed",presentation:"base",overheadPercent:16,paymentDays:30,letter:true},
              "20999999992":{segment:"raciemsa",issuer:"pn",format:"standard",presentation:"base",paymentDays:30,contact:"Ing. Contacto Prueba",unitPrefix:"R-"}},
    costCatalog:[{group:"Materiales",desc:"Aditivo desengrasante",unit:"gl",price:60},{group:"Mano de obra",desc:"Técnico especializado primero",unit:"hora",price:18.75}],
    bankAccounts:[{holder:"TITULAR PRUEBA",bank:"BCP",currency:"Soles",account:"000-000",cci:"",preselect:true},{holder:"TITULAR PRUEBA 2",bank:"BBVA",currency:"Soles",account:"111-111",cci:""}]};
   render();
 });
 // Solo cotizaciones: sin menú lateral y con los tres tipos.
 assert.equal(await page.locator(".rail").isVisible(),false);
 for(const name of ["Cotización general","Cotización Supermix","Cotización Raciemsa"]) assert.equal(await page.getByRole("button",{name:new RegExp(name)}).count(),1);
 const download=async(file)=>{const [d]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"↓ Descargar PDF"}).click()]);await d.saveAs("test-results/"+file);return d.suggestedFilename();};

 // 1) Supermix: desglose con conceptos del catálogo, 16 %, sin IGV, formato carta.
 await page.getByRole("button",{name:/Cotización Supermix/}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"5001");
 await page.getByPlaceholder("Ej.: Ing. Juan Pérez").fill("Ing. Prueba Supermix");
 await page.getByPlaceholder("Ej.: Mantenimiento de radiador e intercooler").fill("Mantenimiento y reparación de radiador");
 await page.getByPlaceholder("Ej.: SMIX-334").fill("SMIX-999");
 const costSelect=page.locator(".cz-row select");
 await costSelect.selectOption({index:1});await costSelect.selectOption({index:2});
 await page.locator(".cz-lines input.cz-n").nth(2).fill("4");
 await page.locator(".cz-lines input.cz-n").nth(2).blur();
 assert.equal(await page.evaluate(()=>calc(czCurrent()).base),156.6);
 await page.locator(".cz-card select").filter({hasText:"Elegir servicio"}).selectOption("lx-supermix");
 assert.match(await page.locator("#cz-body").inputValue(),/agua presurizada/);
 assert.match(await download("cz-supermix.pdf"),new RegExp("^5001-"+yy));

 // 2) Raciemsa: contacto y prefijo de unidad ya puestos, sin IGV, misma serie del emisor.
 await page.getByRole("button",{name:"← Volver"}).click();
 await page.getByRole("button",{name:/Cotización Raciemsa/}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"5002");
 assert.equal(await page.getByPlaceholder("Ej.: Ing. Juan Pérez").inputValue(),"Ing. Contacto Prueba");
 assert.equal(await page.getByPlaceholder("Ej.: R-263").inputValue(),"R-");
 await page.getByPlaceholder("Ej.: R-263").fill("R-777");
 await page.locator(".cz-lines input:not(.cz-n)").first().fill("Mantenimiento, sondeo de radiador de H2O");
 await page.locator(".cz-lines input.cz-n").nth(1).fill("255");
 await page.getByRole("button",{name:"＋ Agregar fila"}).click();
 await page.locator(".cz-lines input:not(.cz-n)").nth(1).fill("Mantenimiento, reparación de intercooler");
 await page.locator(".cz-lines input.cz-n").nth(3).fill("298");
 await page.getByLabel("Descuento (S/ sin IGV)").fill("10");
 await page.locator(".cz-card select").filter({hasText:"Elegir servicio"}).selectOption("lx-radiador-intercooler");
 assert.equal(await page.evaluate(()=>calc(czCurrent()).base),543);
 assert.match(await download("cz-raciemsa.pdf"),new RegExp("^5002-"+yy));

 // 3) General con cliente nuevo: se registra al descargar; serie de la S.A.C. con número a mano.
 await page.getByRole("button",{name:"← Volver"}).click();
 await page.getByRole("button",{name:/Cotización general/}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"901");
 await page.locator("#cz-number").fill("950");await page.locator("#cz-number").dispatchEvent("change");
 await page.locator("#cz-ruc").fill("20888888881");
 await page.locator("#cz-name").fill("Transportes Prueba Nueva");
 await page.locator(".cz-lines input:not(.cz-n)").first().fill("Radiador de H2O importado");
 await page.locator(".cz-lines input.cz-n").nth(1).fill("1700");
 await page.getByPlaceholder("Ej.: Volvo FH").fill("Kenworth T800");
 await page.locator(".cz-card select").filter({hasText:"Elegir servicio"}).selectOption("lx-venta-radiador");
 assert.equal(await page.evaluate(()=>calc(czCurrent()).gross),2006);
 assert.match(await download("cz-general.pdf"),/^950-.* - TRANSPORTES PRUEBA NUEVA\.pdf$/);
 assert.equal(await page.evaluate(()=>db.clients.some(c=>c.id==="20888888881")),true);

 // La lista muestra las tres y «Copiar» crea una nueva con número nuevo.
 await page.getByRole("button",{name:"← Volver"}).click();
 const rows=await page.locator(".cz-list tbody tr").allInnerTexts();
 assert.ok(rows.slice(0,3).some(r=>r.includes("5001-"+yy))&&rows.slice(0,3).some(r=>r.includes("950-"+yy)));
 await page.locator(".cz-list tbody tr").filter({hasText:"5002-"+yy}).getByRole("button",{name:"Copiar"}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"5003");
 assert.equal(await page.getByPlaceholder("Ej.: R-263").inputValue(),"R-777");
 // Móvil sin desbordes.
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await page.screenshot({path:"test-results/cz-movil.png",fullPage:true});
 assert.deepEqual(errors,[]);
 await browser.close();console.log("PASS: cotizador de una página, Supermix, Raciemsa, general con cliente nuevo, copia, móvil.");
})().catch(e=>{console.error(e);process.exit(1)});
