# Lector de facturas con IA (intermediario)

Worker de Cloudflare que guarda la clave de la API de Anthropic y lee los comprobantes
de compra para el portal. El portal le manda la foto; el Worker verifica la sesión de
Firebase del usuario, le pregunta a Claude (modelo Haiku) y devuelve proveedor, RUC,
número, fecha, guía y las líneas de productos como JSON.

## Publicarlo (una sola vez)

1. Crear una cuenta gratuita en https://dash.cloudflare.com (sin tarjeta).
2. En esta carpeta (`worker/`):
   - `npx wrangler login` (abre el navegador, como el login de Firebase).
   - `npx wrangler deploy` → imprime la dirección, p. ej. `https://lexsan-ia.<cuenta>.workers.dev`.
   - `npx wrangler secret put ANTHROPIC_API_KEY` → pegar la clave creada en
     console.anthropic.com (con el crédito del plan Max activado en claude.ai →
     Settings → Billing). La clave solo vive en Cloudflare.
3. Poner esa dirección en `compraIAProd` (en `assets/js/compras.js`) y publicar el portal.

## Cambiar la clave

`npx wrangler secret put ANTHROPIC_API_KEY` de nuevo; no hay que tocar el código.

## Costo

Cloudflare: plan gratuito (100 000 lecturas al día, de sobra). Anthropic: menos de un
céntimo de dólar por factura con Haiku; lo cubre el crédito mensual del plan Max.
