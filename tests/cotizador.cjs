const {chromium}=require("playwright"),assert=require("node:assert/strict");
// Cotizador sobre la hoja: general, venta, Raciemsa y Supermix, con su PDF. Datos ficticios.
(async()=>{
 const browser=await chromium.launch({channel:"msedge",headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 // Sin carpeta elegida: el PDF va a Descargas (la carpeta se prueba aparte, al final).
 await page.addInitScript(()=>{window.showDirectoryPicker=undefined;});
 await page.goto("http://127.0.0.1:4173");
 const yy=await page.evaluate(()=>iso().slice(2,4));
 await page.evaluate(()=>{
   db.clients.unshift({id:"20999999991",type:"ruc",name:"CLIENTE PRUEBA SUPERMIX"},{id:"20999999992",type:"ruc",name:"CLIENTE PRUEBA RACIEMSA"});
   db.quoteLibrary={issuers:[{id:"sac",name:"EMISOR SAC DE PRUEBA",ruc:"20000000001",lastNumber:900,lines:["Dirección de prueba 1","www.ejemplo.test"]},{id:"pn",name:"EMISOR PN DE PRUEBA",ruc:"10000000001",lastNumber:5000,lines:["Dirección de prueba 2"]}],
    profiles:{"20999999991":{segment:"supermix",issuer:"pn",format:"detailed",presentation:"base",overheadPercent:16,paymentDays:30,letter:true},
              "20999999992":{segment:"raciemsa",issuer:"pn",format:"standard",presentation:"base",paymentDays:30,contact:"Ing. Contacto Prueba",contacts:["Ing. Contacto Prueba","Ing. Segundo Prueba"],unitPrefix:"R-"}},
    costCatalog:[{group:"Materiales",desc:"Aditivo desengrasante",unit:"gl",price:60},{group:"Mano de obra",desc:"Técnico especializado primero",unit:"hora",price:18.75}],
    linePrices:[{desc:"Mantenimiento, reparación de intercooler",price:250,raciemsa:290},{desc:"Radiador de H2O importado",price:2000,models:{"T800":2100}}],
    seller:{name:"Asesora Prueba",email:"prueba@ejemplo.test",phone:"900000000"},
    bankAccounts:[{holder:"TITULAR PRUEBA",bank:"BCP",currency:"Soles",account:"000-000",cci:"",preselect:true},{holder:"TITULAR PRUEBA 2",bank:"BBVA",currency:"Soles",account:"111-111",cci:""},{holder:"LEXSAN PRUEBA",bank:"BBVA",currency:"Soles",account:"222-222",cci:"",issuer:"sac"}]};
   render();
 });
 assert.equal(await page.locator(".rail").isVisible(),false);
 const download=async(file)=>{const [d]=await Promise.all([page.waitForEvent("download",{timeout:60000}),page.getByRole("button",{name:"↓ Descargar PDF"}).click()]);await d.saveAs("test-results/"+file);return d.suggestedFilename();};
 const sheet=n=>page.locator(".cz-paper .sheet").nth(n);

 // 1) Raciemsa: RUC 20 aunque el perfil diga pn; membrete, serie y cuentas de la S.A.C., contacto y R- ya puestos, solo base imponible.
 await page.getByRole("button",{name:/Cotización Raciemsa/}).click();
 assert.equal(await page.locator(".cz-paper .sheet").count(),2);
 assert.equal(await page.locator("#cz-number").inputValue(),"901");
 assert.equal(await sheet(0).locator(".lh-sac").count(),1);
 assert.match(await sheet(0).locator(".lh-right").innerText(),/EMISOR SAC DE PRUEBA\s*RUC:20000000001/);
 assert.equal(await page.evaluate(()=>/EMISOR PN|lh-pn|ft-pn/.test(czSheets(czCurrent(),"pdf"))),false);
 assert.deepEqual(await page.evaluate(()=>czCurrent().quote.bankAccounts.map(a=>a.account)),["222-222"]);
 assert.equal(await sheet(0).getByPlaceholder("Ing. Nombre").inputValue(),"Ing. Contacto Prueba");
 // Raciemsa: se elige entre sus dos ingenieros.
 await sheet(0).locator(".cz-mini").selectOption("Ing. Segundo Prueba");
 assert.equal(await sheet(0).getByPlaceholder("Ing. Nombre").inputValue(),"Ing. Segundo Prueba");
 await sheet(1).getByPlaceholder("R-___").fill("R-777");
 await sheet(0).getByPlaceholder("Descripción del trabajo o producto").first().fill("Mantenimiento, sondeo de radiador de H2O");
 await sheet(0).locator(".sh-items input.ed-r").first().fill("255");
 await page.getByRole("button",{name:"＋ Agregar fila"}).click();
 await sheet(0).getByPlaceholder("Descripción del trabajo o producto").nth(1).fill("Mantenimiento, reparación de intercooler");
 // Precio usual del catálogo, según el cliente.
 assert.equal(await sheet(0).locator(".sh-items input.ed-r").nth(1).inputValue(),"S/ 290.00");
 await sheet(0).locator(".sh-items input.ed-r").nth(1).fill("298");
 await sheet(0).locator(".sh-totals input").fill("10");
 assert.equal(await page.locator("#cz-t-base").innerText(),"S/ 543.00");
 assert.equal(await page.locator("#cz-t-igv").count(),0);
 assert.equal(await page.locator("#cz-preview-igv").innerText(),"S/ 97.74");
 assert.equal(await page.locator("#cz-preview-total").innerText(),"S/ 640.74");
 assert.match(await page.locator("#cz-filename").inputValue(),/Ing\. Segundo Prueba\.pdf$/);
 assert.equal(await page.evaluate(()=>/cz-tax-preview|cz-preview-total|Referencia interna/.test(czSheets(czCurrent(),"pdf"))),false);
 // La segunda hoja se llenó sola con el servicio de radiador e intercooler (lista de la asesora).
 assert.match(await sheet(1).locator(".sh-item input").first().inputValue(),/REPARACIÓN DE RADIADOR DE H2O E INTERCOOLER/);
 assert.ok((await sheet(1).locator(".sh-list li").count())>8);
 assert.match(await sheet(1).locator(".sh-notes").innerText(),/costos calculados son variables/);
 // Notas frecuentes: se marcan y se agregan.
 await sheet(1).locator(".cz-findings label").filter({hasText:"fugas en panal"}).locator("input").check();
 assert.match(await sheet(1).locator(".sh-notes").innerText(),/El intercooler presenta fugas en panal/);
 assert.equal(await sheet(0).locator(".sh-items tbody tr").first().locator("input").nth(1).inputValue(),"R-777");
 assert.match(await download("cz-raciemsa.pdf"),new RegExp("^COTIZACION Nº901-"+yy+" .* - CLIENTE PRUEBA RACIEMSA - Ing\\. Segundo Prueba\\.pdf$"));

 // 2) Supermix: desglose con conceptos del catálogo, 16 %, precio total sin IGV.
 await page.getByRole("button",{name:"← Volver"}).click();
 await page.getByRole("button",{name:/Cotización Supermix/}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"5001-"+yy);
 await sheet(0).getByPlaceholder("Ing. Nombre").fill("Ing. Prueba Supermix");
 await sheet(0).getByPlaceholder("MANTENIMIENTO Y REPARACION DE RADIADOR DE H2O").fill("Mantenimiento y reparación de radiador de H2O");
 await sheet(0).getByPlaceholder("SMIX-___").fill("SMIX-999");
 const pick=sheet(0).locator(".cz-under select");
 await pick.selectOption("cat:0");await pick.selectOption("cat:1");
 await sheet(0).locator(".sm-cost tbody tr").filter({hasText:"3.01"}).locator("input.ed-c").nth(1).fill("4");
 assert.equal(await page.locator("#cz-t-price").innerText(),"156.60");
 // El IGV y el total con IGV se ven solo en pantalla, como en Raciemsa.
 assert.equal(await page.locator("#cz-preview-igv").innerText(),"S/ 28.19");
 assert.equal(await page.locator("#cz-preview-total").innerText(),"S/ 184.79");
 assert.equal(await page.evaluate(()=>/cz-tax-preview|cz-preview|Referencia interna|184\.79/.test(czSheets(czCurrent(),"pdf"))),false);
 await sheet(1).locator(".cz-tplbar select").selectOption("lx-supermix");
 assert.match(await sheet(1).locator("ol.sh-list").innerText(),/agua presurizada/);
 // El código se escribe a mano; vacío vuelve al siguiente de la serie.
 const code=async v=>{await page.locator("#cz-number").fill(v);await page.locator("#cz-number").blur();return page.locator("#cz-number").inputValue();};
 assert.equal(await code("SMX 14/B"),"SMX 14/B");
 assert.match(await page.locator("#cz-filename").inputValue(),/^COTIZACION NºSMX 14 B /);
 assert.equal(await code(""),"5001-"+yy);
 assert.match(await download("cz-supermix.pdf"),new RegExp("^COTIZACION Nº5001-"+yy));
 // Ya descargada, el código se puede corregir y la serie sigue igual.
 assert.equal(await code("SMX-014"),"SMX-014");
 assert.equal(await page.locator(".cz-bar-title .cz-no").innerText(),"N.º SMX-014");
 assert.match(await download("cz-supermix-codigo.pdf"),/^COTIZACION NºSMX-014 /);
 assert.match(await page.evaluate(()=>czSheets(czCurrent(),"pdf")),/<b>SMX-014<\/b>/);
 assert.equal(await code("5001"),"5001-"+yy);
 assert.equal(await code("N° 5001 - 20"+yy),"5001-"+yy);
 assert.equal(await code("5001-"+yy),"5001-"+yy);
 // Supermix sigue la serie de la persona natural; Raciemsa, la de la S.A.C.
 assert.deepEqual(await page.evaluate(async()=>{
   const before=db.tickets.length,last=db.quoteLibrary.issuers[1].lastNumber,out=[];
   const add=async(type,n)=>{const t=czBlank(type);czUseClient(t,czSegmentClient(type));db.tickets.push(t);if(n)t.quote.number=n;else await ensureQuoteNumber(t);out.push(t.quote.number.split("-")[0]);};
   await add("supermix","7023");for(const type of ["raciemsa","raciemsa","supermix","raciemsa"])await add(type);
   db.tickets.splice(before);db.quoteLibrary.issuers[1].lastNumber=last;return out;}),["7023","902","903","7024","904"]);
 // Raciemsa anterior con la persona natural: lo emitido queda igual; su copia y un borrador pasan al RUC 20.
 assert.deepEqual(await page.evaluate(()=>{
   const before=db.tickets.length,now=cz.id,make=number=>{const t=czBlank("raciemsa");czUseClient(t,czSegmentClient("raciemsa"));Object.assign(t.quote,{number,issuerId:"pn",nextNumber:4990,bankAccounts:[{holder:"TITULAR PRUEBA",bank:"BCP",account:"000-000"}]});if(number)Object.assign(t.quote,{issuerName:"EMISOR PN DE PRUEBA",issuerRuc:"10000000001"});db.tickets.push(t);return t;};
   const see=t=>{const html=czSheets(t,"pdf");return [/lh-pn/.test(html),/RUC:10000000001/.test(html),/RUC:20000000001/.test(html),t.quote.bankAccounts.map(a=>a.account).join(),t.quote.number||czNextLabel(t).split("-")[0]];};
   const old=make("4990-26"),draft=make("");czOpen(old.id);const a=see(old);czOpen(draft.id);const b=see(draft);czCopy(old.id);const c=see(czCurrent());
   czLeave();db.tickets.splice(before);czOpen(now);return [a,b,c];}),[[true,true,false,"000-000","4990-26"],[false,false,true,"222-222","902"],[false,false,true,"222-222","902"]]);
 // Páginas del PDF: con fotos no sale una página extra casi en blanco.
 const pages=file=>(require("node:fs").readFileSync("test-results/"+file,"latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
 assert.equal(pages("cz-supermix.pdf"),2);
 const photos=n=>page.evaluate(n=>{const c=document.createElement("canvas");c.width=480;c.height=340;c.getContext("2d").fillRect(0,0,480,340);quotePhotos.set(czCurrent(),Array(n).fill(c.toDataURL("image/jpeg")));},n);
 await photos(2);await download("cz-supermix-fotos.pdf");assert.equal(pages("cz-supermix-fotos.pdf"),2);
 // Con muchas fotos sigue en otra hoja, con su membrete, las condiciones y las cuentas.
 await photos(6);await download("cz-supermix-6fotos.pdf");assert.equal(pages("cz-supermix-6fotos.pdf"),3);
 const last=await page.evaluate(()=>{const h=document.createElement("div");h.className="cz-export";h.innerHTML=czSheets(czCurrent(),"pdf");document.body.append(h);czPaginate(h);const s=[...h.querySelectorAll(".sheet")],r={heights:s.map(x=>x.getBoundingClientRect().height),photos:h.querySelectorAll(".sh-photos img").length,text:s.at(-1).innerText,lh:!!s.at(-1).querySelector(".lh")};h.remove();return r;});
 assert.deepEqual(last.heights,[1123,1123,1123]);assert.equal(last.photos,6);assert.ok(last.lh);assert.match(last.text,/CONDICIONES[\s\S]*Forma de Pago[\s\S]*NO SE ACEPTAN CAMBIOS/);
 await photos(0);

 // 3) General: cliente nuevo, número escrito a mano, total con IGV.
 await page.getByRole("button",{name:"← Volver"}).click();
 await page.getByRole("button",{name:/Cotización general/}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"902");
 await page.locator("#cz-number").fill("950");await page.locator("#cz-number").dispatchEvent("change");
 await page.locator("#cz-ruc").fill("20888888881");
 await page.locator("#cz-name").fill("Transportes Prueba Nueva");
 await sheet(0).getByPlaceholder("Descripción del trabajo o producto").first().fill("Radiador de H2O importado");
 assert.equal(await sheet(0).locator(".sh-items input.ed-r").first().inputValue(),"S/ 2,000.00");
 await sheet(0).locator(".sh-items input.ed-r").first().fill("1700");
 await sheet(0).getByPlaceholder("MARCA Y MODELO (ej.: VOLVO FH)").fill("Kenworth T800");
 assert.equal(await page.locator("#cz-t-gross").inputValue(),"S/ 2,006.00");
 // Total redondo con IGV: se escribe 2000 y se calcula el precio sin IGV.
 await page.locator("#cz-t-gross").click();await page.locator("#cz-t-gross").fill("2000");await page.locator("#cz-t-gross").blur();
 assert.equal(await sheet(0).locator(".sh-items input.ed-r").first().inputValue(),"S/ 1,694.92");
 assert.equal(await page.locator("#cz-t-igv").innerText(),"S/ 305.08");
 assert.equal(await page.locator("#cz-t-gross").inputValue(),"S/ 2,000.00");
 // Foto pegada: va dentro del cuadro de precios, con la marca debajo (como en sus cotizaciones).
 await page.evaluate(()=>{const c=document.createElement("canvas");c.width=480;c.height=340;const g=c.getContext("2d");const gr=g.createLinearGradient(0,0,480,340);gr.addColorStop(0,"#9aa4ad");gr.addColorStop(1,"#4b555e");g.fillStyle=gr;g.fillRect(0,0,480,340);g.strokeStyle="#ddd";for(let x=20;x<460;x+=12){g.beginPath();g.moveTo(x,30);g.lineTo(x,310);g.stroke();}g.fillStyle="#fff";g.font="bold 28px Arial";g.fillText("FOTO DE PRUEBA",110,180);addQuotePhoto(czCurrent(),c.toDataURL("image/jpeg",.85));czRender();});
 assert.equal(await sheet(0).locator(".sh-items .sh-cellphotos img").count(),1);
 assert.equal(await sheet(1).locator("img:not(.lh-logo img)").count(),0);
 // NOTA 01 fija en la general, aunque la tabla aún no tenga un servicio reconocido.
 assert.match(await sheet(1).locator(".sh-notes li").first().innerText(),/^Los costos calculados son variables/);
 assert.match(await sheet(1).locator(".cz-tplbar").innerText(),/Si no se reconoció, elige aquí/);
 await sheet(1).locator(".cz-tplbar select").selectOption("lx-rad-rep");
 assert.match(await sheet(1).locator(".sh-item input").first().inputValue(),/EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H2O/);
 // Ya llenada: no se vuelve a elegir, solo se confirma.
 assert.match(await sheet(1).locator(".cz-tpl-ok").innerText(),/Llenada con Radiador – reparación/);
 // Descripciones de la lista o escritas a mano que no son exactas también se reconocen.
 assert.deepEqual(await page.evaluate(()=>["Mantenimiento, sondeo de core (radiador)","mantto radiador","Reparacion de intercooler","Evaluacion enfriador de aceite","Venta de radiador importado"].map(czCanonical)),
  [["Mantenimiento, reparación de radiador de H2O"],["Mantenimiento de radiador de H2O"],["Mantenimiento, reparación de intercooler"],["Mantenimiento de enfriador de aceite"],[]]);
 // Cada servicio de la lista de la asesora (18/12/2026), escrito en una sola fila, llena el que le toca.
 const asked={
  "EVALUACIÓN DE RADIADOR DE H20":"rad-eval","EVALUACIÓN, MANTENIMIENTO DE RADIADOR DE H2O":"rad-mant","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H20":"rad-rep",
  "EVALUACIÓN, MANTENIMIENTO DE INTERCOOLER":"ic-mant","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE INTERCOOLER":"ic-rep",
  "EVALUACIÓN Y  MANTENIMIENTO DE RADIADOR DE H2O E INTERCOOLER":"rad-ic-mant","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE RADIADOR DE H2O Y INTERCOOLER":"rad-ic-rep",
  "EVALUACIÓN Y MANTENIMIENTO DE RADIADOR DE H2O Y REPARACIÓN DE INTERCOOLER":"rad-mant-ic-rep","EVALUACIÓN Y MANTENIMIENTO DE INTERCOOLER  Y REPARACIÓN DE RADIADOR":"ic-mant-rad-rep",
  "Cambio de colector, mantenimiento, sondeo, reparación de radiador de h20":"colector-superior-solo","VENTA DE COLECTOR O TANQUE SUPERIOR DE RADIADOR DE H20":"colector-superior-solo","VENTA DE COLECTOR O TANQUE INFERIOR DE RADIADOR DE H2O":"colector-inferior-solo",
  "EVALUACIÓN Y MANTENIMIENTO DE ENFRIADOR DE ACEITE":"enfriador-mant","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE ENFRIADOR DE ACEITE A/C":"enfriador-ac","EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE ENFRIADOR DE ACEITE DE CAJA DE CAMBIOS":"enfriador-caja-cambios",
  "EVALUACIÓN Y MANTENIMIENTO DE ENFRIADOR DE CAJA":"enfriador-caja-mant","EVALUACIÓN, MANTENIMIENTO Y REPARACION DE ENFRIADOR DE CAJA":"enfriador-caja","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE CONDENSADOR DE AIRE":"condensador","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE PANEL ENFRIADOR":"panel-enfriador",
  "Cambio de colector, mantenimiento, sondeo, reparación de radiador de h2o y reparación de intercooler":"colector-superior","Cambio de colector, mantenimiento, sondeo , reparación de radiador de h2o y mantenimiento de intercooler":"colector-inferior",
  "VENTA DE COLECTOR O TANQUE INFERIOR DE RADIADOR DE H2O Y MANTENIMIENTO DE INTERCOOLER":"colector-inferior","CAMBIO DE COLECTOR O TANQUE SUPERIOR Y INFERIOR DE RADIADOR DE H20 Y REPARACIÓN DE INTERCOOLER":"colector-ambos",
  "EVALUACIÓN, MANTENIMIENTO, REPARACIÓN DE INTERCOOLER Y DESMONTAJE MONTAJE DE RADIADOR COMPLETO":"ic-desmontaje","EVALUACIÓN DE RADIADOR DE H2O-DESCARTADO Y REPARACIÓN DE INTERCOOLER":"descarte",
  "EVALUACION, MANTENIMIENTO, REPARACION DE TANQUE DE COMBUSTIBLE":"tanque-combustible","EVALUACIÓN, MANTENIMIENTO Y REPARACIÓN DE TANQUE DE AIRE":"tanque-aire",
  "Venta de enfriador de aceite":null,"Panal de intercooler importado":null,
 };
 const service=lines=>page.evaluate(lines=>czBestService({quote:{lines:lines.map(desc=>({desc}))}})?.id.slice(3)||null,lines);
 for(const [desc,id] of Object.entries(asked)) assert.equal(await service([desc]),id,desc);
 // En filas separadas da lo mismo, y cada opción de la lista o título se reconoce a sí mismo.
 assert.equal(await service(["Mantenimiento de radiador de H2O","Mantenimiento, reparación de intercooler"]),"rad-mant-ic-rep");
 assert.equal(await service(["Colector o tanque superior de radiador de H2O","Mantenimiento, reparación de radiador de H2O"]),"colector-superior-solo");
 assert.deepEqual(await page.evaluate(()=>LexQuoteTemplates.templates.filter(x=>x.match.length&&x.id!=="lx-rad-ic-rep-tanque").flatMap(x=>[x.title,...(x.options||[])].map(desc=>[desc,x.id,czBestService({quote:{lines:[{desc}]}})?.id])).filter(([,a,b])=>a!==b)),[]);
 // La primera descarga registra al cliente sin cambiar cuentas ni condiciones editadas.
 await page.evaluate(()=>{const t=czCurrent();t.quote.bankAccounts=[{holder:"CUENTA ELEGIDA",bank:"BBVA",currency:"Soles",account:"999-999",cci:"CCI EDITADA"}];t.quote.conditions.payment="Condición personalizada";czRender();});
 assert.match(await download("cz-general.pdf"),/^COTIZACION Nº950-.* - TRANSPORTES PRUEBA NUEVA\.pdf$/);
 assert.equal(await page.evaluate(()=>czCurrent().quote.bankAccounts[0].account),"999-999");
 assert.equal(await page.evaluate(()=>czCurrent().quote.conditions.payment),"Condición personalizada");
 assert.match(await page.evaluate(()=>czSheets(czCurrent(),"pdf")),/999-999/);
 assert.equal(await page.evaluate(()=>db.clients.some(c=>c.id==="20888888881")),true);

 // 4) Venta: una sola hoja, con nota, garantía y cuentas; el precio sale del historial de la S.A.C.
 await page.getByRole("button",{name:"← Volver"}).click();
 const listed=await page.locator(".cz-list tbody tr").count();
 await page.getByRole("button",{name:/Cotización general/}).click();
 await page.getByRole("button",{name:"← Volver"}).click();
 assert.equal(await page.locator(".cz-list tbody tr").count(),listed,"abrir y volver no deja borradores vacíos");
 await page.getByRole("button",{name:/Cotización de venta/}).click();
 assert.equal(await page.locator(".cz-paper .sheet").count(),1);
 assert.equal(await sheet(0).getByPlaceholder("Descripción del trabajo o producto").first().inputValue(),"Radiador de H2O importado");
 assert.equal(await sheet(0).locator(".sh-items input.ed-r").first().inputValue(),"S/ 1,694.92");
 assert.match(await sheet(0).locator(".sh-saleblock").innerHTML(),/06 MESES POR DEFECTO/);
 assert.equal(await sheet(0).locator(".bk").count(),1);
 await page.locator("#cz-ruc").fill("20888888881");
 assert.match(await download("cz-venta.pdf"),new RegExp("^COTIZACION Nº951-"+yy+" VENTA DE RADIADOR DE H2O IMPORTADO - TRANSPORTES PRUEBA NUEVA\.pdf$"));
 // Garantía vacía: no sale en el PDF.
 assert.equal(await page.evaluate(()=>{const t=czCurrent();t.quote.sale.warranty="";return /GARANTIA/.test(czSheets(t,"pdf"));}),false);

 // Pestañas por tipo.
 await page.getByRole("button",{name:"← Volver"}).click();
 await page.getByRole("tab",{name:/Venta/}).click();
 assert.equal(await page.locator(".cz-list tbody tr").count(),1);
 await page.getByRole("tab",{name:/Todas/}).click();

 // Historial por unidad: R-777 ya se cotizó; se usan sus ítems y el precio sale del historial.
 await page.getByRole("button",{name:/Cotización Raciemsa/}).click();
 assert.equal(await page.locator("#cz-history").isVisible(),false);
 await sheet(1).getByPlaceholder("R-___").fill("R-777");
 assert.match(await page.locator("#cz-history").innerText(),new RegExp("901-"+yy));
 await page.getByRole("button",{name:"Usar sus ítems"}).click();
 assert.equal(await sheet(0).locator(".sh-items tbody tr:not(.sh-fill)").count(),2);
 assert.equal(await page.locator("#cz-t-base").innerText(),"S/ 543.00");
 await page.getByRole("button",{name:"＋ Agregar fila"}).click();
 await sheet(0).getByPlaceholder("Descripción del trabajo o producto").nth(2).fill("Mantenimiento, sondeo de radiador de H2O");
 assert.equal(await sheet(0).locator(".sh-items input.ed-r").nth(2).inputValue(),"S/ 255.00");

 // Borradores: se pueden eliminar (con número, no).
 await page.getByRole("button",{name:"← Volver"}).click();
 const before=await page.locator(".cz-list tbody tr").count();
 // También las que tienen número.
 assert.equal(await page.locator(".cz-list tbody tr").filter({hasText:"901-"+yy}).getByRole("button",{name:"Eliminar"}).count(),1);
 page.once("dialog",d=>d.accept());
 await page.locator(".cz-list tbody tr").filter({hasText:"Borrador"}).first().getByRole("button",{name:"Eliminar"}).click();
 assert.equal(await page.locator(".cz-list tbody tr").count(),before-1);

 // Lista y copia.
 await page.locator(".cz-list tbody tr").filter({hasText:"901-"+yy}).getByRole("button",{name:"Copiar"}).click();
 assert.equal(await page.locator("#cz-number").inputValue(),"952");
 // Carpeta elegida para Raciemsa: el PDF se guarda ahí (selector de carpetas simulado).
 await page.evaluate(()=>{window.__saved=[];const files=new Set();window.showDirectoryPicker=async()=>({name:"Raciemsa-PRUEBA",
   queryPermission:async()=>"granted",requestPermission:async()=>"granted",
   getFileHandle:async(n,o)=>{if(!files.has(n)&&!o?.create)throw new DOMException("no","NotFoundError");files.add(n);return{createWritable:async()=>({write:async b=>window.__saved.push([n,b.size]),close:async()=>{}})};}});czRender();});
 await page.getByRole("button",{name:"↓ Descargar PDF"}).click();
 await page.waitForFunction(()=>window.__saved.length===1,null,{timeout:60000});
 assert.match(await page.evaluate(()=>window.__saved[0][0]),new RegExp("^COTIZACION Nº952-"+yy));
 assert.ok(await page.evaluate(()=>window.__saved[0][1])>10000);
 assert.equal(await page.locator("#cz-folder-name").innerText(),"Raciemsa-PRUEBA");
 // Una carpeta recordada se puede reemplazar, y se usa el nombre editado.
 await page.evaluate(()=>{window.showDirectoryPicker=async()=>({name:"Otra carpeta",queryPermission:async()=>"granted",requestPermission:async()=>"granted",getFileHandle:async(n,o)=>{if(!o?.create)throw new DOMException("no","NotFoundError");return{createWritable:async()=>({write:async b=>window.__saved.push([n,b.size,"Otra carpeta"]),close:async()=>{}})};}});});
 await page.getByRole("button",{name:"Cambiar carpeta",exact:true}).click();
 await page.waitForFunction(()=>document.getElementById("cz-folder-name")?.textContent==="Otra carpeta",null,{timeout:5000});
 await page.locator("#cz-filename").fill("Cotización personalizada.pdf");
 await page.locator("#cz-filename").blur();
 await page.getByRole("button",{name:"↓ Descargar PDF"}).click();
 await page.waitForFunction(()=>window.__saved.length===2,null,{timeout:60000});
 assert.equal(await page.evaluate(()=>window.__saved[1][0]),"Cotización personalizada.pdf");
 assert.equal(await page.evaluate(()=>window.__saved[1][2]),"Otra carpeta");
 // Cancelar el selector conserva la carpeta anterior.
 await page.evaluate(()=>{window.showDirectoryPicker=async()=>{throw new DOMException("cancelado","AbortError")};});
 await page.getByRole("button",{name:"Cambiar carpeta",exact:true}).click();
 assert.equal(await page.locator("#cz-folder-name").innerText(),"Otra carpeta");
 // Nunca va a Descargas sin preguntar: ventana cancelada, permiso negado o carpeta que ya no existe.
 const notices=[];let answer=false,downloads=0;const onDialog=d=>{notices.push(d.message());return answer?d.accept():d.dismiss();},onDownload=()=>downloads++;
 page.on("dialog",onDialog);page.on("download",onDownload);
 const press=async()=>{await page.evaluate(()=>czPdf());await page.waitForTimeout(300);};
 for (const [setup,text] of [["cancel",/No se eligió una carpeta/],["denied",/no dio permiso/],["missing",/No se pudo guardar en la carpeta/]]) {
   await page.evaluate(setup=>{const type=czTypeOf(czCurrent());delete czFolders[type];czFolderGet=async k=>czFolders[k]||null;czFolderSkip(type,false);
     window.showDirectoryPicker=async()=>{if(setup==="cancel")throw new DOMException("x","AbortError");const p=setup==="denied"?"denied":"granted";return{name:"Carpeta X",queryPermission:async()=>p,requestPermission:async()=>p,getFileHandle:async()=>{throw new DOMException("x","NotFoundError")}}};},setup);
   answer=false;notices.length=0;downloads=0;await press();
   assert.equal(notices.length,1,setup);assert.match(notices[0],text);assert.equal(downloads,0,setup);
   assert.match(await page.locator("#cz-error").innerText(),/No se (descargó|guardó) el PDF/);
   answer=true;await press();assert.equal(downloads,1,setup);
 }
 page.off("dialog",onDialog);page.off("download",onDownload);
 // Todos los tipos llevan empresa y persona en el archivo.
 assert.equal(await page.evaluate(()=>{const t=structuredClone(czCurrent());delete t.quote.pdfFilename;t.quote.czType="general";return / - CLIENTE PRUEBA RACIEMSA - Ing\. Segundo Prueba\.pdf$/.test(czFilename(t))}),true);
 await page.screenshot({path:"test-results/cz-descarga.png",fullPage:false});
 assert.equal(await page.evaluate(()=>{const id=czCurrent().id;czCopy(id);return !!czCurrent().quote.pdfFilename}),false);
 // Supermix nueva arranca con el juego típico del catálogo.
 const typical=await page.evaluate(()=>{db.quoteLibrary.costSets=[{id:"rad",label:"Radiador",default:true,items:[{group:"Equipos utilizados",desc:"Compresora",unit:"hora",qty:1,price:15},{group:"Mano de obra",desc:"Técnico especializado primero",unit:"hora",qty:8,price:18.75}]}];czBack();czNew("supermix");return czCurrent().quote.lines.map(l=>l.desc+":"+l.qty).join(",");});
 assert.equal(typical,"Compresora:1,Técnico especializado primero:8");
 assert.equal(await page.locator("#cz-t-sum").innerText(),"165.00");
 await page.screenshot({path:"test-results/cz-hoja.png",fullPage:true});
 // General y venta: nombre suficiente, sin inventar documento ni ficha de cliente.
 await page.evaluate(()=>{window.showDirectoryPicker=undefined;czBack();});
 for (const type of ["general","venta"]) {
   await page.evaluate(type=>czNew(type),type);
   await page.locator("#cz-name").fill("Cliente sin documento " + type);
   await sheet(0).getByPlaceholder("Descripción del trabajo o producto").first().fill("Radiador de prueba");
   await sheet(0).locator(".sh-items input.ed-r").first().fill("100");
   assert.equal(await page.locator("#cz-ruc").inputValue(),"");
   const count=await page.evaluate(()=>db.clients.length);
   assert.match(await download("cz-sin-documento-"+type+".pdf"),new RegExp("Cliente sin documento " + type));
   assert.equal(await page.evaluate(()=>db.clients.length),count);
   assert.equal(await page.evaluate(()=>czClientBlock(czCurrent(),"pdf",czTypeOf(czCurrent())).ruc),"<span></span>");
   await page.getByRole("button",{name:"← Volver"}).click();
   assert.equal(await page.locator(".cz-list tbody tr").filter({hasText:"Cliente sin documento "+type}).count(),1);
 }
 // Sin empresa: basta la persona, o ningún nombre. Con RUC pero sin nombre no se crea una ficha.
 for (const [person,ruc,end] of [["Juan Prueba","","RADIADOR DE PRUEBA - Juan Prueba\.pdf$"],["","","RADIADOR DE PRUEBA\.pdf$"],["","20777777771","RADIADOR DE PRUEBA\.pdf$"]]) {
   await page.evaluate(()=>czNew("general"));
   if(person) await page.locator("#cz-contact").fill(person);
   if(ruc) await page.locator("#cz-ruc").fill(ruc);
   await sheet(0).getByPlaceholder("Descripción del trabajo o producto").first().fill("RADIADOR DE PRUEBA");
   await sheet(0).locator(".sh-items input.ed-r").first().fill("100");
   const count=await page.evaluate(()=>db.clients.length);
   assert.match(await download("cz-sin-empresa.pdf"),new RegExp(end));
   assert.equal(await page.evaluate(()=>db.clients.length),count);
   assert.equal(await page.locator("#cz-ruc").inputValue(),ruc);
   await page.getByRole("button",{name:"← Volver"}).click();
   assert.ok(await page.locator(".cz-list tbody tr").filter({hasText:person||"Sin nombre"}).count()>=1);
 }
 await page.reload();
 assert.equal(await page.locator(".cz-list tbody tr").filter({hasText:"Cliente sin documento general"}).count(),1);
 assert.deepEqual(errors,[]);
 await browser.close();console.log("PASS: hoja editable general, venta, Raciemsa y Supermix; servicio automático, contactos, pestañas, borradores, carpeta y PDF.");
})().catch(e=>{console.error(e);process.exit(1)});
