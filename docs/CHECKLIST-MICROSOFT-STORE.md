# Checklist de envío a Microsoft Store

**Estado:** 11 de diciembre de 2026. MSIX de prueba validado; falta cuenta, identidad definitiva, ficha y envío.
**Costo objetivo:** USD 0.
**Regla:** la 0.1.3 publicada no se toca. Todo se prueba sobre copia.

## Quién hace qué

- **Vos:** crear la cuenta, verificar identidad, reservar el nombre, aceptar los términos y decidir disponibilidad.
- **Yo:** manifiesto definitivo, empaquetado, notas de certificación, verificación y ficha.
- **No necesito tu correo ni tu contraseña.** La cuenta se crea y se verifica con tu cuenta Microsoft personal, tu documento y tu selfie. Nada de eso se comparte acá.

## 0. Ya validado (no repetir)

- [x] MSIX generado con WinApp CLI 0.8.0: `Diagnostico-de-Ventas_0.1.3_x64.msix`, 5,01 MB, con el `diagnostico.exe` real de la 0.1.3.
- [x] Keyring: `CredReadW` bajo identidad de paquete leyó la credencial del usuario. El Administrador de credenciales no está aislado por paquete.
- [x] localStorage/AppData: el proceso empaquetado usó `%LOCALAPPDATA%\com.miguelsaa.diagnostico\EBWebView`, la misma ruta de la 0.1.3. Sin virtualización por ser full trust.
- [x] Guía PDF: byte-idéntica dentro del paquete y `ShellExecuteW` bajo identidad devolvió éxito.
- [x] Microsoft Store re-firma los MSIX sin costo; no hace falta certificado de CA para el envío.
- [x] Política de privacidad redactada en `docs/PRIVACY.md` (falta publicarla).

## 1. Cuenta de desarrollador (una vez, la hacés vos)

- [ ] Entrar a **https://storedeveloper.microsoft.com** y elegir **Get started for free**.
  - Es el **único** punto de entrada del flujo gratuito. Si empezás desde Partner Center, Xbox o Visual Studio, aparece el flujo viejo, que es el que históricamente cobra el registro.
- [ ] Elegir **Individual developer**.
- [ ] Iniciar sesión con una **cuenta Microsoft personal (MSA)**. Las cuentas de trabajo (Entra ID) solo sirven para Company.
- [ ] Verificar identidad con documento oficial y selfie, desde el teléfono y con buena luz.
- [ ] Completar el perfil y entrar a Partner Center → Apps & Games.
- [ ] Confirmar que el nombre de publisher sea **Miguel Saa** (coherente con una cuenta Individual).

Notas:
- La cuenta Individual **no se puede convertir** en Company después. Si algún día lo vendés como empresa, hay que crear otra cuenta.
- La política 10.14 reserva la cuenta Individual para desarrollo no comercial o personal. Este caso encaja: se regala, sin soporte.
- El flujo nuevo no cobra registro; la FAQ de Microsoft condiciona la gratuidad a entrar por la página de Store. Por eso importa el punto de entrada.

## 2. Nombre y ficha del producto

- [ ] Reservar el nombre **Diagnóstico de Ventas**. Tiene que ser único; si está tomado, elegir una variante sin agregar texto de marketing.
- [ ] Categoría: **Business** o **Productivity**, la que mejor describa el tablero.
- [ ] Descripción: qué hace, que funciona sin cuenta y sin internet, que el chat con IA es opcional y usa una clave propia, y los requisitos (Windows 10 1903 o posterior, x64).
- [ ] Capturas: al menos una, con los **datos de ejemplo**. Nunca usar datos reales de clientes.
- [ ] Términos de búsqueda: máximo 7, relevantes y sin precios (política 10.1.3).
- [ ] Clasificación de edad: completar el cuestionario IARC (política 11.11.1).
- [ ] Contacto de soporte: el repositorio o LinkedIn. Un correo público es opcional.
- [ ] Precio: **gratis**, sin compras dentro de la app.
- [ ] Requisitos del sistema: Windows 10 1903 o posterior, x64; internet solo para el chat opcional.

## 3. Identidad definitiva del paquete

- [ ] En Partner Center: **Product management → View app identity details**.
- [ ] Copiar **exacto** (sensible a mayúsculas, espacios y puntuación): `Identity Name`, `Publisher` (`CN=...`) y `Publisher display name`.
- [ ] Editar el `Package.appxmanifest` del layout final con esos valores. El manifiesto de prueba tiene `com.miguelsaa.diagnostico` y `CN=Miguel Saa`: son valores de desarrollo, no del Store.
- [ ] Mantener `Version` en `0.1.3.0` (la cuarta sección debe ser 0).
- [ ] Mantener `runFullTrust`: es una app Win32 de confianza total.
- [ ] Revisar íconos: `StoreLogo`, `Square150x150Logo`, `Square44x44Logo` y `Wide310x150Logo`.
- [ ] Reempaquetar **sin firma**:

  ```powershell
  winapp package .\app --output .\out\Diagnostico-de-Ventas_0.1.3_x64.msix --no-sign
  ```

  `--no-sign` no se combina con `--cert`. El Store firma después.
- [ ] Verificar el MSIX como ZIP: el `AppxManifest.xml` de adentro tiene que mostrar los valores de Partner Center.
- [ ] Opcional: pasar el **Windows App Certification Kit (WACK)** antes de subir.
- [ ] No subir el MSIX firmado con `devcert`: el de envío es el generado con `--no-sign`.

Dato importante: la identidad del paquete va a cambiar respecto de la prueba, pero las rutas de datos dependen del `identifier` de Tauri (`com.miguelsaa.diagnostico`), no del `Identity Name` del manifiesto. Por eso no hay migración de datos ni de clave.

## 4. Política de privacidad

- [ ] Commitear y pushear `docs/PRIVACY.md` a `main` **antes de enviar**. La URL tiene que estar viva para el revisor.
- [ ] URL pública:

  ```text
  https://github.com/msaa911/dashboard-diagnostico-ventas/blob/main/docs/PRIVACY.md
  ```

- [ ] Pegarla en Partner Center → **Privacy policy URL**.
- [ ] Es obligatoria: la política 10.5.1 dice que las apps Desktop Bridge/Win32 siempre deben tener política de privacidad.
- [ ] Si el repositorio se vuelve privado, la URL deja de servir. Alternativa: publicarla con GitHub Pages.
- [ ] Mantenerla actualizada cuando cambien las funciones o las prácticas de datos (10.5.1).

## 5. Notas para certificación (copiar y pegar en inglés)

```text
Diagnóstico de Ventas is a local-first sales dashboard for small businesses. It is a
Win32 desktop app packaged as MSIX (full trust). The UI is in Spanish (es-AR). No
account, sign-in, or test credentials are required.

How to test:
1. Launch the app. The welcome screen appears.
2. Click "Ver con datos de ejemplo" (See sample data) to load the built-in demo data.
   The dashboard, filters, comparisons, and charts work fully offline.
3. To test file import, click "Inicio" (Home) → "Descargar plantilla" (Download
   template), or load any CSV/XLSX with sales columns. Files are processed locally.
4. Click "Inicio" → "Ver guía de uso" (View user guide) to open the bundled PDF.
5. The AI chat is optional and disabled by default. It requires the user's own API key
   from a third-party AI provider and is not needed to test the app. No key is bundled.

Uploaded files remain on the device. The app does not send telemetry, analytics, or
crash reports. The privacy policy URL is provided in the submission.

Requirement: Windows 10 1903+ x64 and the Microsoft Edge WebView2 Runtime (included in
Windows 11; already present on the vast majority of Windows 10 devices).
```

## 6. WebView2: decisión pendiente

El manifiesto generado declara `MinVersion 10.0.18362.0` y no declara dependencia de WebView2.

- Microsoft dice que el runtime Evergreen **viene incluido en Windows 11** y que la gran mayoría de los Windows 10 ya lo tienen; un número chico no.
- El instalador NSIS resolvía esto con el bootstrapper. Un MSIX no tiene ese paso de instalación.
- Opciones:
  1. **Mantener 1903** y aceptar el caso borde (más alcance, riesgo bajo).
  2. **Subir a `10.0.22000.0`** (solo Windows 11), donde el runtime está garantizado.
  3. Declarar `win32dependencies:ExternalDependency` (la documentación lo describe para despliegue con App Installer; habría que confirmar que el Store lo acepta en este caso).

Recomendación: mantener 1903 por alcance; si preferís garantía total en el primer arranque, subir a Windows 11.

- [ ] Decidir y dejarlo escrito en la ficha.

## 7. Riesgos y políticas a vigilar

- **10.8.3 — claves de API y cuentas Individual.** La política dice que una cuenta Individual no puede *exigir* información financiera para la función principal, e incluye las claves de API. Acá el tablero funciona completo sin clave; el chat es opcional. Mantener eso explícito en la ficha y en las notas de certificación. Riesgo bajo.
- **10.1.1 — nombre y metadatos.** El nombre tiene que ser único y la descripción no puede prometer funciones que no existen.
- **10.6 — capacidades.** `runFullTrust` es la capacidad correcta para una app Win32 empaquetada.
- **10.7 — idiomas.** La app está en español; declarar solo español. No declarar idiomas que no soporta.
- **10.9 y 10.10 — notificaciones y publicidad.** No hay ninguna de las dos.
- **10.3 — testeable.** Sin login y con datos de ejemplo, el revisor puede probar todo. Las notas lo explican.
- **Nombre disponible.** Si "Diagnóstico de Ventas" ya está tomado, hay que elegir otro antes de reservar.
- **0.1.3 y GitHub Releases.** La Store es un canal adicional; la release actual sigue igual.

## 8. Envío y después

- [ ] Subir el `.msix` en **Packages**.
- [ ] Elegir mercados y arquitectura (x64).
- [ ] Enviar y seguir el estado de certificación en Partner Center.
- [ ] Al aprobarse, publicar y verificar en una máquina o perfil limpio: instalación desde Store, arranque, datos de ejemplo, importación, PDF y persistencia.
- [ ] Actualizaciones: nueva submission con `Version` mayor (por ejemplo `0.1.4.0`). La app no tiene auto-updater; actualiza el Store.
- [ ] Mantener la política de privacidad al día y responder las reseñas si se quiere.

## 9. Costos

| Concepto | Costo |
| --- | --- |
| Cuenta de desarrollador Individual (flujo nuevo) | USD 0 |
| Firma del MSIX | USD 0 (la hace Microsoft) |
| Certificado de CA | No se necesita |
| Hosting de la política | USD 0 (GitHub) |
| Publicación en el Store | USD 0 |

El único costo es tiempo y la verificación de identidad.

## 10. Fuentes

- Cuenta de desarrollador y gratuidad del flujo nuevo: <https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account>
- Política 10.5.1 (privacidad) y 10.8.3 (claves/cuenta Individual): <https://learn.microsoft.com/en-us/windows/apps/publish/store-policies>
- Re-firma gratuita y requisitos del paquete: <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements>
- Distribución de WebView2: <https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution>
- Desinstalación de apps empaquetadas: <https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes>
- Guía de Tauri para Microsoft Store (vía EXE/MSI, la que no usamos): <https://v2.tauri.app/distribute/microsoft-store/>

## 11. Nota de consistencia

El README (línea 171) dice que la configuración del webview está en `%APPDATA%\com.miguelsaa.diagnostico`. La evidencia en vivo muestra que el perfil web (localStorage e IndexedDB) está en `%LOCALAPPDATA%\com.miguelsaa.diagnostico\EBWebView`; `destinos-extra.json` sí está en `%APPDATA%`. Conviene corregir el README en otra pasada; no se tocó ahora.
