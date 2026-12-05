# Auditoría del portal — 5 de diciembre de 2026

Revisión local con datos ficticios. No se modificaron datos de producción, no se publicó y no se cambiaron reglas de Firebase.

## Corregido y comprobado

- Cuentas seleccionadas, selección vacía y CCI manual: se conservan al elegir cliente, editar y reabrir. Una exportación no reaplica las cuentas predeterminadas.
- La descarga se bloquea desde el primer clic, incluso durante la elección de carpeta. El bloqueo se libera también ante errores.
- El historial solo registra el PDF después de generarlo y enviarlo a carpeta o iniciar su descarga. Una cancelación o un fallo no registra un éxito.
- Las filas se validan antes de registrar clientes o eliminar filas vacías del borrador. Se rechazan cantidades no finitas y precios negativos o no finitos.
- Corregir el nombre de un cliente en una hoja conserva su documento y no altera la ficha compartida del cliente.

## Pruebas

- `npm test`: dominio, inventario y persistencia. Incluye cambios mientras una escritura sigue pendiente y rechazo de la nube simulado.
- `npm run test:portal` con servidor local: cuentas, errores de descarga y guardado simulados, los cuatro cotizadores con PDF, y foto local, ubicaciones, movimientos, existencias agotadas y conflicto de edición de inventario.
- Las pruebas usan Edge y datos ficticios. Las simulaciones de nube no sustituyen pruebas contra Firebase.

## Riesgos y verificaciones pendientes

- Storage de producción no estaba habilitado en la última comprobación de publicación. La foto local funciona; la subida real requiere habilitar el servicio y verificar las reglas y el flujo desde un celular antes de usarlo en almacén.
- Reglas de Firestore: no verificadas con emulador en esta PC por falta de Java. No se certifica seguridad de producción con las pruebas locales.
- La numeración automática usa transacciones. El número manual inferior al siguiente de la serie evita esa reserva: requiere control de unicidad en servidor para garantizar que dos sesiones no reutilicen un número. No se ha cambiado este comportamiento en esta revisión.
- Ante fallo de persistencia, se conserva la edición en memoria y se bloquean nuevas escrituras. No recargar sin respaldar: los cambios pendientes pueden no existir en la nube.
- Las fotos no forman parte del respaldo JSON. Falta una estrategia comprobada de restauración conjunta de Firestore y Storage.
- Quedan las deudas de permisos y bitácora indicadas en CLAUDE.md. Esta auditoría funcional no equivale a una certificación de seguridad ni garantiza ausencia absoluta de fallos.

Publicación pendiente de autorización del usuario. Ejecutar las pruebas del portal antes de cada publicación.
