# Checklist de envío a Microsoft Store

**Estado:** 11 de diciembre de 2026. Cuenta creada, producto en borrador, identidad definitiva asignada y MSIX 0.1.4 generado; falta probarlo en una máquina limpia, completar la ficha y enviarlo.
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
- [x] Política de privacidad redactada y publicada en `docs/PRIVACY.md` (commit `0ed7a3a`); URL pública verificada.
- [x] Set de íconos de marca incorporado: `src-tauri/icons/` (Tauri), `packaging/msix/Assets/` (MSIX) y `packaging/store/icon-300x300.png` (ficha).
- [x] MSIX 0.1.4 definitivo: 5.421.967 B, SHA-256 `505940B634D20B03C19D7D68756C4DC3C981972DCB0B0A6DE576CA0128041720`, `Identity Name` `MiguelSaa.DiagnsticodeVentas`, `Publisher` `CN=A77F4559-FD42-4918-BFDE-BD7C3F3E624A`, `Version` `0.1.4.0`, **sin firma**. `MakeAppx unpack` lo extrae sin errores.
- [x] Copia de prueba firmada con certificado de desarrollo (`devcert-0.1.4`) para instalar en la máquina limpia; **no se sube** al Store.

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
- [ ] Requisitos del sistema: Windows 10 1903 o posterior, x64, con el runtime de WebView2; internet solo para el chat opcional.

## 3. Identidad definitiva del paquete

- [ ] En Partner Center, **con el producto ya creado**: **Product management → Product identity** (la página se titula *View app identity details*).
- [ ] Copiar **exacto** (sensible a mayúsculas, espacios y puntuación): `Identity Name`, `Publisher` (`CN=...`) y `Publisher display name`.
  - Los valores de ejemplo que muestra la página **antes** de crear el producto no sirven: el `1234...` y el GUID son plantillas. Los definitivos los asigna Microsoft al reservar el nombre.
- [x] Identidad definitiva asignada por Microsoft (producto en borrador):
  - `Identity Name`: `MiguelSaa.DiagnsticodeVentas`
  - `Publisher`: `CN=A77F4559-FD42-4918-BFDE-BD7C3F3E624A`
  - `Publisher display name`: `Miguel Saa`
  - El nombre visible es "Diagnóstico de Ventas"; el Identity Name va sin tilde.
- [ ] Usar esos valores exactos en el `Package.appxmanifest` (el manifiesto de prueba tenía `com.miguelsaa.diagnostico` y `CN=Miguel Saa`, valores de desarrollo).
- [ ] `Version` en `0.1.4.0` (la cuarta sección debe ser 0).
- [ ] Mantener `runFullTrust`: es una app Win32 de confianza total.
- [ ] Copiar `packaging/msix/Assets/` al `Assets\` del layout y verificar que el manifiesto apunte a los nombres canónicos: `Assets\Square44x44Logo.png`, `Assets\Square150x150Logo.png`, `Assets\Wide310x150Logo.png`, `Assets\Square310x310Logo.png` y `Assets\StoreLogo.png`.
  - No usar los nombres de la plantilla de WinApp (`AppList.png`, `MedTile.png`, `WideTile.png`): no existen en el set nuevo.
  - Los archivos con `.scale-*` y `.targetsize-*` los elige Windows según el escalado; el manifiesto no los nombra.
- [ ] Reempaquetar **sin firma**:

  ```powershell
  winapp package .\app --output .\out\Diagnostico-de-Ventas_0.1.4_x64.msix --no-sign
  ```

  `--no-sign` no se combina con `--cert`. El Store firma después.
- [ ] Verificar el MSIX como ZIP: el `AppxManifest.xml` de adentro tiene que mostrar los valores de Partner Center.
- [ ] Opcional: pasar el **Windows App Certification Kit (WACK)** antes de subir.
- [ ] No subir el MSIX firmado con `devcert`: el de envío es el generado con `--no-sign`.

Dato importante: la identidad del paquete va a cambiar respecto de la prueba, pero las rutas de datos dependen del `identifier` de Tauri (`com.miguelsaa.diagnostico`), no del `Identity Name` del manifiesto. Por eso no hay migración de datos ni de clave.

### Iconos

- `src-tauri/icons/` — set de Tauri. `icon.ico` incluye 16, 24, 32, 48, 64 y 256; la capa de 32 va primero. El 16 y el 24 usan la versión simplificada de una barra; de 32 para arriba, el diseño completo. `tauri.conf.json` declara `32x32.png`, `128x128.png`, `128x128@2x.png` e `icon.ico`.
- `packaging/msix/Assets/` — set del paquete MSIX con los nombres canónicos (`Square44x44Logo`, `Square150x150Logo`, `Square310x310Logo`, `Wide310x150Logo`, `StoreLogo`) más las variantes `.scale-*` y `.targetsize-*`. Reemplaza el `Assets` de la plantilla de WinApp.
  - Las variantes chicas van con el nombre base canónico: `Square44x44Logo.targetsize-16/24/32/48/256`, incluidas `_altform-unplated` y `_altform-lightunplated`. Windows resuelve los qualifiers por el nombre que referencia el manifiesto: si el manifiesto dice `Assets\Square44x44Logo.png`, un archivo `AppList.targetsize-16.png` no se usa.
- `packaging/store/icon-300x300.png` — para subir como 1:1 app tile icon en Store listings. PNG 32-bit RGBA, 96 dpi, 300×300 exactos.
  - Recodificado desde RGB de 24 bits: Partner Center rechazó esa versión con "Invalid size" pese a medir 300×300. El casillero es opcional; sin él, la Store usa el logo del paquete.
- `packaging/branding/icon-master-1024.png` — fuente; de acá se regenera todo el set.

## 4. Política de privacidad

- [x] Commiteada y pusheada a `main` (commits `6cf91e8` y `0ed7a3a`); la URL está viva y verificada.
- [x] URL pública (verificada con HTTPS, versión 0.1.4 y contacto `admin@miguelsaa.com`):

  ```text
  https://miguelsaa-privacidad.surge.sh
  ```

- [ ] Pegarla en Partner Center → **Privacy policy URL**.
- [ ] Es obligatoria: la política 10.5.1 dice que las apps Desktop Bridge/Win32 siempre deben tener política de privacidad.
- [x] La URL vive en surge.sh, no en GitHub: la visibilidad del repositorio no la afecta.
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

## 6. WebView2: decisión tomada

El manifiesto se queda con `MinVersion 10.0.18362.0` y no declara dependencia de WebView2.

- Microsoft dice que el runtime Evergreen **viene incluido en Windows 11** y que la gran mayoría de los Windows 10 ya lo tienen; un número chico no.
- El instalador NSIS resolvía esto con el bootstrapper. Un MSIX no tiene ese paso de instalación.
- Declarar `win32dependencies:ExternalDependency` quedó **descartado**: Microsoft la respeta solo cuando instala App Installer; el Store instala por otro mecanismo y la ignora, y `makeappx` no la valida.
- Si el runtime falta, la app muestra un diálogo nativo con el link oficial de descarga y no abre la ventana. No es un crash silencioso.

Decisión: **mantener Windows 10 1903** por alcance. Subir a Windows 11 no agrega garantía (ya incluye el runtime) y recorta toda la base de Windows 10.

- [x] Decisión registrada; el manifiesto se queda en `10.0.18362.0`.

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
  - Antes de instalar, verificar **WebView2** en esa máquina: es el único runtime externo que puede impedir que la app arranque y no viaja en el paquete. Si falta, instalar el runtime Evergreen.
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

## 11. Consistencia documental

README corregido: documenta `%LOCALAPPDATA%\com.miguelsaa.diagnostico\EBWebView` para el perfil web (localStorage e IndexedDB) y `%APPDATA%\com.miguelsaa.diagnostico\destinos-extra.json` para los destinos propios.
