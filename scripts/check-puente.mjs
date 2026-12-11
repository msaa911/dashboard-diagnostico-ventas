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

// 5. permitirDestino tiene que mandar el puerto: sin él, el lado nativo no
//    puede distinguir Ollama (11434) de cualquier otro servicio local.
antes = llamadas.length;
await ventana.diagnostico.permitirDestino('localhost', 9090).catch(() => {});
afirmar(
  llamadas.length === antes + 1 &&
    llamadas[antes].cmd === 'permitir_destino' &&
    llamadas[antes].args.puerto === 9090,
  `permitirDestino no mandó el puerto al comando nativo (args: ${JSON.stringify(llamadas[antes]?.args)})`
);

// Y sin puerto tiene que viajar null, no 0 ni undefined.
antes = llamadas.length;
await ventana.diagnostico.permitirDestino('api.proveedor.com').catch(() => {});
afirmar(
  llamadas[antes].args.puerto === null,
  `permitirDestino sin puerto mandó ${JSON.stringify(llamadas[antes]?.args.puerto)} en lugar de null`
);

// 6. La clave de API sale por el puente, no se guarda en el webview: si estos
//    comandos desaparecen, la clave vuelve al almacenamiento en texto plano.
for (const [metodo, cmd] of [['guardarClave', 'guardar_clave'], ['leerClave', 'leer_clave']]) {
  afirmar(
    typeof ventana.diagnostico[metodo] === 'function',
    `el puente no expone ${metodo}(): la clave no tendría dónde guardarse cifrada`
  );
}
if (typeof ventana.diagnostico.guardarClave === 'function') {
  antes = llamadas.length;
  await ventana.diagnostico.guardarClave('secreta').catch(() => {});
  afirmar(
    llamadas[antes]?.cmd === 'guardar_clave' && llamadas[antes]?.args.clave === 'secreta',
    `guardarClave no llamó a guardar_clave con la clave (args: ${JSON.stringify(llamadas[antes]?.args)})`
  );
}
if (typeof ventana.diagnostico.leerClave === 'function') {
  antes = llamadas.length;
  await ventana.diagnostico.leerClave().catch(() => {});
  afirmar(llamadas[antes]?.cmd === 'leer_clave', 'leerClave no llamó a leer_clave');
}

// 7. La guía de uso sale por el puente: el botón de Inicio la abre con el
//    visor del sistema. Si el comando nativo desaparece, el botón queda
//    apuntando a la nada y el usuario no tiene cómo llegar a la guía.
afirmar(
  typeof ventana.diagnostico.abrirGuia === 'function',
  'el puente no expone abrirGuia(): el botón "Ver guía de uso" no podría abrir el PDF'
);
if (typeof ventana.diagnostico.abrirGuia === 'function') {
  antes = llamadas.length;
  await ventana.diagnostico.abrirGuia().catch(() => {});
  afirmar(
    llamadas[antes]?.cmd === 'abrir_guia',
    `abrirGuia no llamó a abrir_guia (cmd: ${llamadas[antes]?.cmd})`
  );
}

if (fallos.length) {
  console.error(`FALLA ${ruta}`);
  for (const f of fallos) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`ok  ${ruta}: IPC aislado, externas por la app, guardado nativo`);
