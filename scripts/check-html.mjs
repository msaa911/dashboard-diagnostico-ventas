#!/usr/bin/env node
// Chequeo estructural del HTML.
//
// La app entera vive en un solo archivo de medio megabyte. Un error de sintaxis
// ahí no rompe el build: rompe la ventana en blanco, en la máquina del usuario.
// Esto compila cada bloque de script embebido sin ejecutarlo.
//
// Uso: node scripts/check-html.mjs

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(resolve(raiz, 'src/index.html'), 'utf8');

const bloques = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
const errores = [];

if (!bloques.length) {
  errores.push('no se encontró ningún bloque de script embebido');
}

bloques.forEach((m, i) => {
  try {
    // Compila sin ejecutar: valida sintaxis, no toca el DOM.
    new Function(m[1]);
  } catch (e) {
    const linea = html.slice(0, m.index).split('\n').length;
    errores.push(`bloque ${i + 1} (desde la línea ${linea}): ${e.message}`);
  }
});

// Las funciones que el arreglo del demo necesita que existan.
const requeridas = ['verEjemplo', 'volverAMisDatos', 'irAlInicio'];
for (const fn of requeridas) {
  if (!new RegExp(`function\\s+${fn}\\s*\\(`).test(html)) {
    errores.push(`falta la función ${fn}()`);
  }
}
if (/IDB\.del\(\)/.test(html)) {
  errores.push('IDB.del() sigue en el código: «Ver ejemplo» no debe borrar el dataset');
}

if (errores.length) {
  console.error(`\n${errores.length} problema(s):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`html OK: ${bloques.length} bloque(s) de script compilan`);
