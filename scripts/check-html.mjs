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

// 2. init() no puede esperar nada antes de armar el tablero.
//
// El bug que motivó este chequeo: se agregó `await cargarClave()` antes de
// `loadEmbedded()`, y en esa ventana el callback de `document.fonts.ready`
// corría `renderEvo()` con el período todavía vacío. Resultado: una excepción
// en cada arranque que ningún chequeo veía, porque sólo se nota en la consola.
// La regla: en init(), ningún `await` a nivel de sentencia puede aparecer antes
// de la última llamada a `loadEmbedded()` (la del arranque, no la del handler
// de «Ver ejemplo»).
const inicio = html.search(/async function init\(\)\s*\{/);
if (inicio === -1) {
  errores.push('no encuentro async function init()');
} else {
  // Recorto el cuerpo contando llaves, para no confundirme con las de adentro.
  let i = html.indexOf('{', inicio), nivel = 0, fin = -1;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') nivel++;
    else if (html[j] === '}') { nivel--; if (nivel === 0) { fin = j; break; } }
  }
  const cuerpo = fin === -1 ? '' : html.slice(i, fin);
  if (!cuerpo) {
    errores.push('no pude delimitar el cuerpo de init()');
  } else {
    // Un await "de sentencia" arranca la línea. Los que van dentro de una
    // expresión (`if (!(await f()))`, `await x` como argumento) no cuentan.
    const awaitLinea = cuerpo.match(/\n[ \t]*await\b/);
    const posAwait = awaitLinea ? awaitLinea.index : -1;
    const posTablero = cuerpo.lastIndexOf('loadEmbedded(');
    if (posTablero === -1) {
      errores.push('init() ya no llama a loadEmbedded()');
    } else if (posAwait !== -1 && posAwait < posTablero) {
      const linea = html.slice(0, inicio + i + posAwait).split('\n').length;
      errores.push(
        `init() espera algo (await, línea ${linea}) antes de loadEmbedded(): en esa ventana el callback de document.fonts renderiza con el período vacío`
      );
    }
  }
}

// 3. El selector de archivos y el filtro tienen que aceptar los mismos formatos.
//
// El bug que motivó este chequeo: el `accept` del input mostraba tres formatos
// y el filtro de `startImport` aceptaba cinco. El usuario veía un botón que
// prometía menos de lo que la app soporta, y no había forma de elegir un .ods
// aunque la app lo lea perfectamente. La app tiene que decir todo lo que acepta.
const mAccept = html.match(/<input[^>]*id="fileIn"[^>]*accept="([^"]+)"/i);
const mFiltro = html.match(/filter\(\s*f\s*=>\s*\/\\\.\(([a-z|]+)\)\$\/i\.test/);
if (!mAccept) {
  errores.push('no encuentro el accept del selector de archivos');
} else if (!mFiltro) {
  errores.push('no encuentro el filtro de extensiones en startImport()');
} else {
  const delAccept = new Set(mAccept[1].split(',').map(s => s.trim().replace(/^\./, '').toLowerCase()).filter(Boolean));
  const delFiltro = new Set(mFiltro[1].split('|').map(s => s.trim().toLowerCase()).filter(Boolean));
  const soloAccept = [...delAccept].filter(x => !delFiltro.has(x));
  const soloFiltro = [...delFiltro].filter(x => !delAccept.has(x));
  if (soloAccept.length || soloFiltro.length) {
    errores.push(
      `el selector y el filtro aceptan formatos distintos — solo en el selector: [${soloAccept}] · solo en el filtro: [${soloFiltro}]`
    );
  }
}

if (errores.length) {
  console.error(`\n${errores.length} problema(s):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`html OK: ${bloques.length} bloque(s) de script compilan y el tablero se arma antes de esperar`);
