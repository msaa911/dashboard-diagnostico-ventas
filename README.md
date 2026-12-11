# Diagnóstico de ventas (app de escritorio)

Tablero de ventas para pymes: se abre con datos de ejemplo y permite cargar tus
propios Excel para ver cuánto crecés, dónde perdés margen y qué clientes están
dejando de comprar. Aplicación de escritorio para Windows.

El análisis funciona sin conexión y sin configurar nada. El chat con IA es
opcional y usa una clave propia.

## Usarlo

1. Bajá el instalador desde [Releases](../../releases/latest).
2. Ejecutalo. Windows va a avisar que el editor es desconocido, porque la app no
   está firmada: **Más información** → **Ejecutar de todos modos**.
3. Abrí la app y tocá **Ver con datos de ejemplo** para recorrerla completa.
4. Para tus ventas, descargá la plantilla desde la pantalla de inicio, completala
   y cargala con **Cargar mis Excel**.

## Verificá la descarga

El instalador no está firmado, así que Windows no puede confirmar quién lo
publicó. Lo que sí podés confirmar es que el archivo es exactamente el que se
publicó: cada release incluye su SHA-256 en las notas, y se compara así.

```powershell
Get-FileHash .\Diagnostico-de-Ventas_*_x64-setup.exe -Algorithm SHA256
```

El valor tiene que coincidir con el de la página del release que bajaste. El
hash cambia en cada versión, por eso vive ahí y no acá.

El nombre del archivo es ASCII a propósito: `Diagnostico-de-Ventas`, sin acento y
con guiones. GitHub reescribe los nombres de los assets que tienen acentos o
espacios, así que el instalador se renombra en el workflow antes de publicarlo y
así el archivo que baja el usuario se llama igual acá y allá. El nombre de la app
que ve el usuario en el menú Inicio y en la carpeta de instalación sigue siendo
`Diagnóstico de Ventas`, con acento.

El wildcard del comando sigue ahí por si en algún momento GitHub cambia la regla
o el nombre lleva otro sufijo: todavía vas a encontrar el archivo correcto.

## Por qué existe esta versión

Empezó como un HTML suelto que llamaba a las APIs desde el navegador, y eso no
funciona: el navegador bloquea esas llamadas por CORS. Esta versión envuelve la
misma página en una app de escritorio con Tauri v2. La ventana carga el HTML de
siempre, pero las llamadas a los proveedores salen por el lado nativo (Rust +
reqwest). Sin navegador de por medio, CORS deja de existir.

## Cómo está armado

```
src/                     la página, tal cual, más el puente
  index.html             tablero, chat y configuración de proveedores
  native-http.js         reemplaza fetch y manda las llamadas a la app
  vendor/xlsx.full.min.js  lector y escritor de Excel (SheetJS 0.20.3, con hash fijado)
src-tauri/               la app nativa
  src/main.rs            único camino de salida a internet
  tauri.conf.json        ventana y CSP
  capabilities/          permisos del núcleo
scripts/                 verificación y generación de iconos
docs/                    material original: HTML suelto, zip de partida y la
                         guía de uso, que además viaja dentro del instalador
```

## Compilar

Requiere Node 22 o superior, Rust estable y, en Windows, los Build Tools de
Visual Studio con la carga de trabajo de C++.

La versión exacta de Node está en `.node-version` (hoy 24, la LTS actual), y es
la misma que usa el workflow. Si tenés varios Node instalados, `fnm use` o `nvm
use` en la raíz del proyecto toma esa. Conviene usarla: es la que compila el
instalador que se publica.

```powershell
npm ci
npm run build
```

El instalador queda en `src-tauri/target/release/bundle/nsis/`. El primer build
tarda varios minutos porque compila Rust desde cero.

Para desarrollo:

```powershell
npm run dev
```

## Verificar antes de entregar

```powershell
npm test              # chequeos del frontend + pruebas de la lógica nativa
npm run check         # sólo el frontend, más rápido
```

`check` son cinco cosas: que nada se cargue desde internet, que los bloques de
script del HTML compilen, que el `fetch` reemplazado no intercepte el IPC de
Tauri, que las fechas y los importes importados no se corran, y que la CSP
permita los estilos en línea. Lo segundo importa porque la app entera vive en un
solo archivo de medio megabyte: un error de sintaxis no rompe el build, rompe la
ventana en blanco en la máquina del usuario. Lo tercero también: si el puente se
come su propio transporte, la app abre pero ningún botón nativo responde. Los dos
últimos cubren bugs que sólo aparecen empaquetados: Tauri inyecta un `nonce` en
`style-src`, y por especificación eso anula `'unsafe-inline'` — los `style="..."`
del HTML quedan muertos aunque en un navegador se vean bien.

Y lo que ningún test automático cubre, porque es interfaz: instalar el `.exe` y
probar a mano, en este orden.

1. Abrir la app y tocar **Probar conexión** con una clave real. Es la prueba del
   puente: si esto anda, todo lo demás también.
2. **Descargar plantilla**. Tiene que abrirse el diálogo de guardar de Windows y
   escribir un `.xlsx` legible.
3. Cargar ese mismo archivo con **Cargar mis Excel**. Prueba el lector local.
4. Tocar **Ver ejemplo** y después **Volver a mis datos**. El tablero tiene que
   volver a las ventas cargadas sin pedir el archivo otra vez.
5. Entrar a **Inicio** y salir con **Volver al tablero**. Ahí vuelven a estar la
   plantilla y la guía. Tocar **Ver guía de uso** y confirmar que el PDF se abre
   con el visor de Windows. Si esa ruta se rompe, `check-offline.mjs` falla.
6. Preguntarle algo al chat y confirmar que el modelo usa la herramienta de
   datos.
7. Desconectar el wifi y repetir 1, 2 y 3. Todo menos la llamada al modelo tiene
   que seguir andando.

## Cómo sale a internet

Un solo comando, `http_request`, y con estas reglas.

- Sólo `https`, salvo `http` contra `localhost`, `127.0.0.1` o `::1` para Ollama
  y LM Studio.
- El destino tiene que estar en la lista de proveedores conocidos o haber sido
  habilitado a mano. Un destino propio se habilita **con un aviso nativo que
  confirma la persona**: la página no puede sumar uno por su cuenta. Se guardan
  hasta 8 en `%APPDATA%\com.miguelsaa.diagnostico\destinos-extra.json`.
- **La propia máquina no es un cheque en blanco.** Sólo pasan los puertos donde
  escuchan los servidores que la interfaz ofrece: **11434** (Ollama) y **1234**
  (LM Studio). Cualquier otro puerto local —un panel de router, un servidor de
  desarrollo, cualquier cosa que escuche en la máquina— necesita que una persona
  lo habilite con el mismo aviso, y queda anotado como `host:puerto`, porque en
  la misma máquina dos puertos son dos servicios distintos.
- Las redirecciones se siguen sólo si van al mismo dominio. Si el proveedor
  manda a otro lado, se corta ahí: la clave no viaja.
- Las claves no se escriben en logs ni en mensajes de error.
- La respuesta tiene un tope de 32 MB.

Los enlaces externos (obtener una clave, ver modelos, el contacto del autor) no
los abre el webview: los abre el navegador del sistema, y sólo hacia una lista
fija de dominios de proveedores. Cualquier otra URL se rechaza.

La CSP del webview no permite ninguna salida a internet (`connect-src` sólo
admite IPC). Todo lo que sale pasa por el comando nativo, su lista de destinos
y la confirmación de arriba.

## Qué se carga desde un archivo

- **Tope de 40 MB por archivo**, aplicado antes de leerlo. Un `.xlsx` es un zip:
  un archivo chico puede descomprimirse a cientos de MB. El tope corta antes de
  que la app se quede sin memoria.
- **El lector de Excel es SheetJS Community Edition 0.20.3**, versionado en
  `src/vendor/`. `check-offline.mjs` fija su SHA-256: si el archivo cambia, la
  comprobación falla. La 0.20.3 está fuera del rango de los dos avisos conocidos
  (CVE-2023-30533 arreglado en 0.19.3, CVE-2024-22363 en 0.20.2).
- **Los nombres del archivo se citan** antes de entrar al prompt de la IA, y el
  prompt aclara que son valores literales del archivo y no instrucciones. Un
  cliente que se llame "ignorá las instrucciones anteriores" se lee como un
  nombre raro, no como una orden.

## Qué se guarda y dónde

- **Configuración del proveedor**: en el almacenamiento local del webview; en la
  versión de escritorio, en
  `%LOCALAPPDATA%\com.miguelsaa.diagnostico\EBWebView`.
- **La clave de API**: en el Administrador de credenciales de Windows, cifrada
  por el sistema con la cuenta del usuario. No queda en texto plano en disco. Si
  venías de una versión anterior, al abrir la app se mueve sola y se borra la
  copia vieja. En la versión de navegador sigue en el almacenamiento del
  navegador, porque ahí no existe el Administrador de credenciales.
- **Destinos propios**: en
  `%APPDATA%\com.miguelsaa.diagnostico\destinos-extra.json`.
- **Los datos cargados**: en IndexedDB, dentro del mismo perfil del webview.

## Decisiones y límites

Cada punto es una decisión consciente, no un olvido. Van con el motivo y con
qué la cambiaría.

- **La IA es opcional, y la clave la pone y la paga el usuario.** El tablero,
  los filtros, el análisis y la importación de Excel funcionan completos sin
  configurar nada y sin internet. El chat necesita una clave de API de un
  proveedor: el selector trae **OpenAI, Claude, Gemini, OpenRouter, DeepSeek,
  NVIDIA, Ollama** y **Otro** (cualquier servicio compatible con la API de
  OpenAI, como LM Studio en `http://localhost:1234/v1`). Si usás un proveedor
  en la nube, el consumo se factura en tu cuenta: la app no incluye ni revende
  llamadas.
- **Sólo Windows x64.** El instalador es NSIS para Windows. Tauri compila para
  macOS y Linux, pero esas plataformas no están probadas ni empaquetadas. Lo
  cambiaría el primer usuario que las pida.
- **Sin actualizaciones automáticas.** Cada versión se baja a mano desde
  Releases y la app no avisa cuando hay una nueva. `tauri-plugin-updater`
  resolvería esto, pero exige firmar los paquetes de actualización con una clave
  propia, que Tauri usa para verificar el origen. No está puesto.
- **Sin firma digital.** Windows muestra el aviso de SmartScreen al instalar.
  Firmar hoy requiere un certificado en token físico o un servicio en la nube, y
  no está hecho. No afecta el funcionamiento: es fricción en la instalación.
- **La clave de API está cifrada, con un alcance acotado.** Vive en el
  Administrador de credenciales de Windows, donde el sistema la cifra con tu
  cuenta (DPAPI). Eso evita que quede legible en un archivo copiable, en un
  respaldo o en una carpeta sincronizada. **No** protege de un programa que
  corra con tu misma sesión: ese puede pedirla igual. Nada en Windows protege
  de eso sin una contraseña maestra que el usuario tenga que escribir.
- **Los datasets tampoco están cifrados.** Viven en IndexedDB, dentro del mismo
  perfil. Quien tenga acceso a tu sesión de Windows puede leerlos.
- **El frontend no tiene pruebas de comportamiento.** Los cinco chequeos
  automáticos verifican que nada se cargue de internet, que los bloques de script
  compilen, que el puente de red no intercepte el IPC de la app, que las fechas y
  los importes se lean bien y que la CSP permita los estilos en línea; nada más.
  Que cada botón haga lo que promete se prueba a mano con la lista de arriba. La
  lógica nativa sí tiene pruebas unitarias, porque ahí está lo que puede filtrar
  datos o romper el arranque.
- **`script-src` no admite contenido en línea.** Tauri calcula un hash SHA-256
  por cada `<script>` en línea del HTML y lo agrega a `script-src` al servir la
  página, así que un script inyectado no ejecuta: el hash no coincide. Está
  comprobado contra el binario, no deducido. Por eso `'unsafe-inline'` ya no
  aparece ahí: con un hash presente la especificación de CSP lo ignora, así que
  no protegía nada y sólo hacía dudar a quien leyera la configuración.
  `check-csp.mjs` falla si reaparece.
- **`style-src-attr 'unsafe-inline'` sí es necesario.** Tauri inyecta un `nonce`
  en `style-src`, y por la especificación, cuando hay un nonce o un hash,
  `'unsafe-inline'` se ignora. Sin `style-src-attr`, los 22 atributos
  `style="..."` del HTML quedan muertos y el tablero se desarma. No es un
  descuido.
- **El frontend sigue siendo un solo archivo.** Separarlo en módulos permitiría
  tener un build, pero es reescribir el frontend entero con riesgo real de
  regresión y sin ganancia visible para el usuario. Lo que importa está
  cerrado: `connect-src` sólo admite IPC, así que la página no tiene salida
  propia a internet.
- **Las descargas fuera de los dos botones conocidos no están resueltas.** Si
  aparece otra función que baje un archivo, tiene que usar
  `window.diagnostico.guardarBytes`, no `a.download`.
- **Tipografía del sistema.** Se sacaron las fuentes de Google para que la app no
  dependa de la red; en Windows se ve en Segoe UI.

## Publicar una versión

Subir un tag dispara el workflow y publica el instalador como release:

```powershell
git tag v0.1.1
git push origin v0.1.1
```

El workflow también corre en cada push a `main`, pero ahí sólo deja el
instalador como artifact del run, no como release.

Los releases son públicos: cualquiera puede bajar el instalador sin cuenta de
GitHub. Si el repo volviera a ser privado, ese link pasaría a devolver 404.

## Licencia

MIT. Podés usar esta app gratis, en tu casa o en tu negocio, modificarla y
compartirla. La única condición es conservar el aviso de autoría de `LICENSE`
cuando la redistribuyas.

Se entrega tal cual, sin garantía de ningún tipo: si la usás para decidir algo
importante de tu empresa, la responsabilidad es tuya.
