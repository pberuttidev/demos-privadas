// Arma dist/ con las 5 demos (dist/_d/<id>/...) y genera src/cabeceras.generated.js.
//   node scripts/armar.mjs                   rearma antes las demos en ..\demos-rubros y despues las copia
//   node scripts/armar.mjs --sin-rearmar     solo copia lo que ya esta armado
//   node scripts/armar.mjs --solo brio,brio-base   rearma y cambia SOLO esas; las demás quedan como estaban en dist/
//                                            (para no publicar de paso un cambio sin terminar de otro proyecto)
//   node scripts/armar.mjs --origen <ruta>   otra carpeta de demos-rubros
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEMOS } from "../src/demos.js";

const aca = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const iSolo = args.indexOf("--solo");
const solo = iSolo >= 0 ? (args[iSolo + 1] ?? "").split(",").filter(Boolean) : null;
const sinRearmar = args.includes("--sin-rearmar") || !!solo;
// Las que salen de una sola config de ..\demos-rubros (las de rubro las arma armar-rubros.mjs).
const CONFIG_DE = { "brio": "config/demo-completa.json", "brio-base": "config/demo-base.json" };
// Las que se pueden rearmar solas con --solo.
const SOLAS = { ...Object.fromEntries(Object.keys(CONFIG_DE).map((id) => [id, () => armarBrio(id)])), tilo: armarTilo, pausa: () => correr(["scripts/armar-rubros.mjs", "pausa"]) };
const i = args.indexOf("--origen");
const origen = resolve(i >= 0 ? args[i + 1] : join(aca, "..", "demos-rubros"));

if (!existsSync(origen)) fallar(`No existe la carpeta de origen: ${origen}`);

if (!sinRearmar) {
  console.log("Rearmando las demos en", origen);
  correr(["scripts/armar-rubros.mjs"]);
  for (const id of Object.keys(CONFIG_DE)) armarBrio(id);
}
if (solo) {
  const mal = solo.filter((id) => !SOLAS[id]);
  if (!solo.length || mal.length) fallar(`--solo acepta: ${Object.keys(SOLAS).join(", ")}`);
  const faltan = DEMOS.filter((d) => !solo.includes(d.id) && !existsSync(join(aca, "dist", "_d", d.id, "index.html"))).map((d) => d.id);
  if (faltan.length) fallar(`En dist/ faltan ${faltan.join(", ")}: corré npm run armar completo.`);
  solo.forEach((id) => SOLAS[id]());
}

// Fuelle y Nácar viven en ..\turnos. Se rearman siempre que se rearma (son rápidas), salvo con --sin-rearmar.
if (!sinRearmar) {
  const turnos = resolve(origen, "..", "turnos");
  for (const [negocio, salida] of [["demo-barberia", "dist-demo-fuelle"], ["demo-belleza", "dist-demo-nacar"]]) {
    const r = spawnSync(process.execPath, ["scripts/build.mjs", "--negocio", negocio, "--modo", "demo", "--salida", salida], { cwd: turnos, stdio: "inherit" });
    if (r.status !== 0) fallar(`Fallo el armado de ${negocio} en ${turnos}`);
  }
}

if (!sinRearmar) {
  const ropa = resolve(origen, "..", "ropa");
  const r = spawnSync(process.execPath, ["scripts/build.mjs", "--negocio", "demo-ropa", "--modo", "demo", "--salida", "dist-demo-ropa"], { cwd: ropa, stdio: "inherit" });
  if (r.status !== 0) fallar(`Fallo el armado de demo-ropa en ${ropa}`);
}

// El Centro Español vive en ..\clubes (sitio estático, modo demo con noindex).
if (!sinRearmar) {
  const clubes = resolve(origen, "..", "clubes");
  const r = spawnSync(process.execPath, ["scripts/build.mjs", "--negocio", "centro-espanol", "--modo", "demo", "--salida", "dist-demo-centro-espanol"], { cwd: clubes, stdio: "inherit" });
  if (r.status !== 0) fallar(`Fallo el armado del Centro Español en ${clubes}`);
}

// Tilo (clínica odontológica) vive en ..\odontologia.
if (!sinRearmar) armarTilo();

const dist = join(aca, "dist");
if (!solo) rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "_d"), { recursive: true });

const generado = join(aca, "src", "cabeceras.generated.js");
const cabeceras = solo ? { ...(await import(pathToFileURL(generado).href)).default } : {};
let archivos = 0, bytes = 0;
for (const d of DEMOS) {
  if (solo && !solo.includes(d.id)) {
    const { n, b } = contar(join(dist, "_d", d.id));
    archivos += n; bytes += b;
    continue;
  }
  const desde = join(origen, d.carpeta);
  if (!existsSync(join(desde, "index.html"))) fallar(`Falta ${d.carpeta}/index.html. Armala primero (o corre sin --sin-rearmar).`);
  const hasta = join(dist, "_d", d.id);
  rmSync(hasta, { recursive: true, force: true });
  cpSync(desde, hasta, { recursive: true });
  // El _headers de cada demo no sirve dentro de una subcarpeta: lo leemos y lo aplica el Worker.
  const h = join(hasta, "_headers");
  if (existsSync(h)) {
    cabeceras[d.id] = leerBloqueGeneral(readFileSync(h, "utf8"));
    rmSync(h);
  } else cabeceras[d.id] = {};
  // Un _redirects dentro de una subcarpeta no lo aplica nadie: no se publica.
  rmSync(join(hasta, "_redirects"), { force: true });
  const { n, b, grande } = contar(hasta);
  if (grande) fallar(`${d.id}: hay un archivo de mas de 25 MiB (limite de Workers Assets): ${grande}`);
  archivos += n; bytes += b;
  console.log(`  ${d.id.padEnd(7)} ${String(n).padStart(4)} archivos  ${(b / 1048576).toFixed(1)} MB  <- ${d.carpeta}`);
}
if (archivos > 20000) fallar(`${archivos} archivos: pasa el limite de 20.000 del plan Free.`);

writeFileSync(generado,
  "// Generado por scripts/armar.mjs. No editar a mano.\nexport default " + JSON.stringify(cabeceras, null, 2) + ";\n");
console.log(`Listo: ${archivos} archivos, ${(bytes / 1048576).toFixed(1)} MB en dist/`);

function armarBrio(id) {
  correr(["scripts/build.mjs", "--modo", "demo", "--config", CONFIG_DE[id], "--salida", DEMOS.find((d) => d.id === id).carpeta]);
}
function armarTilo() {
  const odontologia = resolve(origen, "..", "odontologia");
  const r = spawnSync(process.execPath, ["scripts/build.mjs", "--modo", "demo", "--salida", "dist-demo-tilo"], { cwd: odontologia, stdio: "inherit" });
  if (r.status !== 0) fallar(`Fallo el armado de Tilo en ${odontologia}`);
}
function correr(a) {
  const r = spawnSync(process.execPath, a, { cwd: origen, stdio: "inherit" });
  if (r.status !== 0) fallar(`Fallo: node ${a.join(" ")}`);
}
// Devuelve las cabeceras del bloque "/*" de un _headers.
function leerBloqueGeneral(txt) {
  const out = {};
  let dentro = false;
  for (const linea of txt.split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith("#")) continue;
    if (!/^\s/.test(linea)) { dentro = linea.trim() === "/*"; continue; }
    if (!dentro) continue;
    const k = linea.indexOf(":");
    if (k > 0) out[linea.slice(0, k).trim()] = linea.slice(k + 1).trim();
  }
  return out;
}
function contar(dir) {
  let n = 0, b = 0, grande = null;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { const r = contar(p); n += r.n; b += r.b; grande ??= r.grande; }
    else { const s = statSync(p).size; n++; b += s; if (s > 25 * 1048576) grande = p; }
  }
  return { n, b, grande };
}
function fallar(m) { console.error("ERROR: " + m); process.exit(1); }
