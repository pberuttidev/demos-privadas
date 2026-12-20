// Worker de demos privadas. Todo requiere sesion salvo /_login. Rutas propias del Worker (empiezan con "_"):
//   /_login  /_salir  /_elegir  /_entrar/<id>
// El resto de las rutas se sirve desde la demo elegida (cookie "demo"), que vive en dist/_d/<id>/.
import { DEMOS } from "./demos.js";
import CABECERAS from "./cabeceras.generated.js";

const DIAS_SESION = 7;
const enc = new TextEncoder();

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p === "/_login") return login(req, env, url);
    if (!env.SESSION_SECRET || !env.DEMO_USER || !env.DEMO_PASSWORD) {
      return texto("Faltan los secrets DEMO_USER, DEMO_PASSWORD y SESSION_SECRET (README.md).", 500);
    }

    const cookies = leerCookies(req);
    if (!(await sesionValida(cookies.sesion, env))) {
      const esPagina = req.method === "GET" && (req.headers.get("Accept") || "").includes("text/html");
      return esPagina ? redirigir("/_login", url) : texto("Sin sesión", 401);
    }

    if (p === "/_salir" && req.method === "POST") {
      const h = new Headers({ Location: "/_login" });
      h.append("Set-Cookie", cookie("sesion", "", url, 0));
      h.append("Set-Cookie", cookie("demo", "", url, 0));
      return new Response(null, { status: 303, headers: h });
    }
    if (p === "/_elegir") return paginaElegir();
    if (p.startsWith("/_entrar/")) {
      const demo = DEMOS.find((d) => d.id === p.slice("/_entrar/".length));
      if (!demo) return redirigir("/_elegir", url);
      const h = new Headers({ Location: "/" });
      h.append("Set-Cookie", cookie("demo", demo.id, url, 30 * 86400));
      return new Response(null, { status: 302, headers: h });
    }

    if (req.method !== "GET" && req.method !== "HEAD") return texto("Método no permitido", 405);
    const demo = DEMOS.find((d) => d.id === cookies.demo);
    if (!demo) return redirigir("/_elegir", url);
    return servirDemo(req, env, demo, url);
  },
};

// ---------- Demo elegida ----------

async function servirDemo(req, env, demo, url) {
  const prefijo = `/_d/${demo.id}`;
  const interna = new URL(url);
  interna.pathname = prefijo + url.pathname;
  let res = await env.ASSETS.fetch(new Request(interna, { method: req.method, headers: req.headers }));

  // Turnos (Fuelle, Nácar): /t/<código> es una ruta de la app, no un archivo. Se sirve /t/ (index.html) y la página lee el código de la URL.
  if (res.status === 404 && /^\/t\/[^/]+$/.test(url.pathname)) {
    const base = new URL(url);
    base.pathname = `${prefijo}/t/`;
    res = await env.ASSETS.fetch(new Request(base, { method: req.method, headers: req.headers }));
  }

  // Redirecciones de los assets (/admin -> /admin/, /turnos.html -> /turnos): sacar el prefijo interno.
  if (res.status >= 300 && res.status < 400 && res.headers.get("Location")) {
    const dest = new URL(res.headers.get("Location"), interna);
    if (dest.pathname.startsWith(prefijo)) dest.pathname = dest.pathname.slice(prefijo.length) || "/";
    const h = new Headers(res.headers);
    h.set("Location", dest.pathname + dest.search);
    return new Response(null, { status: res.status, headers: h });
  }

  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CABECERAS[demo.id] || {})) h.set(k, v);
  h.set("Cache-Control", (h.get("Cache-Control") || "no-cache").replace(/\bpublic\b/, "private"));
  const salida = new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });

  if ((h.get("Content-Type") || "").includes("text/html") && res.status === 200) {
    return new HTMLRewriter().on("body", { element(e) { e.append(BOTON_CAMBIAR, { html: true }); } }).transform(salida);
  }
  return salida;
}

// Botón chico, abajo a la izquierda, para volver al selector sin escribir la URL (útil en la tablet).
const BOTON_CAMBIAR =
  '<a href="/_elegir" title="Cambiar de demo" aria-label="Cambiar de demo" style="position:fixed;left:8px;bottom:8px;' +
  "z-index:2147483647;width:28px;height:28px;border-radius:50%;background:rgba(20,20,20,.55);color:#fff;" +
  'font:600 14px/28px system-ui,sans-serif;text-align:center;text-decoration:none;opacity:.4">⇄</a>';

// ---------- Sesión ----------

async function login(req, env, url) {
  if (!env.SESSION_SECRET || !env.DEMO_USER || !env.DEMO_PASSWORD) {
    return texto("Faltan los secrets DEMO_USER, DEMO_PASSWORD y SESSION_SECRET (README.md).", 500);
  }
  if (req.method === "GET") {
    if (await sesionValida(leerCookies(req).sesion, env)) return redirigir("/_elegir", url);
    return html(paginaLogin(""));
  }
  if (req.method !== "POST") return texto("Método no permitido", 405);

  let usuario = "", clave = "";
  try {
    const f = await req.formData();
    usuario = String(f.get("usuario") || "").slice(0, 200);
    clave = String(f.get("clave") || "").slice(0, 200);
  } catch { /* formulario inválido: cae en "incorrectos" */ }

  if (!(await credencialesOk(env, usuario, clave))) {
    await new Promise((r) => setTimeout(r, 1000)); // frena un poco la fuerza bruta (no gasta CPU)
    return html(paginaLogin("Usuario o clave incorrectos."), 401);
  }
  const exp = Math.floor(Date.now() / 1000) + DIAS_SESION * 86400;
  const h = new Headers({ Location: "/_elegir" });
  h.append("Set-Cookie", cookie("sesion", `${exp}.${await firmar(env, "sesion:" + exp)}`, url, DIAS_SESION * 86400));
  return new Response(null, { status: 303, headers: h });
}

async function sesionValida(valor, env) {
  if (!valor || !env.SESSION_SECRET) return false;
  const [exp, firma] = valor.split(".");
  if (!/^\d+$/.test(exp || "") || Number(exp) < Date.now() / 1000) return false;
  return iguales(enc.encode(firma || ""), enc.encode(await firmar(env, "sesion:" + exp)));
}

async function credencialesOk(env, usuario, clave) {
  const [u1, u2, c1, c2] = await Promise.all([sha(usuario), sha(env.DEMO_USER), sha(clave), sha(env.DEMO_PASSWORD)]);
  return Boolean(iguales(u1, u2) & iguales(c1, c2)); // & (no &&): siempre compara las dos
}

async function firmar(env, dato) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const f = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(dato)));
  return btoa(String.fromCharCode(...f)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sha(s) { return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
function iguales(a, b) {
  if (a.length !== b.length) return 0;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0 ? 1 : 0;
}

function leerCookies(req) {
  const o = {};
  for (const par of (req.headers.get("Cookie") || "").split(";")) {
    const i = par.indexOf("=");
    if (i > 0) o[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return o;
}
function cookie(nombre, valor, url, maxAge) {
  const seguro = url.protocol === "https:" ? "; Secure" : "";
  return `${nombre}=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${seguro}`;
}

// ---------- Páginas propias ----------

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const ESTILO = `
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#14161a;color:#f1f1f1;font:16px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
main{width:100%;max-width:560px}h1{font-size:22px;margin:0 0 4px}p.s{margin:0 0 24px;color:#9aa0a6;font-size:14px}
label{display:block;margin:14px 0 6px;font-size:14px;color:#c9ccd0}input{width:100%;padding:14px;border-radius:10px;border:1px solid #3a3f46;background:#1d2025;color:#fff;font-size:16px}
button.p{width:100%;margin-top:20px;padding:14px;border:0;border-radius:10px;background:#f1f1f1;color:#14161a;font-size:16px;font-weight:600}
.e{margin-top:14px;color:#ff8a80;font-size:14px}.g{display:grid;gap:12px}
.t{display:block;padding:18px 20px;border-radius:14px;background:#1d2025;border:1px solid #2c3036;border-left:6px solid var(--c);color:inherit;text-decoration:none}
.t b{font-size:20px;display:block}.t span{color:#9aa0a6;font-size:14px}
form.o{margin-top:24px;text-align:center}button.l{background:none;border:0;color:#9aa0a6;font-size:14px;text-decoration:underline}`;

function paginaLogin(error) {
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Demos · Berutti Group</title><style>${ESTILO}</style>
<main><h1>Demos · Berutti Group</h1><p class="s">Acceso privado del equipo.</p>
<form method="post" action="/_login"><label for="u">Usuario</label><input id="u" name="usuario" autocomplete="username" autocapitalize="none" required>
<label for="c">Clave</label><input id="c" name="clave" type="password" autocomplete="current-password" required>
<button class="p" type="submit">Entrar</button>${error ? `<div class="e">${error}</div>` : ""}</form></main></html>`;
}

function paginaElegir() {
  const tarjetas = DEMOS.map((d) =>
    `<a class="t" style="--c:${d.color}" href="/_entrar/${d.id}"><b>${d.rubro}</b><span>${d.nombre}</span></a>`).join("");
  return html(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Elegir demo · Berutti Group</title><style>${ESTILO}</style>
<main><h1>¿Qué demo mostramos?</h1><p class="s">Página, panel (/admin) y turnos (/turnos) de cada una.</p><div class="g">${tarjetas}</div>
<form class="o" method="post" action="/_salir"><button class="l" type="submit">Salir</button></form></main></html>`);
}

function html(cuerpo, status = 200) {
  return new Response(cuerpo, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
function texto(m, status) { return new Response(m, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }); }
function redirigir(ruta, url) { return new Response(null, { status: 302, headers: { Location: ruta, "Cache-Control": "no-store" } }); }
