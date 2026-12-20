// Tests del Worker de demos: entrada con el hub (ticket, cookie, validación en cada pedido, salir) y con la clave
// compartida solo en los hosts habilitados. El hub y los assets son de mentira.

import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const generado = fileURLToPath(new URL("../src/cabeceras.generated.js", import.meta.url));
let worker, conClave, conEstiloEnLinea;
before(async () => {
  // Sin `npm run armar` no existe el archivo de cabeceras: para los tests alcanza uno vacío.
  if (!existsSync(generado)) writeFileSync(generado, "export default {};\n");
  ({ default: worker, conClave, conEstiloEnLinea } = await import("../src/index.js"));
});

const HUB_URL = "https://hub.test";
const BUENO = "t".repeat(43);
const SESION = "s".repeat(43);

function hubFalso() {
  const h = {
    sesiones: new Set(), canjeados: new Set(), llamadas: [],
    async canjearTicket(t) {
      h.llamadas.push(["canjear", t]);
      if (t !== BUENO || h.canjeados.has(t)) return null;
      h.canjeados.add(t);
      h.sesiones.add(SESION);
      return { token: SESION };
    },
    async validarDemo(tok) { h.llamadas.push(["validar", tok]); return h.sesiones.has(tok); },
    async cerrarDemo(tok) { h.sesiones.delete(tok); return true; },
  };
  return h;
}
const ASSETS = { async fetch(req) { return new Response(`asset ${new URL(req.url).pathname}`, { headers: { "Content-Type": "text/plain" } }); } };

const pedir = (env, url, { cookie, metodo = "GET", html = true } = {}) => worker.fetch(new Request(url, {
  method: metodo, redirect: "manual",
  headers: { ...(cookie ? { Cookie: cookie } : {}), ...(html ? { Accept: "text/html" } : {}) },
}), env);

describe("con el hub", () => {
  const env = () => ({ HUB: hubFalso(), HUB_URL, HOSTS_CON_CLAVE: "", ASSETS });

  test("sin cookie: una página va al hub; un archivo, 401", async () => {
    const e = env();
    const r = await pedir(e, "https://demos.test/");
    assert.deepEqual([r.status, r.headers.get("Location")], [302, `${HUB_URL}/#/demos`]);
    assert.equal((await pedir(e, "https://demos.test/admin/app.js", { html: false })).status, 401);
  });

  test("canje: cookie HttpOnly, Secure, Lax, al selector; el ticket no se puede reusar", async () => {
    const e = env();
    const r = await pedir(e, `https://demos.test/_canje?t=${BUENO}`);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("Location"), "/_elegir?nueva=1");
    const c = r.headers.get("Set-Cookie");
    for (const parte of [`hub_demos=${SESION}`, "HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) assert.ok(c.includes(parte), parte);
    const otra = await pedir(e, `https://demos.test/_canje?t=${BUENO}`);
    assert.equal(otra.status, 403);
  });

  test("ticket con formato raro: ni siquiera se le pregunta al hub", async () => {
    const e = env();
    const r = await pedir(e, "https://demos.test/_canje?t=../../x");
    assert.equal(r.status, 403);
    assert.equal(e.HUB.llamadas.length, 0);
  });

  test("con sesión válida se sirve la demo; se valida en cada pedido", async () => {
    const e = env();
    e.HUB.sesiones.add(SESION);
    const cookie = `hub_demos=${SESION}; demo=brio`;
    const r = await pedir(e, "https://demos.test/admin/app.js", { cookie, html: false });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), "asset /_d/brio/admin/app.js");
    assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
    await pedir(e, "https://demos.test/admin/otro.js", { cookie, html: false });
    assert.equal(e.HUB.llamadas.filter(([q]) => q === "validar").length, 2);
  });

  test("si el hub corta la sesión (baja, logout), el siguiente pedido ya no pasa y la cookie se borra", async () => {
    const e = env();
    e.HUB.sesiones.add(SESION);
    const cookie = `hub_demos=${SESION}; demo=brio`;
    assert.equal((await pedir(e, "https://demos.test/admin/app.js", { cookie, html: false })).status, 200);
    e.HUB.sesiones.clear();
    assert.equal((await pedir(e, "https://demos.test/admin/app.js", { cookie, html: false })).status, 401);
    const pagina = await pedir(e, "https://demos.test/", { cookie });
    assert.equal(pagina.status, 302);
    assert.match(pagina.headers.get("Set-Cookie"), /hub_demos=; .*Max-Age=0/);
  });

  test("recién canjeada y no vale: aviso, no un ida y vuelta sin fin", async () => {
    const e = env();
    const r = await pedir(e, "https://demos.test/_elegir?nueva=1", { cookie: `hub_demos=${SESION}` });
    assert.equal(r.status, 500);
    assert.match(await r.text(), /No se pudo abrir la sesión/);
  });

  test("salir borra la sesión de demos en el hub y vuelve al hub", async () => {
    const e = env();
    e.HUB.sesiones.add(SESION);
    const r = await pedir(e, "https://demos.test/_salir", { cookie: `hub_demos=${SESION}`, metodo: "POST" });
    assert.deepEqual([r.status, r.headers.get("Location")], [303, `${HUB_URL}/`]);
    assert.equal(e.HUB.sesiones.size, 0);
  });

  test("la clave compartida no sirve en este host", async () => {
    const e = env();
    const r = await pedir(e, "https://demos.test/_login");
    assert.equal(r.status, 302, "ni siquiera muestra el login: va al hub");
  });

  test("si el hub no responde: 503 con un aviso", async () => {
    const e = env();
    e.HUB.validarDemo = async () => { throw new Error("caído"); };
    const r = await pedir(e, "https://demos.test/", { cookie: `hub_demos=${SESION}` });
    assert.equal(r.status, 503);
  });

  test("sin binding o sin HUB_URL: 500 explicando qué falta", async () => {
    const r = await pedir({ HOSTS_CON_CLAVE: "", ASSETS }, "https://demos.test/");
    assert.equal(r.status, 500);
  });
});

describe("con la clave compartida", () => {
  test("solo en los hosts de HOSTS_CON_CLAVE", () => {
    const env = { HOSTS_CON_CLAVE: "demos-berutti.x.workers.dev" };
    assert.equal(conClave(env, new URL("https://demos-berutti.x.workers.dev/")), true);
    assert.equal(conClave(env, new URL("https://demos.beruttigroup.com/")), false);
    assert.equal(conClave({ HOSTS_CON_CLAVE: "*" }, new URL("https://cualquiera.test/")), true);
    assert.equal(conClave({ HOSTS_CON_CLAVE: "" }, new URL("https://cualquiera.test/")), false);
    assert.equal(conClave({}, new URL("https://cualquiera.test/")), false);
  });

  test("en un host con clave, sin sesión va al login de siempre", async () => {
    const env = { HOSTS_CON_CLAVE: "*", DEMO_USER: "u", DEMO_PASSWORD: "p", SESSION_SECRET: "x".repeat(40), ASSETS };
    const r = await pedir(env, "https://viejo.test/");
    assert.deepEqual([r.status, r.headers.get("Location")], [302, "/_login"]);
  });
});

describe("CSP de las demos", () => {
  test("suma 'unsafe-inline' solo a style-src, para el botón de cambiar de demo", () => {
    assert.equal(conEstiloEnLinea("default-src 'self'; style-src 'self'; script-src 'self'"),
      "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'");
    assert.equal(conEstiloEnLinea("style-src 'self' 'unsafe-inline'"), "style-src 'self' 'unsafe-inline'");
    assert.equal(conEstiloEnLinea("default-src 'self'"), "default-src 'self'; style-src 'self' 'unsafe-inline'");
  });
});
