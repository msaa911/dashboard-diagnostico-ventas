# Instalador Tauri v2 para Diagnóstico de Ventas

Rama `main` · sin remoto al iniciar · runner `cargo test` + `node scripts/check-offline.mjs`
Entrega: instalador NSIS descargable desde GitHub Releases.

## Specs

- **S1** Todo el material previo (HTML original y zip de origen) vive en `docs/`. Nada de eso se pierde ni se modifica.
- **S2** El proyecto Tauri vive en la raíz del repo y compila desde ahí.
- **S3** SheetJS se sirve desde el repo, no desde una CDN. La app importa y exporta Excel sin conexión.
- **S4** La CSP del webview no permite ninguna salida a internet: sólo IPC. Todo tráfico a proveedores pasa por el lado nativo.
- **S5** «Descargar plantilla» y la exportación a Excel guardan el archivo con el diálogo nativo de Windows, no con descargas del navegador embebido.
- **S6** `permitirDestino` acepta `localhost`, `127.0.0.1` y `::1` sin devolver error.
- **S7** La respuesta de un proveedor tiene un tope de tamaño; una URL base equivocada no puede colgar la app.
- **S8** Un push a `main` o a un tag `v*` produce el instalador; el tag además lo publica como release descargable.
- **S9** El README explica cómo compilar, cómo probar el puente y qué límites quedan.
- **S10** Las claves de API no quedan en texto plano en el perfil del webview: van al Administrador de credenciales de Windows.
- **S11** Ningún texto de la app promete cifrado o seguridad que no exista.
- **S12** «Ver ejemplo» no borra el dataset guardado: es una vista previa en memoria, y el tablero ofrece «Volver a mis datos» para retomarlo.
- **S13** El panel de inicio (guía, plantilla, aviso de privacidad) se puede reabrir desde el tablero, y tiene salida.

- **S14** Las fechas de un archivo importado no se corren por zona horaria: un CSV con `2026-11-01` se muestra como 1 de noviembre, no como 31 de octubre.
- **S15** Un importe con formato local (`1.234,56`) se lee como 1234,56 y no como 1,23456.
- **S16** Los atributos `style="..."` del HTML se aplican dentro de la app empaquetada: la CSP autoriza `style-src-attr`, que Tauri no reescribe con nonce. El gráfico de Evolución queda contenido en su tarjeta, con el panel de chat abierto y cerrado.
- **S17** No hay handlers inline `on*="..."` en el HTML: la CSP con nonce/hash los bloquea.

## Tasks

| ID | Specs | Ruta | Estado | Evidencia |
| --- | --- | --- | --- | --- |
| T1 | S1, S2 | inline | hecho | `docs/` con HTML y zip; proyecto en raíz |
| T2 | S3, S4 | inline | hecho | `check-offline` RED (5 fallos) → GREEN; SheetJS 0.18.5 con SRI verificado; round-trip Excel probado en Node |
| T3 | S5, S6, S7 | inline | hecho | `cargo test` 6/6; `npm run build` |
| T4 | S10, S11 | — | **pendiente de decisión** | no implementado, ver L3 |
| T5 | S8, S9 | inline | hecho | workflow con release por tag; README reescrito |
| T6 | S12, S13 | inline | hecho | `check-html` 2/2 y `check-offline` en verde; instalador regenerado |
| T7 | S14-S17 | inline | hecho | `check-import` RED (4 fallos) → GREEN; `check-csp` RED → GREEN; verificado en la app instalada |

## Log

**L1** — «Todo lo que esta ahora en el repo, lo guardes en una carpeta que vas a tener que crear llamada docs, y luego en el raiz trabajes con el proyecto y hagas todos los arreglos que sugieres, para subirlo al repo. Como vas a crear la apps, para que los usurios la usen y se las descarguen en su ordenador»

**L2** — «El repo de github se llama: dashboard-diagnostico-ventas». Verificado: `msaa911/dashboard-diagnostico-ventas`, privado, vacío. El remoto es privado, así que un release **no es descargable sin credenciales**. Queda anotado en el README: para que cualquiera baje el `.exe` hay que abrir el repo o entregar el archivo por otro canal.

**L3 — decisión sobre las claves.** No se implementó el Administrador de credenciales en este cambio. Motivo: mueve el flujo de configuración completo (cambio de proveedor, borrador, migración desde `localStorage`) y no se puede verificar sin abrir la ventana. Arreglar cinco cosas verificables y romper el panel de configuración sería peor que dejarlo como estaba. Las claves ya estaban en texto plano en la versión de navegador: no hay regresión, y el texto de la app no promete cifrado. Queda como el siguiente trabajo, con el diseño claro: `keyring` sobre Windows Credential Manager, una entrada por proveedor, migración al abrir.

**L4** — «Si, implemnta tu recomendacion»

### El arreglo del demo, y por qué cambió de forma

La primera versión que propuse era sólo un enlace «Volver al inicio». Al investigar en serio aparecieron dos cosas que no había visto:

- `downloadTemplate` tenía un único punto de entrada, `#wsTemplate`, dentro de `#welcome`. Después de importar, la plantilla quedaba inalcanzable. Eso convirtió el panel de inicio en una necesidad funcional, no en una cortesía de bienvenida.
- `IDB` guarda un único registro bajo la clave `"current"`, y `Ver ejemplo` llamaba a `IDB.del()`. No había copia: se destruía el único dataset.

También verifiqué que el panel es `position:fixed; inset:0; z-index:50` (línea 268), o sea que reabrirlo tapa todo. Sin una salida explícita, «Volver al inicio» habría sido un callejón: por eso se agregó `#wsBack`.

Estado resultante: `hayGuardado` (una sola variable) distingue «no hay datos del usuario» de «hay datos y estoy mirando el ejemplo». No hizo falta más. El ejemplo no se persiste, así que al reabrir gana el dataset guardado, que es el comportamiento seguro.

Descartado antes de escribir: `window.confirm` (no es confiable en el webview de Tauri), un botón aparte de «Descargar plantilla» (arregla la plantilla pero deja la guía inalcanzable y el borrado intacto), y documentar el borrado sin tocarlo.

### Análisis previo que originó los arreglos

1. `src/index.html:541` cargaba SheetJS desde `cdnjs.cloudflare.com`. No era sólo exportación: `XLSX.read` (línea 1052) es el lector de los Excel que carga el usuario. Sin CDN no hay importación, y sin internet la app queda inservible.
2. `a.download` y `XLSX.writeFile` dependen del gestor de descargas del webview, que en Tauri v2 no guarda por defecto.
3. Compilar no prueba que el puente funcione: hay que ejecutar el `.exe` y tocar «Probar conexión».
4. `host_valido` exigía un punto, así que `permitirDestino('localhost')` devolvía error aunque la conexión funcionara.
5. `respuesta.text()` sin tope.
6. El repo es privado: un release no es descargable sin credenciales. Se documenta.

### Decisiones

- Se usa `tauri-plugin-dialog` para el guardado nativo y `keyring` (Windows Credential Manager) para las claves. Ambas son las vías soportadas, sin FFI propio.
- Los datasets siguen en IndexedDB: moverlos a almacenamiento nativo cifrado es un cambio de producto, no un arreglo. Queda declarado como límite en el README.
- Se quitan las tipografías remotas de Google Fonts; la familia cae a Segoe UI. Se prioriza que la app funcione sin red sobre la fidelidad tipográfica.

**L5** - «Que le pasa el frontend se rompe, los graficos tienen un comportamiento feo mira esta imagen Captura de pantalla 2026-12-10 200733.png» — Reporte del usuario sobre el grafico de Evolucion desbordandose sobre «Hallazgos» con el chat abierto.

### Bug 1: la CSP anulaba todos los estilos inline

Sintoma medido en la app instalada: `#cardEvo` media 110px en vez de 360, `#evoChart` quedaba en 0px, y el SVG caia a su alto de respaldo (260) derramandose 150px sobre la tarjeta de abajo. Todas las tarjetas `.fit` perdian su altura.

Evidencia que descarto las hipotesis faciles:

- `!important` desde una hoja nueva NO cambiaba el alto; desde `style` inline si. Diferencia reveladora.
- `getComputedStyle(el).getPropertyValue("--h")` devolvia vacio aunque el atributo `style="--h:440px"` estuviera en el DOM.
- `el.style.length` era 0 con el atributo lleno, y crear `<div style="--x:77px">` daba `--x` vacio.

Causa raiz: Tauri inyecta un `nonce` en `style-src` al servir la pagina. Por especificacion CSP, cuando hay un `nonce` (o un hash) en la directiva, `'unsafe-inline'` se ignora por completo. El WebView bloqueaba entonces los 22 atributos `style="..."` del HTML. En un navegador se veia bien; empaquetado, no.

Verificado en el codigo fuente de Tauri 2.13 (`tauri-utils-2.11.0/src/html.rs`): `inject_nonce` solo toca `script[src^='http']` y elementos `<style>`, y el nonce se agrega unicamente a `style-src`. `style-src-attr` queda intacto — por eso la solucion es declararlo.

Arreglo: agregar `style-src-attr 'unsafe-inline'` a la CSP. Es la directiva especifica para atributos `style` (MDN), y al no ser reescrita por Tauri conserva el efecto. Se quito tambien el unico handler inline (`onsubmit="return false"` en `#cfgForm`), reemplazado por un listener real: `script-src` con nonce/hash tambien bloquea los `on*`.

Confirmado en vivo tras reinstalar: `--x` de prueba se aplica (77px), `cardEvo` mide 440px cerrado y 360px con el chat abierto, el SVG queda 18px dentro de su tarjeta y no hay ningun desborde en el arbol.

### Bug 2: las fechas del CSV se corrian un dia

El asistente respondio «31/10 al 19/11» para datos que iban del 1 al 20 de noviembre. No era problema del modelo: las fechas ya estaban mal en memoria.

`XLSX.read(..., { raw: false })` convierte un CSV con `2026-11-01` a serial `46326.874444` — con fraccion horaria por la conversion UTC->local. `parse_date_code` devuelve ese serial como **31 de octubre, 20:59**. Todo el tablero quedaba corrido un dia hacia atras.

El mismo `raw: false` tenia un segundo efecto, mas silencioso: reinterpretaba los importes con formato local. `"1.234,56"` se leia como `1.23456`, y los totales salian mal.

Arreglo: `raw: true`. Verificado en matriz completa (CSV, XLSX, XLS, ODS, y celdas de fecha nativas de Excel): las fechas quedan correctas y los tipos numericos nativos de XLSX no cambian. `toNum` ya sabia parsear ambos formatos; el problema era que nunca le llegaba el texto crudo.

Confirmado en vivo con un CSV de prueba: `1 nov 2026 a 20 nov 2026`, y total `3534.56` con un importe `"1.234,56"` incluido.

### Tests de regresion

- `scripts/check-import.mjs`: extrae `toISO`, `toNum` y las opciones reales de `XLSX.read` del propio `index.html`, asi que falla si alguien vuelve a `raw:false`. RED con 4 fallos (incluido `01/11/2026` leido como 10 de enero), GREEN tras el arreglo.
- `scripts/check-csp.mjs`: exige `style-src-attr 'unsafe-inline'` y cero handlers inline. RED con la CSP vieja, GREEN con la nueva.
- Ambos integrados en `npm run check` y `npm test`.
