/* Lector de facturas con IA para el portal LEXSAN.
   Corre como Cloudflare Worker: guarda la clave de la API de Anthropic (secreto ANTHROPIC_API_KEY,
   nunca en el portal ni en el repositorio) y solo atiende a usuarios del portal con sesión de
   Firebase válida. Recibe la foto del comprobante y devuelve los datos como JSON. */

const PROYECTO = "lexsan-portal";
const ORIGENES = [
  "https://lexsan-portal.web.app",
  "https://lexsan-portal.firebaseapp.com",
  "https://mateobartra-arch.github.io",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];
const MODELO = "claude-haiku-5-5";

const INSTRUCCION = `Lees comprobantes de compra peruanos (facturas, boletas) para el taller LEXSAN Radiadores.
De la imagen extrae y responde SOLO un JSON válido, sin texto adicional, con esta forma:
{"proveedor":"razón social del emisor","ruc":"RUC del emisor (11 dígitos)","numero":"serie-número, ej. F001-8272","fecha":"fecha de emisión AAAA-MM-DD","guia":"número de guía de remisión si aparece","comprador":"RUC del cliente (11 dígitos)","total":"importe total a pagar del comprobante, con IGV, solo el número","lineas":[{"codigo":"código del producto en la factura","descripcion":"descripción tal como aparece","cantidad":1,"precio":"precio unitario impreso","importe":"importe impreso de la línea","tipo":"Radiador|Intercooler|Tina|Insumo|Otro","vehiculo":"marca y modelo de camión si la descripción lo menciona, normalizado (ej. Kenworth T680, Volvo FH, International 9200)"}]}
Reglas: lo ilegible o ausente va como "" (cantidad como 1). El emisor es quien COBRA, no LEXSAN (RUC 20614867443 es LEXSAN: nunca lo pongas como proveedor). "comprador" es a quién se le cobra. "cantidad" lleva sus decimales (4.35 galones). "precio" e "importe" van tal como están impresos, sin sumar ni quitar IGV, con punto decimal y sin símbolo de moneda; no los calcules si no aparecen. Incluye todas las líneas. "tipo" es Radiador o Intercooler para radiadores, panales e intercoolers; Insumo para soldadura, químicos o materiales; Otro para repuestos y lo demás. No inventes códigos ni cantidades.`;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGENES.includes(origin) ? origin : ORIGENES[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
    };
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...cors } });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return reply(405, { error: "Solo POST." });
    if (!ORIGENES.includes(origin)) return reply(403, { error: "Origen no permitido." });

    const uid = await verificarSesion((request.headers.get("Authorization") || "").replace(/^Bearer /, ""));
    if (!uid) return reply(401, { error: "Sesión del portal inválida o vencida." });

    let body;
    try { body = await request.json(); } catch { return reply(400, { error: "Cuerpo inválido." }); }
    const imagen = String(body.imagen || "");
    if (!imagen || imagen.length > 1500000) return reply(400, { error: "Falta la imagen o pesa demasiado." });

    const respuesta = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 6000,
        system: INSTRUCCION,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imagen } },
          { type: "text", text: "Extrae los datos de este comprobante." },
        ] }],
      }),
    });
    if (!respuesta.ok) {
      console.log("Anthropic", respuesta.status, await respuesta.text());
      return reply(502, { error: "El lector no respondió. Completa los datos a mano." });
    }
    const texto = (await respuesta.json()).content?.map(x => x.text || "").join("") || "";
    const crudo = texto.match(/\{[\s\S]*\}/);
    let datos;
    try { datos = JSON.parse(crudo ? crudo[0] : ""); } catch { return reply(502, { error: "El lector no entendió el comprobante." }); }
    const texto1 = (x, n) => String(x ?? "").slice(0, n);
    const monto = x => { const n = Number(String(x ?? "").replace(/[^\d.-]/g, "")); return n > 0 && n < 1e7 ? n : 0; };
    return reply(200, {
      proveedor: texto1(datos.proveedor, 120).toUpperCase(),
      ruc: /^\d{11}$/.test(datos.ruc) && datos.ruc !== "20614867443" ? datos.ruc : "",
      numero: texto1(datos.numero, 20).toUpperCase(),
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(datos.fecha) ? datos.fecha : "",
      guia: texto1(datos.guia, 30).toUpperCase(),
      comprador: /^\d{11}$/.test(datos.comprador) ? String(datos.comprador) : "",
      total: monto(datos.total),
      lineas: (Array.isArray(datos.lineas) ? datos.lineas : []).slice(0, 60).map(l => ({
        codigo: texto1(l.codigo, 60).toUpperCase(),
        descripcion: texto1(l.descripcion, 160),
        cantidad: Math.max(1, Math.min(999, Math.round(Number(l.cantidad) || 1))),
        // Para la sección Compras: cantidad con decimales y montos impresos.
        cantidadExacta: monto(l.cantidad) || 1,
        precio: monto(l.precio),
        importe: monto(l.importe),
        tipo: ["Radiador", "Intercooler", "Tina", "Insumo"].includes(l.tipo) ? l.tipo : "Otro",
        vehiculo: texto1(l.vehiculo, 160),
      })),
    });
  },
};

/* Sesión de Firebase: verifica el token firmado por Google (firma, proyecto y vigencia). */
let llaves = { at: 0, jwk: null };
async function verificarSesion(token) {
  try {
    const [cab, cuerpo, firma] = token.split(".");
    const b64 = x => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));
    const header = JSON.parse(new TextDecoder().decode(b64(cab)));
    const payload = JSON.parse(new TextDecoder().decode(b64(cuerpo)));
    if (header.alg !== "RS256") return null;
    const ahora = Date.now() / 1000;
    if (payload.aud !== PROYECTO || payload.iss !== `https://securetoken.google.com/${PROYECTO}` || !payload.sub || payload.exp < ahora || payload.iat > ahora + 300) return null;
    if (Date.now() - llaves.at > 3600000 || !llaves.jwk) {
      const r = await fetch(`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`);
      llaves = { at: Date.now(), jwk: (await r.json()).keys };
    }
    const jwk = llaves.jwk.find(k => k.kid === header.kid);
    if (!jwk) return null;
    const clave = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", clave, b64(firma), new TextEncoder().encode(`${cab}.${cuerpo}`));
    return ok ? payload.sub : null;
  } catch { return null; }
}
