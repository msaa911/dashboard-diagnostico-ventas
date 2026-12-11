#!/usr/bin/env node
// Comprobación offline del frontend.
//
// La app de escritorio sólo puede hablar con el mundo por el comando nativo.
// Si el HTML carga un script, una hoja de estilos, una tipografía o una imagen
// desde una URL remota, la app deja de funcionar sin internet y la CSP tiene
// que abrirse para permitirlo. Este chequeo falla en ese caso.
//
// Uso: node scripts/check-offline.mjs

import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errores = [];
const avisos = [];

function leer(rel) {
  const abs = resolve(raiz, rel);
  if (!existsSync(abs)) {
    errores.push(`falta el archivo ${rel}`);
    return '';
  }
  return readFileSync(abs, 'utf8');
}

// --- 1. Recursos remotos en el HTML ---------------------------------------
const html = leer('src/index.html');

const cargasRemotas = [
  { nombre: 'script', re: /<script[^>]+src\s*=\s*["'](https?:\/\/[^"']+)["']/gi },
  { nombre: 'stylesheet', re: /<link[^>]+href\s*=\s*["'](https?:\/\/[^"']+)["']/gi },
  { nombre: 'imagen', re: /<img[^>]+src\s*=\s*["'](https?:\/\/[^"']+)["']/gi },
  { nombre: 'iframe', re: /<iframe[^>]+src\s*=\s*["'](https?:\/\/[^"']+)["']/gi },
  { nombre: 'css url()', re: /url\(\s*["']?(https?:\/\/[^)"']+)/gi },
];

for (const { nombre, re } of cargasRemotas) {
  for (const m of html.matchAll(re)) {
    errores.push(`carga remota de ${nombre}: ${m[1]}`);
  }
}

// Los enlaces de navegación no rompen el modo offline, pero el webview no los
// abre por su cuenta: la página los manda al navegador del sistema con
// `diagnostico.abrirEnlace`, que valida el destino contra una lista fija.
// Si ese puente no está, el enlace queda muerto y hay que avisarlo.
//
// Y si el dominio no está en esa lista, el enlace también queda muerto, en
// silencio y sólo en producción. Acá se compara contra los dominios del lado
// nativo para que el error aparezca en la comprobación y no frente al usuario.
const interceptor = /abrirEnlace\s*\(/.test(html);
const mainRs = leer('src-tauri/src/main.rs');
const bloqueDominios = mainRs.match(/const DOMINIOS_ENLACE[^=]*=\s*&\[([\s\S]*?)\];/);
const dominiosEnlace = bloqueDominios
  ? [...bloqueDominios[1].matchAll(/"([^"]+)"/g)].map(m => m[1].toLowerCase())
  : [];

for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["']/gi)) {
  const url = m[1];
  if (!interceptor) {
    avisos.push(`enlace externo sin interceptor, queda muerto en la app: ${url}`);
    continue;
  }
  if (!dominiosEnlace.length) {
    errores.push('no se pudo leer DOMINIOS_ENLACE de src-tauri/src/main.rs');
    break;
  }
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    errores.push(`enlace con URL inválida: ${url}`);
    continue;
  }
  const permitido = dominiosEnlace.some(d => host === d || host.endsWith(`.${d}`));
  if (!permitido) {
    errores.push(
      `el enlace ${url} no está en DOMINIOS_ENLACE: en la app no se abriría`
    );
  }
}

// --- 2. Dependencias vendorizadas -----------------------------------------
for (const rel of ['src/native-http.js', 'src/vendor/xlsx.full.min.js']) {
  const abs = resolve(raiz, rel);
  if (!existsSync(abs)) {
    errores.push(`falta la dependencia ${rel}`);
    continue;
  }
  const bytes = statSync(abs).size;
  if (bytes < 1024) errores.push(`${rel} parece vacío (${bytes} bytes)`);
}

// El lector de Excel no sale de npm: SheetJS Community Edition se publica sólo
// en cdn.sheetjs.com. Como el archivo se versiona acá, se fija su SHA-256 para
// que ningún cambio pase inadvertido y para dejar registrada la versión exacta
// que se está distribuyendo. Para actualizar: bajar la versión nueva, reemplazar
// el archivo y correr `Get-FileHash .\src\vendor\xlsx.full.min.js -Algorithm SHA256`.
// La 0.20.3 está fuera del rango afectado por CVE-2023-30533 (< 0.19.3) y
// CVE-2024-22363 (< 0.20.2).
const HUELLAS_FIJADAS = {
  'src/vendor/xlsx.full.min.js':
    'cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41',
};

for (const [rel, esperado] of Object.entries(HUELLAS_FIJADAS)) {
  const abs = resolve(raiz, rel);
  if (!existsSync(abs)) continue; // ya se reportó arriba
  const real = createHash('sha256').update(readFileSync(abs)).digest('hex');
  if (real !== esperado) {
    errores.push(
      `${rel} no coincide con el hash fijado.\n` +
        `    esperado: ${esperado}\n` +
        `    actual:   ${real}\n` +
        '    Si actualizaste la dependencia a propósito, fijá el hash nuevo en check-offline.mjs.'
    );
  }
}

// --- 3. La CSP no puede autorizar hosts remotos ---------------------------
let conf = '';
try {
  conf = leer('src-tauri/tauri.conf.json');
} catch {
  errores.push('no se pudo leer src-tauri/tauri.conf.json');
}

if (conf) {
  let csp = '';
  try {
    csp = JSON.parse(conf)?.app?.security?.csp ?? '';
  } catch (e) {
    errores.push(`tauri.conf.json no es JSON válido: ${e.message}`);
  }
  if (!csp) {
    errores.push('tauri.conf.json no define app.security.csp');
  } else {
    if (/https?:\/\//i.test(csp.replace(/http:\/\/ipc\.localhost/g, ''))) {
      errores.push(`la CSP autoriza un host remoto: ${csp}`);
    }
    if (!/connect-src[^;]*ipc:/i.test(csp)) {
      errores.push('la CSP no permite el canal IPC en connect-src');
    }
  }
}

// --- 4. Los recursos que la app promete abrir tienen que existir -----------
// La guía de uso viaja dentro del instalador y el enlace "Ver guía de uso" la
// abre. Si alguien renombra el PDF (el archivo lleva un sufijo de versión), la
// ruta de tauri.conf.json queda apuntando al vacío y el enlace falla en la
// máquina del usuario. Acá se avisa antes de compilar.
const confTauri = leer('src-tauri/tauri.conf.json');
if (confTauri) {
  let recursos = [];
  try {
    recursos = JSON.parse(confTauri)?.bundle?.resources ?? [];
  } catch (e) {
    errores.push(`tauri.conf.json no es JSON válido: ${e.message}`);
  }
  const pares = Array.isArray(recursos)
    ? recursos.map((r) => [r, r])
    : Object.entries(recursos || {});
  for (const [origen] of pares) {
    // Las rutas son relativas a src-tauri/, donde vive tauri.conf.json.
    const abs = resolve(raiz, 'src-tauri', origen);
    if (!existsSync(abs)) {
      errores.push(
        `el recurso "${origen}" de tauri.conf.json no existe: el enlace que lo abre va a fallar`
      );
    }
  }
}

// --- Resultado -------------------------------------------------------------
for (const a of avisos) console.warn(`aviso: ${a}`);

if (errores.length) {
  console.error(`\n${errores.length} problema(s):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('offline OK: sin recursos remotos, con CSP cerrada y los recursos presentes');
