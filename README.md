# Diagnóstico de ventas (app de escritorio)

El Diagnóstico es un tablero que se abre con datos de ejemplo y permite cargar
ventas desde Excel para analizarlas con un modelo de IA. Empezó como un HTML
que llamaba a las APIs desde el navegador, y eso no funciona: el navegador
bloquea esas llamadas por CORS.

Esta versión envuelve la misma página en una app de escritorio con Tauri v2. La
ventana carga el HTML de siempre, pero las llamadas a los proveedores salen por
el lado nativo (Rust + reqwest). Sin navegador de por medio, CORS deja de
existir.

## Cómo está armado

```
src/                     la página, tal cual, más el puente
  index.html             tablero, chat y configuración de proveedores
  native-http.js         reemplaza fetch y manda las llamadas a la app
  vendor/xlsx.full.min.js  lector y escritor de Excel (local, sin CDN)
src-tauri/               la app nativa
  src/main.rs            único camino de salida a internet
  tauri.conf.json        ventana y CSP
  capabilities/          permisos del núcleo
scripts/                 verificación y generación de iconos
docs/                    material original: HTML suelto y zip de partida
```

## Compilar

Requiere Node 20 o superior, Rust estable y, en Windows, los Build Tools de
Visual Studio con la carga de trabajo de C++.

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

`check` son dos cosas: que nada se cargue desde internet, y que los bloques de
script del HTML compilen. Lo segundo importa porque la app entera vive en un
solo archivo de medio megabyte: un error de sintaxis no rompe el build, rompe la
ventana en blanco en la máquina del usuario.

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
   plantilla y la guía.
6. Preguntarle algo al chat y confirmar que el modelo usa la herramienta de
   datos.
7. Desconectar el wifi y repetir 1, 2 y 3. Todo menos la llamada al modelo tiene
   que seguir andando.

## Cómo sale a internet

Un solo comando, `http_request`, y con estas reglas.

- Sólo `https`, salvo `http` contra `localhost`, `127.0.0.1` o `::1` para Ollama
  y LM Studio.
- El destino tiene que estar en la lista de proveedores conocidos o haber sido
  habilitado a mano. Se guardan hasta 8 destinos propios en
  `%APPDATA%\com.miguelsaa.diagnostico\destinos-extra.json`.
- Las redirecciones se siguen sólo si van al mismo dominio. Si el proveedor
  manda a otro lado, se corta ahí: la clave no viaja.
- Las claves no se escriben en logs ni en mensajes de error.
- La respuesta tiene un tope de 32 MB.

La CSP del webview no permite ninguna salida a internet (`connect-src` sólo
admite IPC). Aunque alguien inyecte código en la página, no tiene a dónde
mandar nada: todo pasa por el comando nativo y su lista de destinos.

## Qué se guarda y dónde

- **Configuración del proveedor y la clave de API**: en el almacenamiento del
  webview, en `%APPDATA%\com.miguelsaa.diagnostico`. La clave queda en texto
  plano, igual que en la versión de navegador. Ver "Límites".
- **Destinos propios**: en `destinos-extra.json`, en la misma carpeta.
- **Los datos cargados**: en IndexedDB, también dentro del perfil de la app.

## Límites conocidos

- **Sin firma digital.** Windows va a mostrar el aviso de SmartScreen al
  instalar. Firmar requiere un certificado y no está hecho.
- **La clave de API no está cifrada.** Pasarla al Administrador de credenciales
  de Windows es el siguiente paso natural, pero cambia el flujo de configuración
  y hay que probarlo a mano.
- **Los datasets tampoco están cifrados.** Están en IndexedDB, como la clave.
  Moverlos a almacenamiento nativo es un cambio de producto, no un ajuste.
- **`script-src` admite estilos y scripts en línea.** El HTML es un solo archivo
  con todo adentro. Separarlo permitiría sacar `'unsafe-inline'`, pero es un
  refactor grande y sin ganancia inmediata mientras no haya contenido remoto.
- **Las descargas fuera de los dos botones conocidos no están resueltas.** Si
  aparece otra función que baje un archivo, tiene que usar
  `window.diagnostico.guardarBytes`, no `a.download`.
- **Tipografía del sistema.** Se sacaron las fuentes de Google para que la app
  no dependa de la red; en Windows se ve en Segoe UI.

## Publicar una versión

Subir un tag dispara el workflow y publica el instalador como release:

```powershell
git tag v0.1.0
git push origin v0.1.0
```

El workflow también corre en cada push a `main`, pero ahí sólo deja el
instalador como artifact del run, no como release.

**Ojo con la visibilidad.** Un release de un repo privado no se puede descargar
sin credenciales de GitHub: al resto le devuelve un 404. Para que cualquiera
baje el `.exe`, el repo tiene que ser público.

## Licencia

MIT. Podés usar esta app gratis, en tu casa o en tu negocio, modificarla y
compartirla. La única condición es conservar el aviso de autoría de `LICENSE`
cuando la redistribuyas.

Se entrega tal cual, sin garantía de ningún tipo: si la usás para decidir algo
importante de tu empresa, la responsabilidad es tuya.
