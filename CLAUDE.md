# Portal LEXSAN Radiadores S.A.C.

Cotizador de LEXSAN (Arequipa). Desde el 28/11/2026 el portal muestra **solo cotizaciones**: una pantalla con cuatro tipos (general, venta, Supermix, Raciemsa) y la lista de cotizaciones con pestañas por tipo, y la cotización se edita **directamente sobre la hoja**, con el mismo diseño del PDF real de cada tipo (general, venta y, desde el 02/01/2027, Raciemsa con membrete S.A.C.; la venta es una sola hoja; Supermix con membrete de la persona natural). El PDF se genera desde la misma plantilla en modo solo lectura y se convierte con `assets/js/pdf-export.js` (jsPDF + html2canvas, empaquetado por esbuild y cargado al descargar). Lo arma `assets/js/cotizador.js` (cargado al final; reemplaza `render`, `go`, `openTicket` y `renderTicketModal`) con `assets/css/cotizador.css`. Los demás módulos heredados (seguimiento, facturación, inventario, gastos, reportes) siguen en el código pero no se muestran; no reintroducir menús ni ventanas sin que lo pidan. El usuario pidió explícitamente simplicidad: evitar botones, opciones y ventanas extra. Lo inició Codex (OpenAI); desde el 16/11/2026 lo continúa Claude Code. Todo el trabajo y la comunicación van en español.

## Stack

### Inventario visual (04/12/2026)

Por pedido del usuario, el portal pasó a tener dos secciones: **Cotizaciones** e **Inventario** (luego se sumó Seguimiento). Se conserva el cotizador sobre la hoja. El inventario permite foto desde cámara/galería, título, código opcional autogenerado, marca, camión compatible y descripción; cantidades por zona y nivel, entradas y salidas con motivo, fecha y usuario. Un producto agotado conserva su ficha. Gerencia y administración editan; técnicos solo consultan. No reactivar otros módulos heredados.

- `assets/js/inventario.js`, `assets/css/inventario.css`: interfaz y fotos; `assets/js/inventory-domain.js`: movimientos y ubicaciones. Desde el 15/12/2026 el inventario abre con una **ventana por tipo** (Radiadores, Intercoolers, Tinas, Insumos; un tipo nuevo aparece solo con su primer producto): se entra a una ventana y recién ahí se ven los productos — piezas como tarjetas con foto, insumos como relación simple agrupada por su categoría del conteo (Soldadura, Químicos, EPP…; «¿?» cuando la cantidad está por confirmar). El buscador de la portada busca en todo; dentro de una ventana, solo en ella. Guardar un producto te deja en su ventana. Ya no hay filtro de tipos.
- Las fotos van en Firestore, no en Storage (decisión del 07/12/2026: Storage no está activado y exige el plan Blaze con tarjeta). Cada foto es un documento aparte en `organizations/lexsan/inventoryPhotos/`, reducida a 1000 px y unos 150 KB (las reglas rechazan más de 400 KB); la ficha guarda la ruta en `imagePath`. Cada equipo la descarga una vez y la conserva en IndexedDB, donde también están las fotos del modo local. No están incluidas en el respaldo JSON.
- Publicar las fotos requiere desplegar **firestore:rules** antes que hosting, con la autorización habitual, y luego probar cámara y subida real desde el celular. `storage.rules` queda sin uso.
- Prueba de interfaz: `node tests/inventario.cjs` con el servidor local y Edge. `npm test` incluye reglas de movimientos del inventario.
- Aumentar y restar (29/12/2026, `invStep`): flechas en cada tarjeta para sumar o restar 1; varios toques seguidos son un solo movimiento («Ajuste desde la tarjeta»). Con varias ubicaciones, o ninguna, abre la ficha para elegirla.
- No hay descuento automático al cotizar: las entradas/salidas se registran explícitamente en Inventario. Las cantidades por ubicación y el total se guardan juntos, con el control de revisiones existente.
- Compras (15/12/2026, `assets/js/compras.js`): botón «Registrar compra» en Inventario. Se adjunta la factura (foto o PDF): el portal lee el **QR de SUNAT** (jsQR en `assets/vendor/jsqr`; las facturas llegan escaneadas sin texto, así que no hay OCR) y llena RUC, serie-número y fecha de emisión; los productos se confirman a mano (existentes o nuevos). Cada línea guarda una entrada con nota «Compra F001-… · PROVEEDOR · cód. X · llegó dd/mm/aaaa», los campos `supplier/ref/arrived/invoice` y la imagen reducida del comprobante (mismo guardado que las fotos). La búsqueda del inventario encuentra por número de factura. Proveedores recordados por RUC en `localStorage`. Prueba: `node tests/compras.cjs`.
- Lectura con IA (15/12/2026, `worker/`): un Cloudflare Worker guarda la clave de la API de Anthropic (secreto, nunca en el repo) y, con la sesión de Firebase verificada, Claude Haiku lee la foto del comprobante y devuelve proveedor, RUC, número, fecha, guía y líneas (código, descripción, cantidad, tipo, camión); `compraIA` en `compras.js` llena los campos vacíos y propone las líneas, enlazando productos del inventario por código de compras anteriores o por camión+tipo. Encendido desde el 15/12/2026: `compraIAProd` apunta a `https://lexsan-ia.mateobartra.workers.dev` (cuenta Cloudflare de Mateo; clave `lexsan-portal-lector` del Console de Mateo, guardada solo como secreto de Cloudflare). Vaciar `compraIAProd` lo apaga sin romper nada (QR y manual siguen); rotar la clave: `npx wrangler secret put ANTHROPIC_API_KEY` en `worker/` (ver `worker/LEEME.md`). Pruebas: `tests/worker.test.cjs` (en `npm test`) y la sección IA de `tests/compras.cjs`.

### Informe técnico final de Supermix (07/12/2026)

Quinta tarjeta de la pantalla de cotizaciones, solo para Supermix. Misma dinámica: se escribe sobre la hoja y se descarga el PDF. Portada, hoja desde Objetivo y hojas de fotos con seis espacios; sin firmas. Es un ticket con `kind: "informe"` y los datos en `report`; no usa `quote.number`, así que no mueve la numeración de cotizaciones. El número del informe se propone y se puede cambiar (arranca en 1000, por confirmar con el taller).

- `assets/js/informe.js` (plantillas en `infTemplates`, solo redacción técnica) y `assets/css/informe.css`. Prueba: `node tests/informe.cjs`.
- El número del informe se cambia en la portada o en el encabezado de cualquier hoja (`infNumber`), y cada foto lleva una descripción opcional de hasta 120 caracteres (pedido del 19/12/2026).
- Contactos (19/12/2026): al elegir el contacto entra su celular (`czPickContact`), en el informe y en las cotizaciones. Nombres y celulares van solo en el catálogo privado, en el perfil del cliente: `contacts` (lista) y `phones` (nombre → celular).
- El código de cada componente siempre se escribe a mano. La columna Hallazgo se agrega o se quita; lo vacío no sale en el PDF.
- Servicios del informe (21/12/2026: «tienen que ser los mismos», «este era»): solo los 25 del archivo «SERVICIOS» del 18/12/2026 (`infServices`, en su orden); título, procedimiento y observaciones salen de `quote-templates.js`. No resumir ni reescribir esos textos, ni agregar otros servicios.
- Fotos (21/12/2026): cada una puede ser Normal, Ancha (dos espacios) o Grande (cuatro), completa o llenando el recuadro (`size`, `fill`), y llevar círculos rojos para señalar fallas (`marks`, fracciones del ancho y alto; la foto original no se modifica). `infPages` las reparte en hojas A4.
- Fotos (22/12/2026): ya puesta, la foto se estira desde su esquina (`w`, `h` en px de la hoja; gana sobre `size`) y se recorta (`crop`, fracciones de la foto original). Se señala con círculo, rectángulo, flecha o línea (`marks[].type`; sin `type` es círculo). La misma foto pide confirmación antes de repetirse, y arrastrar una foto dentro de la hoja no la agrega de nuevo.
- Las fotos usan el mismo guardado que el inventario (`inventoryPhotos`) y van en `report.figures`: `store.js` vacía todo campo llamado `photos`.

### Seguimiento de servicios (07/12/2026)

Tercera sección, solo para gerencia y administración: reemplaza el Excel de ingresos por empresa. El usuario pidió **mantener todos los campos**: la tabla y la ficha tienen las 34 columnas, con el mismo nombre y orden. No quitar, unir ni renombrar columnas. Compras y gastos quedan para después.

- `assets/js/seguimiento.js`, `assets/css/seguimiento.css`. Prueba: `node tests/seguimiento.cjs`.
- Cada registro es `{ id, v: [34 valores] }`. El historial del Excel es un solo documento comprimido (`serviceHistory/base`) que el portal no modifica; lo nuevo y lo editado va en `services/` y lo reemplaza por id. No forma parte de `db` ni del respaldo JSON.
- Datos reales solo en `privado/seguimiento/` (`preparar.py` genera `historial.json`). El servidor local lo entrega como `seguimiento-local.json`; nunca se copia a `dist/`.
- `r` marca pendientes antiguos por revisar y `d` fechas dudosas; se quitan al guardar la ficha. Los montos se conservan como estaban, sin recalcular.
- «Registrar servicio» abre primero la lista de cotizaciones por día y tipo; `segMatch` reconoce las que ya están en el registro para no duplicarlas. «Sin cotización» abre la ficha vacía. La vista «Solo principales» es opcional; por defecto salen las 34 columnas.
- Botón «Tablero» (`assets/js/tablero.js`, `assets/css/tablero.css`): indicadores con efecto vidrio, pedido por el usuario, y los mismos filtros de la tabla. Las sumas omiten filas repetidas en otra hoja y montos de 10 000 o más que ninguna otra columna respalda (`segCounted`).
- Por pedido del usuario el portal solo lleva 2026 en adelante y lo que no tiene fecha válida (`OMITIR` en `preparar.py`).
- Desde el 23/12/2026 el seguimiento muestra solo lo de diciembre de 2026 en adelante, lo pendiente de pago y lo editado en el portal (`segSince`, `segShown`): diciembre sirve de ejemplo para explicar el flujo y desde el 01/01/2027 se llenan datos reales. Nada se borra: `seg.all` tiene todo (reconocer cotizaciones, sugerencias) y `seg.rows` lo visible.
- Estado de cuenta para el cliente (23/12/2026, ficha de la empresa), en **imagen** (PNG, `exportImage`), **Excel** (`segStatementXlsx`) o PDF (A4 echada, `exportSheets(..., { landscape: true })`). Por pedido de Mateo lleva **las columnas de su Excel de cobro** («ACTUALIZADO DEUDA …»): título «EMPRESA - RUC», FECHA DE LLEGADA, Nro FACTURA, COTZ, U, DESCRIPCION, COD, PL, RECEPCION, NETO A PAGAR (TOTAL, `segBilled`), PRECIO DSTO (PRECIO CON DESCUENTO), BNFN (COMISION, o «BNF:» de DATOS ADICIONALES, o neto − descuento) y RECOMENDACION (u OBSERVACIONES), fila TOTAL y «ACTUALIZADO . FECHA». La fecha de llegada sale de «FECHA DE LLEGADA:» en DATOS ADICIONALES o, si no hay, de FECHA EMISION. Debajo, lo cancelado desde la fecha elegida (con FECHA PAGO) y las cuentas del emisor según el perfil del cliente (sin perfil, las de la S.A.C.). El logo va en la imagen, el PDF y dentro del Excel (dibujo con `assets/img/lexsan-r.png`; `segBook` acepta archivos extra). Pedido del 23/12/2026 (tarde), que reemplaza el orden anterior: **un solo cuadro** con N°, FECHA, COTIZACION, COD, FACTURA, PLACA (opcional), DESCRIPCION DEL SERVICIO, IMPORTE, BONIFICACION (opcional), TOTAL A PAGAR (importe − bonificación) y ESTADO («PENDIENTE DE PAGO» o «CANCELADO»), fila TOTAL y fila PENDIENTE DE PAGO (`SUMIF` en el Excel). Entra lo pendiente y lo cancelado desde la fecha elegida; ya no hay cuadro aparte de cancelados. Los servicios de una misma factura van seguidos, con factura y estado en una sola celda. Antes de descargar se revisa en una tabla editable (`segStEditor`): se corrigen celdas y se agregan o quitan filas, solo en el documento (el registro no cambia). Opcionales recordados en `localStorage`. Encabezado: logo, «ESTADO DE CUENTA» y «ACTUALIZADO . FECHA»; debajo, «EMPRESA - RUC» (sin el nombre del emisor). La tabla editable también lleva la fila TOTAL (importe, bonificación y total a pagar). Se elige el titular, LEXSAN Radiadores S.A.C. o Sandra López, y con casillas qué cuentas suyas salen (`seg.focus.accOff`) (`segStAccounts`, del catálogo privado por `issuer` o titular; una cuenta del Banco de la Nación sale como de detracciones). Los números de cuenta van en el catálogo privado, nunca en el repositorio. No cambiar estas columnas sin que Mateo lo pida.
- Publicar exige desplegar `firestore:rules`, cargar el historial y luego hosting.
- Servicios (21/12/2026, vista por defecto, `segSvcFilters`/`segSvcList` en `seguimiento-vistas.js`): pedido de Mateo para empezar a usarlo el 01/01/2027. Primer filtro = **Empresa** (también encuentra placa, factura o cotización) y luego **Deben / Pagado / No registrado / Todos** con conteo y suma. «No registrado» = cotizaciones del portal sin ficha (`segMatch`); al tocarla se registra con sus datos. Con una sola empresa escrita se ofrece su ficha y estado de cuenta.
- Hojas y celdas directas (29/12/2026, `assets/js/seguimiento-hojas.js`, pedido de Sandra Misagi por encargo de Mateo; reemplaza la lista de Servicios y el paso por el formulario). Servicios y «Registrar servicio» van **por hojas separadas**, sin una que las junte: Ingresos diarios, Raciemsa, Supermix, Venta radiador y Venta intercooler (`segSheetOf`, `segQuoteSheets`; una cotización general de Raciemsa sale en Raciemsa). Los filtros se llaman P. PAGO y CANCELADO. La lista es una tabla con las columnas del Excel: se escribe en la celda (Enter baja, Tab a la derecha, Escape deshace) y **cada celda se guarda sola** (`segCellSave`). «Agregar fila» y las cotizaciones entran como filas sin guardar arriba de la tabla (`seg.fresh`) hasta pulsar «Guardar»; la ficha queda en el enlace «Ficha». Una cotización de venta se registra con **una fila por producto** y el total repartido (`segQuoteRows`). En ventas se ven COD, PROVEEDOR, RUC, EMPRESA, COMPRADOR (= RECEPCION) y CELULAR; PROVEEDOR no es una columna del registro: se lee y escribe como «PROVEEDOR: …» dentro de DATOS ADICIONALES, igual que en el Excel. Siguen las 34 columnas y las mismas reglas de Firestore. Prueba: `node tests/seguimiento-hojas.cjs`.
- Taller para técnicos (21/12/2026): el técnico ve en el menú «Taller» (`segShopRender` en `seguimiento-vistas.js`) los equipos en taller, del más antiguo al más nuevo, con buscador y **sin montos ni datos de cobro**. No lee `services` ni el historial: lee `workshop/`, una copia sin montos que la oficina escribe sola al cargar o guardar Seguimiento (`segShopSync`; solo escribe lo que cambió y lo entregado pasa a `active: false`, no se borra). Publicar exige desplegar antes `firestore:rules` (regla `workshop`) y que alguien de oficina abra Seguimiento una vez para llenar la copia. **Apagado** desde la publicación del 26/12/2026 (Mateo pidió publicar solo el seguimiento): `segShopOn = false` en `seguimiento-vistas.js` oculta el menú y no lee ni escribe `workshop`. Para encenderlo: desplegar la regla y poner `true`.
- Ficha de servicio (18/12/2026): arriba resumen y «¿En qué va?» (Ingresó, Entrega, Factura, Pago) con botón rápido y sus campos (`segSteps`, `segSummary`); luego Servicio y Monto; el resto plegado en «Más datos del Excel». En pantalla los campos usan nombres claros (`segLabels`); el nombre del Excel queda en la ayuda. Siguen las 34 columnas.
- Vistas del 09/12/2026 (`assets/js/seguimiento-vistas.js`, `assets/css/seguimiento-vistas.css`), pedidas porque el equipo prefería Google Sheets: al entrar se ve **Pendientes**: cuatro tarjetas con el conteo (en taller, sin factura, por enviar, por cobrar con su suma). «Por cobrar» (16/12/2026) muestra todo lo pendiente de pago agrupado por empresa (`boardKey`), de mayor a menor deuda, con el más antiguo en días; al tocar una empresa se despliegan sus servicios con casillas, y una barra fija abajo suma lo marcado (`seg.sel`, como seleccionar celdas en Excel) y la lista de una sola tarjeta a la vez (pedido del 15/12/2026: lo veían muy cargado); en esa vista solo queda el buscador, sin pestañas ni fechas; la empresa abre su ficha con estado de cuenta en PDF; la placa abre su historial; «Descargar Excel» baja lo filtrado con las 34 columnas (`.xlsx` propio, sin librerías). Solo leen: no cambian columnas ni datos.

### Proveedores (23/12/2026)

Cuarta sección, solo para gerencia y administración, pedida por el usuario a partir de las hojas «COMPRAS ALEX» y «COMPRAS-LEXSAN» de su Excel. `assets/js/proveedores.js`, `assets/css/proveedores.css`; prueba: `node tests/proveedores.cjs`.

- Cada proveedor es un documento en `suppliers/` con sus datos de contacto y `buys` (lista de compras: `d` fecha, `f` comprobante, `a` artículo, `q` cantidad, `p` precio con IGV, `s` estado, `m` medio de pago). No forma parte de `db` ni del respaldo JSON.
- El buscador encuentra también por artículo y muestra su último precio con cada proveedor. La ficha suma las compras registradas en Inventario a nombre del mismo proveedor (sin precio), sin repetir el comprobante.
- La lista inicial (`proveedores.json`) es privada y nunca va en el repositorio. Con la sección vacía aparece «Cargar lista»; después ese botón ya no sale.
- Publicar exige desplegar `firestore:rules`, luego hosting, y recién ahí cargar la lista.

### Compras (23/12/2026)

Quinta sección, solo para gerencia y administración: reemplaza las hojas «COMPRAS ALEX» y «COMPRAS-LEXSAN». Mateo pidió llevarlas **tal cual, sin modificar nada**: dos pestañas según el RUC que compra (Alex Neyra y LEXSAN) y las mismas 20 columnas, con su nombre y orden («1.18» es la base sin IGV; la última de pago se llama NO.OPE en la hoja de LEXSAN). `assets/js/registro-compras.js`, `assets/css/registro-compras.css`; prueba: `node tests/registro-compras.cjs`.

- Cada línea es `{ id, b, v: [20 valores] }`. y un documento en `purchases/`. No forma parte de `db` ni del respaldo JSON.
- Compras y Seguimiento empiezan el 01/01/2027 (Mateo, 23/12/2026): **no se carga el historial del Excel**. Hasta esa fecha hay unas compras inventadas de ejemplo (`rcSamples`, solo en el código) y lo que se registre es práctica; desde ese día ninguna se ve (`rcStart`, `rcHidden`, según cuándo se registró, no según la emisión). Nada se borra.
- El precio unitario lleva IGV, como en la hoja; el importe de la factura va solo en su primera línea.
- Lectura de la factura: el QR de SUNAT manda sobre la IA. El RUC del cliente propone la pestaña (RUC 20 de LEXSAN, o RUC 10 para Alex). Si los importes impresos no traen IGV se convierten, y si las líneas no suman el total impreso, avisa. Usa el mismo Worker que Inventario, con los campos `comprador`, `total`, `cantidadExacta`, `precio` e `importe`.
- No mueve existencias: las entradas siguen en «Registrar compra» de Inventario. Proveedores sí muestra lo registrado aquí, con su precio.
- Publicar exige desplegar `firestore:rules`, luego el Worker (`npx wrangler deploy` en `worker/`) y hosting.

- HTML, CSS y JavaScript sin framework. Scripts clásicos con funciones globales y manejadores `onclick` en línea; no es una SPA con módulos.
- Firebase 12: Authentication (correo y contraseña), Firestore y Storage. Proyecto `lexsan-portal`.
- esbuild empaqueta solo `firebase-adapter.js` y `client-file-reader.js`; el resto se copia tal cual a `dist/`.
- PDF con generador propio (`assets/js/pdf.js`); `pdfjs-dist` se usa para leer comprobantes.
- Pruebas: `node --test` para dominio, Playwright con Microsoft Edge para flujos.

## Comandos

| Para | Comando |
|---|---|
| Instalar | `npm ci` |
| Servidor local (modo local, sin Firebase) | `npm run dev` y abrir http://127.0.0.1:4173 |
| Compilar en modo local | `npm run build` |
| Compilar para producción (Firebase) | `node scripts/build.cjs --production` (necesita `config/firebase.local.json`) |
| Pruebas de dominio | `npm test` |
| Prueba del cotizador (los tres tipos y sus PDF) | `node tests/cotizador.cjs` (servidor local corriendo y Edge). Las pruebas de interfaz antiguas (`flow`, `quote-*`, `daily`…) son de la interfaz anterior y ya no aplican |
| Flujo completo por interfaz | `npm run test:e2e` (necesita el servidor corriendo y Edge) |
| Regresiones | `npm run test:regression` |
| Reglas de Firestore | `npm run test:rules` (necesita Java y Firebase CLI) |

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `index.html` | Estructura y entrada |
| `assets/js/domain.js` | Cálculos, validación, migración, reportes, fecha de Lima. Es lo que cubren las pruebas unitarias |
| `assets/js/store.js` | Persistencia local (`localStorage`, clave `lexsan_ciclo_phva_v2`) |
| `assets/js/firebase-adapter.js` | Auth, Firestore y Storage |
| `assets/js/legacy-core.js` | Formularios y flujo original; incluye los datos de demostración que el build de producción elimina |
| `assets/js/operations.js`, `enterprise.js` | Mantenimiento, ventas, fotos, pagos, inventario, técnicos, reportes |
| `assets/js/quotation.js`, `quote-assistant.js`, `pdf.js` | Cotizaciones, asistente y PDF |
| `assets/js/expenses.js`, `invoice-import.js`, `daily.js` | Compras y gastos, lectura de comprobantes, registro diario |
| `firestore.rules`, `storage.rules` | Seguridad real del sistema |
| `docs/` | Auditoría, arquitectura y pruebas escritas por Codex. Están desactualizadas respecto a Firebase |

## Git y publicación

- Repositorio: `mateobartra-arch/LEXSAN` (público).
- `portal-firebase`: código fuente. Aquí se trabaja, en ramas nuevas que salen de esta.
- `main`: **solo la aplicación compilada** que sirve GitHub Pages. No se edita a mano.
- Publicado en https://lexsan-portal.web.app/ (Firebase Hosting, el oficial) y https://mateobartra-arch.github.io/LEXSAN/. Ambos usan los mismos datos de producción.
- El proyecto de Firebase está en la cuenta de Google de administración de LEXSAN. Desplegar o cambiar reglas requiere que Mateo inicie sesión y lo apruebe cada vez.

## Reglas del negocio

- Los precios se ingresan sin IGV; el IGV (18 %) se calcula solo: 500 sin IGV siempre da 590.
- Los costos detallados suman gastos generales antes del descuento y del IGV.
- Flujo: evaluación → aprobación → inicio → taller → entrega → documento → cerrado. Las ventas pasan de aprobación a entrega, sin evaluación ni orden de trabajo.
- Un expediente solo se cierra con entrega, comprobante registrado y pago total. Un adelanto no cierra ni adelanta el estado.
- Cotizar no reserva stock. El stock se descuenta al confirmar la entrega, y solo para líneas vinculadas al inventario.
- Los totales ya aprobados no se recalculan; los borradores antiguos con valores forzados piden revisión.
- La fecha de negocio es la de Lima, no UTC.
- Las cotizaciones llevan numeración correlativa que nunca retrocede: una serie por emisor (razón social), compartida por todos sus clientes y sin reinicio anual; el formato es número-año. El emisor, el formato, la presentación con o sin IGV, el porcentaje de gastos generales y el plazo de pago salen del perfil del cliente en el catálogo privado (`quoteLibrary`: `issuers`, `profiles`, `costCatalog`). Sin catálogo solo existe el emisor S.A.C.
- `assets/js/quote-templates.js` tiene los servicios de la lista de la asesora (30/11/2026, ampliada con su PDF del 18/12/2026: evaluación sola, radiador e intercooler con trabajos distintos, colectores solos o ambos, enfriador A/C, de caja y de caja de cambios, condensador y panel enfriador), notas e ítems frecuentes. Al elegir la descripción en la tabla, la segunda hoja se llena con el servicio que corresponde (`match`), en el momento en que se elige de la lista; `czCanonical` reconoce también variantes y descripciones escritas a mano por palabras clave (radiador/core/panal, intercooler, enfriador, tanque, colector, descarte; «repar/sondeo» = reparación) y separa los componentes de una misma fila («mantenimiento de radiador y reparación de intercooler»). Pedido del 16/12/2026 (la administradora elegía el servicio dos veces): con el servicio llenado, la segunda hoja muestra solo una confirmación verde con «Cambiar…»; el selector grande aparece únicamente si no se reconoció. En la general, la NOTA 01 es siempre «Los costos calculados son variables…» (`czFixedNote`). Solo redacción técnica: nunca precios, clientes ni cuentas.
- Raciemsa se cotiza con el **RUC 20 de LEXSAN** desde el 02/01/2027 (pedido de Mateo): membrete, cuentas de la empresa y serie de la S.A.C., la misma de general y venta (`quoteProfileIssuer`, `quoteRaciemsaIssuer` en `quote-assistant.js`; manda sobre el `issuer` del perfil). Lo ya numerado conserva el emisor, el membrete y el número con que salió; un borrador o una copia pasa al RUC 20.
- Raciemsa y Supermix muestran en pantalla una franja interna con el IGV y el total con IGV (`cz-tax-preview`; en Supermix desde el 19/12/2026); nunca sale en el PDF, que va sin IGV.
- Supermix: el código de la cotización se escribe completo a mano (pedido del 18/12/2026, `czSetCode`), antes y después de descargar. Un número simple del año («3023», «N° 3023») se completa como 3023-26 y sigue la serie de la persona natural (`quoteSeriesNumber`; Raciemsa la compartió hasta el 01/01/2027); cualquier otro código va en `manualNumber`, se usa tal cual y no mueve la serie.
- Cada hoja del PDF mide siempre A4 (`czPaginate`): si el contenido se pasa, primero se junta y se achican las fotos; si no entra, sigue en otra hoja con membrete y pie. Antes, con fotos salía una página extra casi en blanco.
- El PDF se puede guardar en una carpeta por tipo (File System Access, Chrome/Edge); sin carpeta va a Descargas. Desde el 31/12/2026 nunca va a Descargas sin preguntar (`czToDownloads`): si se cierra la ventana de carpeta, falta el permiso o la carpeta ya no existe, primero avisa.
- Publicar la numeración por emisor exige cargar antes `privado/catalogo-emisores.json` en Firestore; sin eso la serie arrancaría desde el último número que conozca el portal.
- Antes de cambiar cualquier cosa de cotizaciones, leer `privado/COMO-COTIZA-LEXSAN.md` (carpeta local, fuera de Git): emisores, formatos por cliente, plantillas de pasos, notas y precios de referencia.
- Roles: `gerencia`, `administracion`, `tecnico`. Los técnicos solo ven tickets asignados y solo editan evaluación y avance. Gerencia y administración pueden eliminar cualquier cotización desde la lista, con confirmación (pedido del 01/12/2026); el número eliminado no se reutiliza. Nada más se borra desde el portal.
- El portal no emite comprobantes electrónicos; solo registra los emitidos fuera.

## Reglas de trabajo

- Respetar la arquitectura y el estilo existentes. No reescribir ni cambiar de framework sin preguntar.
- Commits pequeños y descriptivos en español. No hacer `push`, desplegar ni tocar `main` sin visto bueno.
- No borrar archivos ni datos sin confirmación. Firestore tiene datos reales de clientes.
- Nunca subir `config/firebase.local.json`, claves de cuenta de servicio, respaldos ni cotizaciones reales. La carpeta `Downloads\LEXSAN_ANALISIS_PRIVADO` (cotizaciones históricas y scripts de importación) queda fuera del repositorio, igual que `privado/` (excluida en `.gitignore`; nunca usar `git add -f` sobre ella).
- Probar en modo local (`npm run dev`) antes de proponer un despliegue.

## Deuda conocida

- Los documentos que recibe un técnico incluyen datos comerciales; la interfaz los oculta, pero las reglas no.
- El adaptador carga colecciones completas al iniciar: sin paginación ni escucha de cambios.
- Los manejadores en línea impiden una política CSP estricta.
- Sin bitácora inmutable ni estrategia de respaldos de Firestore.
- Las pruebas de reglas no se han corrido en esta PC.
