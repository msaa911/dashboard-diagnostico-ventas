// Verifica el pipeline real de importación: fechas y números.
//
// Los dos bugs que motivaron este chequeo, ambos invisibles en un navegador
// pero visibles en la app empaquetada:
//
//   1. XLSX.read con raw:false convertía los CSV "2026-11-01" en un serial con
//      fracción horaria (46326.874), que parse_date_code devuelve como 31/10.
//      Todo el tablero quedaba corrido un día.
//   2. Ese mismo raw:false reinterpretaba los importes con formato local
//      ("1.234,56") como 1.23456, y los totales salían mal.
//
// Las funciones y las opciones de lectura se extraen del propio index.html, así
// el test falla si alguien vuelve a raw:false o cambia toISO.
//
// Uso: node scripts/check-import.mjs [ruta-al-index.html]

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const raiz = resolve('.');

const rutaHtml = resolve(process.argv[2] || 'src/index.html');
const html = readFileSync(rutaHtml, 'utf8');
const XLSX = require(resolve(raiz, 'src/vendor/xlsx.full.min.js'));

const fallos = [];
const afirmar = (cond, msg) => { if (!cond) fallos.push(msg); };

// --- 1. Opciones de lectura, tal como están en el código -------------------
const mOpc = html.match(/XLSX\.read\([^,]+,\s*(\{[^{}]*\})\)/);
if (!mOpc) {
  console.error('No encontré la llamada a XLSX.read en ' + rutaHtml);
  process.exit(1);
}
// Las opciones son un literal de objeto: se evalúan en un sandbox vacío.
const opciones = vm.runInNewContext(`(${mOpc[1]})`, {});
console.log('opciones de lectura:', JSON.stringify(opciones));

// --- 2. Extraer toISO, toNum y lastDay del HTML ----------------------------
function extraer(nombre, hasta) {
  const i = html.indexOf(`function ${nombre}(`);
  if (i < 0) return null;
  const j = html.indexOf(hasta, i);
  if (j < 0) return null;
  return html.slice(i, j);
}

const fuenteLastDay = (html.match(/^const lastDay = .*$/m) || [])[0] || '';
const fuenteToISO = extraer('toISO', '\nfunction toNum');
const fuenteToNum = extraer('toNum', '\nasync function readFiles');

for (const [n, f] of [['lastDay', fuenteLastDay], ['toISO', fuenteToISO], ['toNum', fuenteToNum]]) {
  if (!f) {
    console.error(`No pude extraer ${n}() de ${rutaHtml}`);
    process.exit(1);
  }
}

const sandbox = vm.createContext({ XLSX, window: { XLSX }, Date, String, Number, Math, isFinite, parseFloat, RegExp });
const { toISO, toNum } = vm.runInContext(
  `${fuenteLastDay}\n${fuenteToISO}\n${fuenteToNum}\n({ toISO, toNum })`,
  sandbox
);

// --- 3. Leer archivos con las opciones reales ------------------------------
function leer(contenido) {
  const wb = XLSX.read(contenido, opciones);
  const hoja = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null, blankrows: false });
}

// --- 4. Los casos ---------------------------------------------------------
// 4a. CSV con fecha ISO: no puede correrse un día.
const csv = 'fecha,cliente,importe\n2026-11-01,Kiosco,"1.234,56"\n2026-11-20,Kiosco,200\n';
const filasCsv = leer(Buffer.from(csv)).slice(1);
afirmar(filasCsv.length === 2, `el CSV de prueba devolvió ${filasCsv.length} filas en vez de 2`);
if (filasCsv.length === 2) {
  afirmar(
    toISO(filasCsv[0][0]) === '2026-11-01',
    `fecha CSV 2026-11-01 se leyó como ${toISO(filasCsv[0][0])} (corrimiento de zona horaria)`
  );
  afirmar(
    toISO(filasCsv[1][0]) === '2026-11-20',
    `fecha CSV 2026-11-20 se leyó como ${toISO(filasCsv[1][0])} (corrimiento de zona horaria)`
  );
  afirmar(
    toNum(filasCsv[0][2]) === 1234.56,
    `importe "1.234,56" se leyó como ${toNum(filasCsv[0][2])} en vez de 1234.56`
  );
}

// 4b. CSV con fecha dd/mm/aaaa.
const filasDmy = leer(Buffer.from('fecha,cliente,importe\n01/11/2026,Kiosco,100\n20/11/2026,Kiosco,200\n')).slice(1);
afirmar(
  toISO(filasDmy[0]?.[0]) === '2026-11-01',
  `fecha CSV 01/11/2026 se leyó como ${toISO(filasDmy[0]?.[0])}`
);
afirmar(
  toISO(filasDmy[1]?.[0]) === '2026-11-20',
  `fecha CSV 20/11/2026 se leyó como ${toISO(filasDmy[1]?.[0])}`
);

// 4c. XLSX con seriales enteros (lo que Excel guarda de verdad).
const hoja = XLSX.utils.aoa_to_sheet([
  ['fecha', 'cliente', 'importe'],
  [46327, 'Kiosco', 1234.56],
  [46346, 'Kiosco', 98.1],
]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, hoja, 'Hoja1');
const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer', cellDates: false });
const filasXlsx = leer(xlsxBuf).slice(1);
afirmar(
  toISO(filasXlsx[0]?.[0]) === '2026-11-01',
  `fecha XLSX (serial 46327) se leyó como ${toISO(filasXlsx[0]?.[0])}`
);
afirmar(
  toNum(filasXlsx[0]?.[2]) === 1234.56,
  `importe XLSX se leyó como ${toNum(filasXlsx[0]?.[2])} en vez de 1234.56`
);

// 4d. Nada de esto puede romper el alta manual de fechas.
afirmar(toISO('2026-12-31') === '2026-12-31', 'toISO rompió con una fecha ISO simple');
afirmar(toISO('31/12/2026') === '2026-12-31', 'toISO rompió con dd/mm/aaaa');
afirmar(toISO('2026-02-30') === null, 'toISO aceptó el 30 de febrero');
afirmar(toISO('') === null && toISO(null) === null, 'toISO aceptó un valor vacío');

// --- 5. Resultado ---------------------------------------------------------
if (fallos.length) {
  console.error(`\nFALLA ${rutaHtml}`);
  for (const f of fallos) console.error(`  - ${f}`);
  process.exit(1);
}

console.log('import OK: fechas y números correctos en CSV y XLSX');
