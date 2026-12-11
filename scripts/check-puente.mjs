// Verifica el puente de native-http.js sin abrir la app.
//
// El bug que motivó este chequeo: el fetch reemplazado también interceptaba
// http://ipc.localhost, el transporte interno de Tauri. Cada invoke se
// reenviaba a sí mismo hasta colgar la app. Este test falla si eso vuelve.
//
// Uso: node scripts/check-puente.mjs [ruta-al-puente]

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const ruta = resolve(process.argv[2] || 'src/native-http.js');
const codigo = readFileSync(ruta, 'utf8');

const llamadas = [];
const ventana = {
  location: { href: 'http://tauri.localhost/', host: 'tauri.localhost' },
  __TAURI__: {
    core: {
      invoke: async (cmd, args) => {
        llamadas.push({ cmd, args });
        return { status: 200, headers: [], body: '' };
      },
    },
  },
  fetch: async (url) => ({ origen: 'navegador', url: String(url) }),
};

const contexto = vm.createContext({
  window: ventana,
  Headers,
  Request,
  Response,
  URL,
  DOMException,
  btoa,
  Promise,
  Error,
  String,
  Object,
  Array,
  Uint8Array,
  console,
});

vm.runInContext(codigo, contexto);

const fallos = [];
function afirmar(condicion, mensaje) {
  if (!condicion) fallos.push(mensaje);
}

// 1. El IPC de Tauri no se toca.
let antes = llamadas.length;
await ventana.fetch('http://ipc.localhost/destinos_permitidos');
afirmar(
  llamadas.length === antes,
  'el fetch interceptó http://ipc.localhost (IPC de Tauri) y lo reenvió al comando nativo'
);

// 2. Un archivo propio de la app tampoco sale por el lado nativo.
antes = llamadas.length;
await ventana.fetch('http://tauri.localhost/index.html');
afirmar(llamadas.length === antes, 'el fetch interceptó un archivo propio de la app');

// 3. Una llamada externa sí tiene que salir por el comando nativo.
antes = llamadas.length;
await ventana.fetch('https://api.openai.com/v1/models');
afirmar(
  llamadas.length === antes + 1 && llamadas[antes].cmd === 'http_request',
  'una llamada externa no pasó por http_request'
);

// 4. Guardar un archivo usa el diálogo nativo, no una descarga del webview.
await ventana.diagnostico.guardarBytes('prueba.txt', new Uint8Array([104, 105]));
afirmar(
  llamadas.some((c) => c.cmd === 'guardar_archivo'),
  'guardarBytes no llamó a guardar_archivo'
);

if (fallos.length) {
  console.error(`FALLA ${ruta}`);
  for (const f of fallos) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`ok  ${ruta}: IPC aislado, externas por la app, guardado nativo`);
