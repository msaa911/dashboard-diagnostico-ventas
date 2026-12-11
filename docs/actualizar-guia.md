# Actualizar la guía de uso

Notas para dejar la guía (PDF) alineada con lo que dice la app.

Son **tres cambios obligatorios**, porque la guía afirma cosas que ya no son
ciertas, y uno sugerido. Este archivo se puede borrar una vez aplicados.

> **Estado: aplicado.** Los cuatro cambios están en
> `Guia-de-uso-Diagnostico-ventas.pdf`, que es la versión que viaja dentro del
> instalador. Se conserva este archivo como registro de qué cambió y por qué.

---

## 1. Página 4 — qué formatos acepta

**Dice:**

> Arriba a la derecha, Cargar mis Excel. También podés arrastrar el archivo al recuadro. Acepta .xlsx, .xls y .csv, y varios archivos a la vez.

**Debe decir:**

> Arriba a la derecha, Cargar mis Excel. También podés arrastrar el archivo al recuadro. Acepta .xlsx, .xlsm, .xls, .ods y .csv, y varios archivos a la vez.

**Por qué.** La app lee los cinco formatos, pero su selector de archivos solo
ofrecía tres: no había forma de elegir un `.ods` aunque la app lo lea. Ya está
corregido en la app; falta la guía. Se probó importando un archivo real de cada
formato, y los cinco entran con los encabezados intactos.

---

## 2. Página 6 — dónde se guarda la clave

**Dice:**

> La clave se guarda en tu computadora, en los datos de la app, y viaja únicamente al proveedor que elegiste.

**Debe decir:**

> La clave se guarda cifrada en el Administrador de credenciales de Windows y viaja únicamente al proveedor elegido.

**Por qué.** Es el cambio más importante de los tres. La clave ya no queda en
texto plano dentro de la carpeta de la app: Windows la cifra con la cuenta del
usuario. La frase vieja describía una debilidad que ya no existe, y además
subestimaba lo que la app hace hoy.

---

## 3. Página 6 — última línea

**Dice:**

> Sin soporte en esta versión. ¿Necesitás algo a medida? Escribime por LinkedIn:

**Debe decir:**

> Se regala tal cual está, sin soporte. ¿Necesitás algo a medida? Escribime por LinkedIn:

**Por qué.** Es la frase que quedó en la app, para que la guía y la app digan lo
mismo. El enlace `linkedin.com/in/miguelsaa` de abajo queda igual.

---

## Sugerido — el tope de 40 MB

La guía no lo menciona. La app rechaza archivos de más de 40 MB, así que conviene
avisarlo antes de que el usuario se choque con eso. Se puede agregar en la
página 4, después del paso 2:

> La app acepta archivos de hasta 40 MB. Si tu planilla pesa más, dividila en partes o exportá sólo el período que necesitás.

---

## Después de editar: el nombre del archivo

La guía se llama ahora `Guia-de-uso-Diagnostico-ventas.pdf` y la ruta en
`src-tauri/tauri.conf.json` apunta a ese archivo:

```json
"resources": {
  "../docs/Guia-de-uso-Diagnostico-ventas.pdf": "guia-de-uso.pdf"
}
```

Esa ruta es la que empaqueta el PDF dentro del instalador y la que abre el
enlace **Ver guía de uso** de la pantalla de Inicio. Si queda apuntando a un
archivo que no existe, `npm test` lo detecta y falla antes de compilar.

El nombre de la derecha (`guia-de-uso.pdf`) no se cambia: es el nombre con el
que el PDF viaja dentro del instalador y el que busca el comando nativo.

---

## Lo que ya está verificado

Se revisaron las seis páginas contra la app, no solo los puntos de arriba. Se
comprobaron contra el código: los sinónimos de columnas que la guía promete
(Razón social, Artículo, Descripción, Monto, Total, Facturado, Costo unitario,
Sucursal, Rubro), las 20 filas para buscar títulos, las seis cifras, el 40 % y
los 90 días de clientes en riesgo, el precio × cantidad automático, la plantilla
con sus dos hojas, el aviso de filas descartadas y los ocho proveedores.

Todo eso coincide. Lo único desactualizado era lo de arriba, y ya está
corregido en la guía actual.
