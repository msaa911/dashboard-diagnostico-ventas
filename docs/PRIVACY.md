# Política de privacidad — Diagnóstico de Ventas

**Última actualización:** 11 de diciembre de 2026
**Versión de la aplicación:** 0.1.3
**Desarrollador:** Miguel Saa (desarrollador individual)

Esta política describe qué hace la aplicación de escritorio **Diagnóstico de Ventas** con la información del usuario. Se aplica a la versión distribuida por Microsoft Store y por GitHub Releases.

## Resumen

- Los archivos de ventas se procesan en la computadora del usuario. El desarrollador no los recibe ni los almacena.
- La aplicación no tiene cuentas, telemetría, analíticas, publicidad ni reportes de fallos.
- La única conexión a internet es la función de chat con IA, que es opcional: el usuario elige el proveedor y pone su propia clave. Solo en ese caso la pregunta y el contexto necesario se envían a ese proveedor.

## 1. Responsable

Miguel Saa, desarrollador individual.

Contacto: [linkedin.com/in/miguelsaa](https://www.linkedin.com/in/miguelsaa/) o un issue en [github.com/msaa911/dashboard-diagnostico-ventas/issues](https://github.com/msaa911/dashboard-diagnostico-ventas/issues).

El desarrollador no opera servidores que reciban los datos de la aplicación. Los datos que el usuario carga quedan en su equipo; respecto de ellos, quien decide qué cargar y con qué finalidad es el propio usuario.

## 2. Qué información trata la aplicación

### 2.1 Archivos de ventas

El usuario elige uno o más archivos CSV o XLSX para cargar en el tablero. Esos archivos pueden contener fechas, importes, costos, cantidades, nombres de clientes y nombres de productos, entre otros datos. Pueden incluir datos personales de terceros.

La aplicación lee esos archivos localmente para calcular los indicadores, aplicar filtros y responder las consultas del tablero. No los sube a ningún servidor del desarrollador.

### 2.2 Configuración

La aplicación guarda localmente el proveedor de IA elegido, el modelo, la URL base, los destinos propios habilitados y el mapeo de columnas del archivo.

### 2.3 Clave de API

Solo si el usuario configura el chat con IA. La clave se guarda en el Administrador de credenciales de Windows, cifrada por el sistema con la cuenta del usuario. No se guarda en el archivo de configuración ni en texto plano.

### 2.4 Lo que la aplicación no solicita ni accede

No pide nombre, correo electrónico, teléfono ni registro. No accede a ubicación, contactos, cámara, micrófono, calendario, portapapeles ni a archivos distintos de los que el usuario elige de forma explícita.

## 3. Dónde se guarda la información

Todo queda en el equipo del usuario, dentro de su perfil de Windows:

| Información | Ubicación | Protección |
| --- | --- | --- |
| Ventas cargadas y mapeo de columnas | Perfil web de la aplicación, en `%LOCALAPPDATA%\com.miguelsaa.diagnostico\EBWebView` (IndexedDB y almacenamiento local) | Protegida por la cuenta de Windows del usuario; sin cifrado adicional de la aplicación |
| Configuración del proveedor de IA | Almacenamiento local del perfil web, en la misma carpeta | No incluye la clave de API |
| Destinos propios habilitados | `%APPDATA%\com.miguelsaa.diagnostico\destinos-extra.json` | Protegida por la cuenta de Windows del usuario |
| Clave de API | Administrador de credenciales de Windows, entrada `api-key.com.miguelsaa.diagnostico` | Cifrada por Windows con la cuenta del usuario (DPAPI) |
| Guía de uso | PDF dentro de la carpeta de instalación | Solo lectura |

`%LOCALAPPDATA%` y `%APPDATA%` corresponden al perfil del usuario de Windows que ejecuta la aplicación.

La aplicación se distribuye empaquetada como MSIX, pero se ejecuta con confianza total (full trust). Por eso Windows no virtualiza estas carpetas por paquete: son las mismas rutas que usa la versión instalada con el instalador clásico.

## 4. Cuándo sale información del equipo

### 4.1 Comportamiento por defecto

La aplicación no envía telemetría, analíticas, reportes de fallos, identificadores de publicidad ni consultas de actualización. Tampoco vende, alquila ni comparte datos con terceros por su cuenta.

### 4.2 Chat con IA (opcional)

Si el usuario configura un proveedor de IA y usa el chat, la aplicación envía al proveedor elegido:

- la pregunta del usuario y el historial de la conversación;
- el contexto que la aplicación prepara para responder: rango de fechas con datos, período que se está mirando y comparación activa, métricas disponibles, filtros activos y listas de valores de las columnas usadas como dimensiones (hasta 40 nombres de clientes, 40 nombres de productos y 30 valores de otras columnas);
- los resultados agregados de las consultas que el modelo solicita sobre la tabla de ventas (por ejemplo, ventas, costo, utilidad, margen, cantidades o compras agrupadas por período, cliente o producto), que pueden incluir nombres;
- la clave de API, como autenticación de la solicitud;
- al abrir la configuración de IA o cambiar la clave, una solicitud de lista de modelos al proveedor configurado.

La finalidad es únicamente responder la pregunta del usuario. El proveedor es un tercero que el usuario elige: OpenAI, Anthropic, Google Gemini, OpenRouter, DeepSeek, NVIDIA, Ollama, LM Studio u otro servicio compatible con la API de OpenAI. Se aplican los términos y la política de privacidad de ese proveedor.

El desarrollador no recibe, almacena ni revende esa información. No hay un servidor del desarrollador en el medio: la conexión sale del equipo del usuario directamente al proveedor elegido.

**Advertencia:** si el archivo contiene nombres de clientes, esos nombres pueden formar parte del contexto que se envía al proveedor en la nube. Si el usuario no quiere que salgan del equipo, debe evitar el chat con ese archivo o usar un proveedor local (Ollama o LM Studio), que recibe la información dentro de la misma computadora.

### 4.3 Enlaces externos

Los enlaces a sitios de proveedores se abren en el navegador del sistema, no dentro de la aplicación. A partir de ahí se aplica la política del sitio de destino.

### 4.4 Microsoft

La instalación y las actualizaciones desde Microsoft Store las gestiona Microsoft según su propia declaración de privacidad. El motor web WebView2 también es un componente de Microsoft.

## 5. Lo que la aplicación no hace

- No crea cuentas ni pide registro.
- No envía telemetría, analíticas ni reportes de fallos.
- No busca actualizaciones por su cuenta; no tiene actualización automática.
- No muestra publicidad ni usa rastreadores de terceros.
- No vende, alquila ni comparte datos con terceros por iniciativa propia.
- No accede a archivos, ubicación, contactos, cámara, micrófono ni portapapeles.
- No modifica la configuración de Windows ni instala software adicional.

## 6. Seguridad

- Las conexiones a proveedores usan HTTPS. La única excepción es HTTP contra `localhost`, `127.0.0.1` o `::1`, para servidores locales de modelos como Ollama y LM Studio.
- La aplicación solo se conecta a proveedores conocidos o a destinos que el usuario habilita con una confirmación nativa. Puede haber hasta ocho destinos propios.
- El contenido web de la aplicación no puede hacer solicitudes de red arbitrarias: la política de seguridad de contenido (CSP) lo restringe y las llamadas salen por el filtro de la aplicación.
- La clave de API se guarda cifrada por Windows y se envía únicamente al proveedor elegido.
- La aplicación no escribe la clave en registros ni en mensajes de error; los errores se muestran con la clave redactada.
- La aplicación se ejecuta con los permisos del usuario, sin privilegios de administrador.

## 7. Controles y conservación

### 7.1 Ver o eliminar la clave de API

La clave está en el Administrador de credenciales de Windows. Para verla o eliminarla: Panel de control → Administrador de credenciales → Credenciales de Windows → `api-key.com.miguelsaa.diagnostico`.

### 7.2 Eliminar los datos cargados y la configuración

Cerrar la aplicación y borrar estas carpetas:

- `%LOCALAPPDATA%\com.miguelsaa.diagnostico` (perfil web: ventas cargadas, mapeo de columnas y configuración)
- `%APPDATA%\com.miguelsaa.diagnostico` (destinos propios)

Al volver a abrir la aplicación, arranca como la primera vez. Los archivos originales que el usuario cargó no se modifican ni se borran: siguen donde el usuario los tenía.

### 7.3 Desinstalar

Windows quita la aplicación y sus archivos de instalación. Las carpetas de datos del punto 7.2 no se borran automáticamente en una aplicación de confianza total; hay que eliminarlas a mano si se quiere borrar todo rastro.

### 7.4 Acceso y portabilidad

No hay datos en poder del desarrollador que requieran un pedido de acceso. Todo está en el equipo del usuario, a la vista en las rutas indicadas, y la aplicación muestra los datos cargados en el tablero.

### 7.5 Conservación

Los datos se conservan en el equipo hasta que el usuario los borra según el punto 7.2. No hay copias del lado del desarrollador ni retención en servidores propios.

## 8. Datos de terceros

Si el archivo incluye datos personales de clientes, proveedores o empleados, quien los carga es responsable de tener derecho a tratarlos. El desarrollador no recibe esos datos. Si el usuario decide usar un proveedor de IA en la nube, la transmisión la hace el propio usuario directamente a ese proveedor, bajo los términos de ese proveedor.

## 9. Menores

La aplicación no está dirigida a menores de edad y no recopila datos de menores de forma consciente.

## 10. Cambios en esta política

Esta política puede actualizarse si cambian las funciones de la aplicación o sus prácticas de datos. La versión vigente estará siempre en esta misma dirección, con la fecha de última actualización. Un cambio que afecte qué información se envía se reflejará antes de publicar la versión que lo introduzca.

## 11. Contacto

Para consultas sobre esta política: [linkedin.com/in/miguelsaa](https://www.linkedin.com/in/miguelsaa/) o un issue en [github.com/msaa911/dashboard-diagnostico-ventas/issues](https://github.com/msaa911/dashboard-diagnostico-ventas/issues).

## 12. Alcance

Esta política cubre la aplicación de escritorio para Windows y no cubre los sitios web ni los servicios de los proveedores de IA que el usuario decida configurar.

## 13. Legislación aplicable

Esta política se rige por las leyes de la República Argentina, incluida la Ley 25.326 de Protección de los Datos Personales. Nada de lo dispuesto en esta política limita los derechos que te correspondan como titular de datos personales o como consumidor según la legislación de tu lugar de residencia.
