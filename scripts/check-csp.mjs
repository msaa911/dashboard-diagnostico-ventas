// Verifica que la CSP permita los estilos en línea.
//
// El bug que motivó este chequeo: Tauri inyecta un nonce en style-src al servir
// la página, y por la especificación de CSP, cuando hay un nonce (o un hash),
// 'unsafe-inline' se ignora. Resultado: los 22 atributos style="..." del HTML
// quedaban muertos en la app empaquetada — aunque funcionaran en un navegador.
// El gráfico de Evolución se salía de su tarjeta y todos los altos fijos caían
// a automático.
//
// La solución es declarar style-src-attr 'unsafe-inline', que Tauri no toca.
// Este test falla si alguien la borra o si reaparece un handler inline on*=
// (también bloqueado por script-src con nonce/hash).
//
// Uso: node scripts/check-csp.mjs

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const raiz = resolve('.');
const conf = JSON.parse(readFileSync(resolve(raiz, 'src-tauri/tauri.conf.json'), 'utf8'));
const html = readFileSync(resolve(raiz, 'src/index.html'), 'utf8');

const fallos = [];
const afirmar = (cond, msg) => { if (!cond) fallos.push(msg); };

const csp = conf?.app?.security?.csp ?? '';

// 1. style-src-attr tiene que autorizar los estilos en línea.
afirmar(csp.length > 0, 'tauri.conf.json no define app.security.csp');
const directivas = Object.fromEntries(
  csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const [k, ...v] = d.split(/\s+/);
    return [k, v.join(' ')];
  })
);
afirmar(
  Boolean(directivas['style-src-attr']),
  'la CSP no declara style-src-attr: Tauri inyecta un nonce en style-src y los atributos style="..." quedan bloqueados'
);
if (directivas['style-src-attr']) {
  afirmar(
    /'unsafe-inline'/.test(directivas['style-src-attr']),
    `style-src-attr no incluye 'unsafe-inline' (valor: ${directivas['style-src-attr']})`
  );
}

// 2. No puede reaparecer un handler inline: script-src usa nonce/hash, así que
//    los on*="..." del HTML nunca se ejecutan en la app empaquetada.
const handlers = [...html.matchAll(/\son(?:submit|click|change|input|load|error|keydown|keyup)\s*=\s*"/gi)];
afirmar(
  handlers.length === 0,
  `hay ${handlers.length} handler(s) inline on*= en index.html: la CSP con nonce los bloquea`
);

// 3. La CSP sigue cerrada: sin hosts remotos y con el IPC permitido.
const sinIpc = csp.replace(/http:\/\/ipc\.localhost/g, '');
afirmar(!/https?:\/\//i.test(sinIpc), 'la CSP autoriza un host remoto');
afirmar(/connect-src[^;]*ipc:/i.test(csp), 'la CSP no permite el canal IPC en connect-src');
afirmar(/script-src[^;]*'self'/i.test(csp), "la CSP no permite scripts propios con script-src 'self'");

// 4. 'unsafe-inline' en script-src o style-src es letra muerta y engañosa.
//
// Tauri no aplica la CSP tal cual: antes de servir la página le agrega un nonce
// a style-src y un hash SHA-256 por cada script en línea (tauri-codegen,
// inject_script_hashes) o un nonce por cada <style>. Por la especificación de
// CSP, en cuanto hay un nonce o un hash, 'unsafe-inline' se ignora. Dejarlo
// escrito hace creer que la página ejecuta código en línea sin restricción
// cuando no es así, y tienta a alguien a confiar en él.
//
// style-src-attr es la excepción: Tauri no lo toca, así que ahí 'unsafe-inline'
// es lo único que mantiene vivos los atributos style="...".
for (const directiva of ['script-src', 'style-src']) {
  if (directivas[directiva] && /'unsafe-inline'/.test(directivas[directiva])) {
    fallos.push(
      `${directiva} declara 'unsafe-inline': Tauri lo neutraliza con nonce/hash, así que no protege nada y sólo confunde`
    );
  }
}

if (fallos.length) {
  console.error('\nFALLA la CSP');
  for (const f of fallos) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`csp OK: sin handlers inline y sin 'unsafe-inline' donde Tauri lo neutraliza`);
