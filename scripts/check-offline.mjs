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

// Los enlaces de navegación no rompen el modo offline, pero el webview los
// bloquea por defecto: se avisan para que se abran con el navegador del sistema.
for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["']/gi)) {
  avisos.push(`enlace externo bloqueado por el webview: ${m[1]}`);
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

// --- Resultado -------------------------------------------------------------
for (const a of avisos) console.warn(`aviso: ${a}`);

if (errores.length) {
  console.error(`\n${errores.length} problema(s):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('offline OK: sin recursos remotos y con CSP cerrada');
