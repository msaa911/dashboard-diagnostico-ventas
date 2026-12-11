// Verifica el tope de tamaño en la importación de archivos.
//
// El problema que motiva este chequeo: la app leía cualquier archivo que se
// eligiera, sin mirar cuánto pesaba, y le pasaba el buffer entero a XLSX.read.
// Un .xlsx es un zip: un archivo de pocos MB puede descomprimirse a cientos de
// MB en memoria. Sumado a CVE-2024-22363 (ReDoS en el lector de SheetJS), un
// solo archivo podía colgar la app o agotar la memoria de la máquina.
//
// El tope tiene que aplicarse ANTES de tocar el archivo, y tiene que ser un
// número real, no una promesa en un comentario.
//
// Uso: node scripts/check-import-cap.mjs [ruta-al-index.html]

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rutaHtml = resolve(process.argv[2] || 'src/index.html');
const html = readFileSync(rutaHtml, 'utf8');

const fallos = [];
const afirmar = (cond, msg) => { if (!cond) fallos.push(msg); };

// --- 1. La constante en bytes, con un valor concreto -----------------------
// Se busca explícitamente la de BYTES, no cualquier TOPE_ARCHIVO*: la de MB es
// sólo la unidad con la que se muestra el mensaje. El valor puede apoyarse en
// la de MB, así que las dos se evalúan juntas.
const mBytes = html.match(/const\s+TOPE_ARCHIVO_BYTES\s*=\s*([^;]+);/);
afirmar(Boolean(mBytes), 'no hay una constante TOPE_ARCHIVO_BYTES en index.html');
const mMb = html.match(/const\s+TOPE_ARCHIVO_MB\s*=\s*([^;]+);/);
afirmar(Boolean(mMb), 'no hay una constante TOPE_ARCHIVO_MB en index.html');

let topeBytes = 0;
if (mBytes) {
  try {
    const exprMb = mMb ? mMb[1] : '0';
    topeBytes = Function(
      `"use strict"; const TOPE_ARCHIVO_MB = (${exprMb}); return (${mBytes[1]});`
    )();
  } catch (e) {
    fallos.push(`el tope no es una expresión numérica evaluable: ${mBytes[1]} (${e.message})`);
  }
  afirmar(
    Number.isFinite(topeBytes) && topeBytes > 0,
    `el tope evaluó a ${topeBytes}`
  );
  // Por debajo de 1 MB rompe archivos legítimos; por encima de 200 MB deja de
  // proteger la memoria de un equipo de oficina.
  afirmar(
    topeBytes >= 1024 * 1024 && topeBytes <= 200 * 1024 * 1024,
    `el tope de ${topeBytes} bytes está fuera de un rango razonable (1 MB a 200 MB)`
  );
}

// --- 2. El chequeo ocurre dentro de readFiles, antes de XLSX.read ----------
const iReadFiles = html.indexOf('async function readFiles');
afirmar(iReadFiles > 0, 'no encuentro readFiles() en index.html');

if (iReadFiles > 0) {
  const iFinReadFiles = html.indexOf('\nfunction headerRow', iReadFiles);
  afirmar(iFinReadFiles > iReadFiles, 'no pude delimitar el cuerpo de readFiles()');
  const cuerpo = html.slice(iReadFiles, iFinReadFiles > 0 ? iFinReadFiles : iReadFiles + 2000);

  // a) Se compara el tamaño del archivo contra el tope.
  const iCheck = cuerpo.search(/\.size\s*>\s*TOPE_ARCHIVO_BYTES/);
  afirmar(iCheck >= 0, 'readFiles() no compara file.size contra el tope antes de leer');

  // b) La comparación aparece ANTES de la llamada a XLSX.read.
  const iRead = cuerpo.indexOf('XLSX.read');
  afirmar(iRead > 0, 'readFiles() no llama a XLSX.read donde se esperaba');
  if (iCheck >= 0 && iRead > 0) {
    afirmar(iCheck < iRead, 'el tope se evalúa DESPUÉS de XLSX.read: no protege nada');

    // c) Un archivo rechazado no puede seguir al parser: el corte tiene que
    //    estar entre la comprobación y la lectura.
    const entre = cuerpo.slice(iCheck, iRead);
    afirmar(
      /(?:return|continue|throw)\b/.test(entre),
      'la comprobación de tamaño no corta el flujo: el archivo sigue al parser'
    );
  }
}

// --- 3. El mensaje nombra el límite en MB, no falla en silencio ------------
afirmar(
  /TOPE_ARCHIVO_MB/.test(html),
  'no se muestra el límite en MB al rechazar un archivo'
);

// --- Resultado -------------------------------------------------------------
if (fallos.length) {
  console.error(`\nFALLA ${rutaHtml}`);
  for (const f of fallos) console.error(`  - ${f}`);
  process.exit(1);
}

const mb = (topeBytes / (1024 * 1024)).toFixed(0);
console.log(`import-cap OK: tope de ${mb} MB aplicado antes de leer el archivo`);
