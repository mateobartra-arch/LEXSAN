const test = require("node:test");
const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");

// El intermediario del lector de facturas: orígenes, sesión de Firebase y limpieza de la respuesta.
// Se prueba con un token firmado aquí mismo y con las llamadas a Google y Anthropic simuladas.

const ORIGEN = "https://lexsan-portal.web.app";
let worker, par, kid = "llave-prueba";

async function token(cambios = {}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { aud: "lexsan-portal", iss: "https://securetoken.google.com/lexsan-portal", sub: "uid-1", iat: now - 10, exp: now + 3600, ...cambios };
  const b64 = x => Buffer.from(JSON.stringify(x)).toString("base64url");
  const base = `${b64({ alg: "RS256", kid })}.${b64(payload)}`;
  const firma = await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", par.privateKey, Buffer.from(base));
  return `${base}.${Buffer.from(firma).toString("base64url")}`;
}

function pedir({ method = "POST", origin = ORIGEN, auth, body } = {}) {
  const headers = { Origin: origin };
  if (auth) headers.Authorization = "Bearer " + auth;
  return worker.default.fetch(new Request("https://lexsan-ia.example.workers.dev/", {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  }), { ANTHROPIC_API_KEY: "clave-prueba" });
}

test.before(async () => {
  worker = await import("../worker/index.js");
  par = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]);
  const jwk = await webcrypto.subtle.exportKey("jwk", par.publicKey);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("googleapis.com")) return new Response(JSON.stringify({ keys: [{ ...jwk, kid }] }));
    if (String(url).includes("api.anthropic.com")) {
      const body = JSON.parse(init.body);
      assert.equal(body.model, "claude-haiku-5-5");
      assert.equal(body.messages[0].content[0].source.data, "aW1hZ2Vu");
      return new Response(JSON.stringify({ content: [{ type: "text", text: 'Claro: {"proveedor":"julio truck sac","ruc":"20601887861","numero":"f001-109307","fecha":"2026-12-02","guia":"","comprador":"10123456789","total":"3,541.42","lineas":[{"codigo":"h5406","descripcion":"RADIADOR KENWORTH T680","cantidad":"2.4","precio":"1,250.50","importe":"S/ 3001.20","tipo":"Radiador","vehiculo":"Kenworth T680"},{"codigo":"x","descripcion":"d","cantidad":1,"tipo":"inventado","vehiculo":""}]}' }] }));
    }
    return real(url, init);
  };
});

test("solo POST desde los orígenes del portal", async () => {
  assert.equal((await pedir({ method: "OPTIONS" })).status, 204);
  assert.equal((await pedir({ method: "GET" })).status, 405);
  assert.equal((await pedir({ origin: "https://malo.example" })).status, 403);
});

test("rechaza sesiones inválidas, vencidas o de otro proyecto", async () => {
  assert.equal((await pedir({ auth: "no-es-un-token" })).status, 401);
  assert.equal((await pedir({ auth: await token({ exp: 1 }) })).status, 401);
  assert.equal((await pedir({ auth: await token({ aud: "otro-proyecto" }) })).status, 401);
  // Se altera el primer carácter de la firma: en el último, parte de los bits son relleno y podría quedar igual.
  const [cab, cuerpo, firma] = (await token()).split(".");
  assert.equal((await pedir({ auth: [cab, cuerpo, (firma[0] === "A" ? "B" : "A") + firma.slice(1)].join(".") })).status, 401);
  // Tampoco vale cambiar el usuario y conservar la firma.
  const otro = (await token({ sub: "uid-2" })).split(".")[1];
  assert.equal((await pedir({ auth: [cab, otro, firma].join(".") })).status, 401);
});

test("con sesión válida lee el comprobante y limpia la respuesta", async () => {
  assert.equal((await pedir({ auth: await token(), body: {} })).status, 400);
  const r = await pedir({ auth: await token(), body: { imagen: "aW1hZ2Vu" } });
  assert.equal(r.status, 200);
  const datos = await r.json();
  assert.equal(datos.proveedor, "JULIO TRUCK SAC");
  assert.equal(datos.numero, "F001-109307");
  assert.deepEqual(datos.lineas.map(l => [l.codigo, l.cantidad, l.tipo]), [["H5406", 2, "Radiador"], ["X", 1, "Otro"]]);
  // Datos para la sección Compras.
  assert.equal(datos.comprador, "10123456789"); assert.equal(datos.total, 3541.42);
  assert.deepEqual(datos.lineas.map(l => [l.cantidadExacta, l.precio, l.importe]), [[2.4, 1250.5, 3001.2], [1, 0, 0]]);
});

test("nunca acepta a LEXSAN como proveedor de sí mismo", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async url => String(url).includes("anthropic")
    ? new Response(JSON.stringify({ content: [{ type: "text", text: '{"proveedor":"LEXSAN","ruc":"20614867443","numero":"F1-1","fecha":"x","lineas":[]}' }] }))
    : real(url);
  const datos = await (await pedir({ auth: await token(), body: { imagen: "aW1hZ2Vu" } })).json();
  globalThis.fetch = real;
  assert.equal(datos.ruc, "");
  assert.equal(datos.fecha, "");
});
