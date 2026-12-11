// Diagnóstico · app de escritorio (Tauri v2)
//
// Las llamadas a las APIs de modelos salen por acá, no por el navegador
// embebido: así no hay bloqueo por CORS y la app sólo puede hablar con los
// destinos permitidos de esta lista, más los que el usuario habilite a mano.
//
// Nunca se guardan ni se devuelven las claves: los encabezados no se escriben
// en ningún lado y los mensajes de error no repiten sus valores.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// Proveedores habilitados de fábrica, sin configurar nada.
const DESTINOS_FIJOS: &[&str] = &[
    "api.openai.com",
    "generativelanguage.googleapis.com",
    "api.anthropic.com",
    "api.deepseek.com",
    "integrate.api.nvidia.com",
    "api.mistral.ai",
    "api.groq.com",
    "openrouter.ai",
    "api.x.ai",
];

/// Cuántos destinos propios puede habilitar el usuario.
const MAX_DESTINOS_EXTRA: usize = 8;

/// Puertos de la propia máquina que la app acepta sin preguntar: son los que
/// usan los servidores de modelos que la interfaz ofrece (Ollama y LM Studio).
///
/// Cualquier otro servicio local tiene que habilitarlo una persona con el
/// mismo aviso nativo que un dominio nuevo. Por el puente, la página podría
/// leer la respuesta de cualquier cosa que escuche en la máquina: un panel de
/// router, un servidor de desarrollo, lo que sea. Que el destino sea local no
/// lo vuelve inofensivo.
const PUERTOS_LOCALES: &[u16] = &[11434, 1234];

/// Tope de espera por llamada, en segundos.
const TIEMPO_MAXIMO: u64 = 300;

/// Tope de lectura de una respuesta, en bytes. Una URL base equivocada que
/// devuelva un archivo enorme no puede colgar la app.
const MAX_RESPUESTA: usize = 32 * 1024 * 1024;

/// Encabezados que pone el cliente: si la página los manda, se descartan.
const CABECERAS_IGNORADAS: &[&str] = &["host", "content-length", "connection", "accept-encoding"];

/// Dominios que la app puede mandar al navegador del sistema. La página no
/// elige el destino: sólo propone una URL y esto decide si se abre.
///
/// La lista cubre exactamente los enlaces que la interfaz muestra (obtener una
/// clave, ver modelos, el contacto del autor). Cualquier otro destino lo abriría
/// el navegador sin las restricciones de la app, que es justo el canal que no
/// queremos dejar abierto: ahí puede viajar lo que sea en la query string.
const DOMINIOS_ENLACE: &[&str] = &[
    "openai.com",
    "anthropic.com",
    "claude.com",
    "google.com",
    "google.dev",
    "openrouter.ai",
    "deepseek.com",
    "nvidia.com",
    "ollama.com",
    "linkedin.com",
];

#[derive(Deserialize)]
struct Peticion {
    method: String,
    url: String,
    #[serde(default)]
    headers: Vec<(String, String)>,
    #[serde(default)]
    body: Option<String>,
}

#[derive(Serialize)]
struct Respuesta {
    status: u16,
    ok: bool,
    headers: Vec<(String, String)>,
    body: String,
}

// ---------------------------------------------------------------- direcciones

/// Devuelve true sólo para la propia máquina.
fn es_local(host: &str) -> bool {
    let h = host.trim_matches(|c| c == '[' || c == ']');
    h.eq_ignore_ascii_case("localhost") || h == "127.0.0.1" || h == "::1"
}

/// Sólo se sale por https, salvo a la propia máquina (Ollama, LM Studio).
fn esquema_seguro(esquema: &str, host: &str) -> bool {
    match esquema {
        "https" => true,
        "http" => es_local(host),
        _ => false,
    }
}

/// True sólo para los puertos donde escuchan los servidores de modelos que la
/// interfaz ofrece. Es la lista de lo que la app necesita para funcionar sin
/// preguntar nada; cualquier otro puerto local pasa por la confirmación.
fn puerto_local_conocido(puerto: Option<u16>) -> bool {
    matches!(puerto, Some(p) if PUERTOS_LOCALES.contains(&p))
}

/// Acepta nombres de dominio, no direcciones IP sueltas.
fn host_valido(host: &str) -> bool {
    if host.len() < 4 || host.len() > 253 {
        return false;
    }
    if host.starts_with('.') || host.ends_with('.') {
        return false;
    }
    if !host
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
    {
        return false;
    }
    if host.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return false;
    }
    let mut etiquetas = 0;
    for etiqueta in host.split('.') {
        if etiqueta.is_empty() || etiqueta.len() > 63 {
            return false;
        }
        if etiqueta.starts_with('-') || etiqueta.ends_with('-') {
            return false;
        }
        etiquetas += 1;
    }
    etiquetas >= 2
}

/// Saca el dominio de lo que escribió la persona: acepta con esquema, con
/// puerto, con ruta o pelado.
fn normalizar_host(entrada: &str) -> Option<String> {
    let crudo = entrada.trim();
    if crudo.is_empty() {
        return None;
    }
    let con_esquema = if crudo.contains("://") {
        crudo.to_string()
    } else {
        format!("https://{crudo}")
    };
    let url = reqwest::Url::parse(&con_esquema).ok()?;
    let host = url.host_str()?.to_ascii_lowercase();
    let limpio = host.trim_matches(|c| c == '[' || c == ']').to_string();
    if limpio.is_empty() {
        None
    } else {
        Some(limpio)
    }
}

/// Nombre de archivo sin rutas ni caracteres que Windows rechaza.
fn nombre_archivo_seguro(nombre: &str) -> String {
    let base = nombre
        .rsplit(|c| c == '/' || c == '\\')
        .next()
        .unwrap_or("")
        .trim();
    let limpio: String = base
        .chars()
        .filter(|c| !matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*' | '\0'))
        .collect();
    let limpio = limpio
        .trim_matches(|c: char| c == '.' || c.is_whitespace())
        .to_string();
    if limpio.is_empty() {
        "diagnostico.txt".to_string()
    } else {
        limpio
    }
}

fn excede_tope(actual: usize, nuevo: usize) -> bool {
    actual.saturating_add(nuevo) > MAX_RESPUESTA
}

/// Decide si un resultado del diálogo nativo equivale a «la persona aceptó».
///
/// Es fail-closed a propósito: sólo la etiqueta literal del botón de permiso
/// cuenta. Cerrar con la X, apretar Cancelar, un `Ok` inesperado o cualquier
/// variante del sistema dejan el destino sin habilitar. Un check que devuelve
/// true de más es peor que no tener check.
fn confirmacion_acepta(
    resultado: &tauri_plugin_dialog::MessageDialogResult,
    etiqueta_aceptar: &str,
) -> bool {
    matches!(
        resultado,
        tauri_plugin_dialog::MessageDialogResult::Custom(etiqueta) if etiqueta == etiqueta_aceptar
    )
}

/// Decide si una URL puede abrirse en el navegador del sistema.
///
/// Sólo http/https, y sólo hacia un dominio de la lista. La comparación final
/// exige que el host sea igual al dominio o termine en «.dominio», para que
/// `evil-openai.com` o `openai.com.evil.com` no pasen como si fueran OpenAI.
fn enlace_permitido(url: &str) -> bool {
    let Ok(destino) = reqwest::Url::parse(url) else {
        return false;
    };
    if !matches!(destino.scheme(), "https" | "http") {
        return false;
    }
    let Some(host) = destino.host_str() else {
        return false;
    };
    let host = host.trim_end_matches('.').to_ascii_lowercase();
    DOMINIOS_ENLACE.iter().any(|dominio| {
        host == *dominio || host.ends_with(&format!(".{dominio}"))
    })
}

// ------------------------------------------------------------- destinos extra

fn archivo_destinos(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("No se pudo ubicar la carpeta de configuración: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("No se pudo crear la carpeta {dir:?}: {e}"))?;
    Ok(dir.join("destinos-extra.json"))
}

fn leer_destinos_extra(app: &tauri::AppHandle) -> Vec<String> {
    let Ok(ruta) = archivo_destinos(app) else {
        return Vec::new();
    };
    let Ok(texto) = std::fs::read_to_string(&ruta) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<String>>(&texto).unwrap_or_default()
}

fn lista_destinos(app: &tauri::AppHandle) -> Vec<String> {
    let mut lista: Vec<String> = DESTINOS_FIJOS.iter().map(|d| d.to_string()).collect();
    for host in leer_destinos_extra(app) {
        if !lista.iter().any(|d| d.eq_ignore_ascii_case(&host)) {
            lista.push(host);
        }
    }
    lista.push("localhost".to_string());
    lista
}

fn destino_permitido(app: &tauri::AppHandle, host: &str, puerto: Option<u16>) -> bool {
    if es_local(host) {
        // La propia máquina no es un cheque en blanco: sólo pasan los puertos
        // de los servidores que la interfaz ofrece, o los que una persona
        // habilitó a mano. Antes cualquier puerto local salía sin preguntar.
        return puerto_local_conocido(puerto)
            || leer_destinos_extra(app)
                .iter()
                .any(|d| d.eq_ignore_ascii_case(&etiqueta_local(host, puerto)));
    }
    if DESTINOS_FIJOS.iter().any(|d| d.eq_ignore_ascii_case(host)) {
        return true;
    }
    leer_destinos_extra(app)
        .iter()
        .any(|d| d.eq_ignore_ascii_case(host))
}

/// Cómo se anota un destino local habilitado a mano: con el puerto, porque en
/// la misma máquina `:8080` y `:9090` son servicios distintos.
fn etiqueta_local(host: &str, puerto: Option<u16>) -> String {
    match puerto {
        Some(p) => format!("{host}:{p}"),
        None => host.to_string(),
    }
}

// ------------------------------------------------------------------- comandos

/// Devuelve la lista de destinos habilitados.
#[tauri::command]
fn destinos_permitidos(app: tauri::AppHandle) -> Vec<String> {
    lista_destinos(&app)
}

/// Habilita un destino propio (por ejemplo la URL base de "Otro").
///
/// El alta la confirma una persona en un diálogo nativo, no la página: un
/// host nuevo amplía de forma permanente los destinos a los que la app manda
/// datos, así que no puede quedar al alcance de un script.
#[tauri::command]
async fn permitir_destino(
    app: tauri::AppHandle,
    host: String,
    puerto: Option<u16>,
) -> Result<Vec<String>, String> {
    let Some(host) = normalizar_host(&host) else {
        return Err(format!(
            "«{}» no parece una dirección válida. Ejemplo: api.miproveedor.com",
            host.trim()
        ));
    };

    // La propia máquina: los servidores que la interfaz ofrece ya están
    // permitidos en su puerto de fábrica. Cualquier otro servicio local sí
    // necesita confirmación, porque amplía lo que la página puede leer.
    if es_local(&host) {
        if puerto_local_conocido(puerto) {
            return Ok(lista_destinos(&app));
        }
        let etiqueta = etiqueta_local(&host, puerto);
        if leer_destinos_extra(&app)
            .iter()
            .any(|d| d.eq_ignore_ascii_case(&etiqueta))
        {
            return Ok(lista_destinos(&app));
        }
        let mut extra = leer_destinos_extra(&app);
        if extra.len() >= MAX_DESTINOS_EXTRA {
            return Err(format!(
                "Ya hay {MAX_DESTINOS_EXTRA} destinos propios. Quitá alguno antes de agregar otro."
            ));
        }

        let mensaje = format!(
            "¿Permitir que la app se conecte con «{etiqueta}»?\n\n\
             Es un servicio en tu propia máquina, en un puerto que la app no usa \
             de fábrica. Sólo aceptá si lo levantaste vos."
        );
        if !confirmar_destino(&app, mensaje).await? {
            return Err(format!(
                "No se habilitó «{etiqueta}». La app no va a conectarse con ese destino."
            ));
        }

        extra.push(etiqueta);
        guardar_destinos(&app, &extra)?;
        return Ok(lista_destinos(&app));
    }

    if !host_valido(&host) {
        return Err(format!(
            "«{host}» no parece un dominio válido. Ejemplo: api.miproveedor.com"
        ));
    }

    let ya_esta = DESTINOS_FIJOS.iter().any(|d| d.eq_ignore_ascii_case(&host))
        || leer_destinos_extra(&app)
            .iter()
            .any(|d| d.eq_ignore_ascii_case(&host));

    if !ya_esta {
        let mut extra = leer_destinos_extra(&app);
        if extra.len() >= MAX_DESTINOS_EXTRA {
            return Err(format!(
                "Ya hay {MAX_DESTINOS_EXTRA} destinos propios. Quitá alguno antes de agregar otro."
            ));
        }

        let mensaje = format!(
            "¿Permitir que la app se conecte con «{host}»?\n\n\
             Sólo aceptá si es el proveedor que configuraste vos. \
             A partir de acá, la app puede mandarle tus preguntas y los totales de tu tablero."
        );
        if !confirmar_destino(&app, mensaje).await? {
            return Err(format!(
                "No se habilitó «{host}». La app no va a conectarse con ese destino."
            ));
        }

        extra.push(host);
        guardar_destinos(&app, &extra)?;
    }

    Ok(lista_destinos(&app))
}

/// Pide permiso con el aviso nativo de Windows y devuelve si la persona aceptó.
///
/// El diálogo es bloqueante y no puede correr en el hilo principal. Se compara
/// la etiqueta del botón en vez de usar `blocking_show()`, que devuelve un
/// bool: acá sólo un «Permitir» literal habilita el destino. Cualquier otro
/// desenlace (Cancelar, cerrar con la X, un resultado inesperado del sistema)
/// lo deja sin habilitar.
async fn confirmar_destino(app: &tauri::AppHandle, mensaje: String) -> Result<bool, String> {
    const ACEPTAR: &str = "Permitir";
    let ventana = app.clone();
    let resultado = tauri::async_runtime::spawn_blocking(move || {
        use tauri_plugin_dialog::MessageDialogButtons;
        ventana
            .dialog()
            .message(mensaje)
            .title("Habilitar un proveedor")
            .buttons(MessageDialogButtons::OkCancelCustom(
                ACEPTAR.to_string(),
                "Cancelar".to_string(),
            ))
            .blocking_show_with_result()
    })
    .await
    .map_err(|e| format!("No se pudo abrir el aviso de confirmación: {e}"))?;

    Ok(confirmacion_acepta(&resultado, ACEPTAR))
}

/// Escribe la lista de destinos propios en disco.
fn guardar_destinos(app: &tauri::AppHandle, extra: &[String]) -> Result<(), String> {
    let ruta = archivo_destinos(app)?;
    let texto = serde_json::to_string_pretty(extra)
        .map_err(|e| format!("No se pudo preparar la lista de destinos: {e}"))?;
    std::fs::write(&ruta, texto).map_err(|e| format!("No se pudo guardar la lista: {e}"))
}

/// Lee el cuerpo con tope de tamaño.
async fn leer_cuerpo(mut respuesta: reqwest::Response) -> Result<String, String> {
    let mut acumulado: Vec<u8> = Vec::new();
    while let Some(trozo) = respuesta
        .chunk()
        .await
        .map_err(|e| format!("No se pudo leer la respuesta: {e}"))?
    {
        if excede_tope(acumulado.len(), trozo.len()) {
            return Err(format!(
                "La respuesta superó el tope de {} MB y se cortó. Revisá la URL base del proveedor.",
                MAX_RESPUESTA / (1024 * 1024)
            ));
        }
        acumulado.extend_from_slice(&trozo);
    }
    Ok(String::from_utf8_lossy(&acumulado).into_owned())
}

/// Único camino de salida a internet. Devuelve estado, encabezados y cuerpo.
#[tauri::command]
async fn http_request(app: tauri::AppHandle, req: Peticion) -> Result<Respuesta, String> {
    let url = reqwest::Url::parse(&req.url).map_err(|e| format!("URL inválida: {e}"))?;

    if !url.username().is_empty() || url.password().is_some() {
        return Err("La URL no puede incluir usuario ni contraseña.".to_string());
    }

    let host = url
        .host_str()
        .ok_or_else(|| "La URL no tiene dominio.".to_string())?
        .to_ascii_lowercase();

    if !esquema_seguro(url.scheme(), &host) {
        return Err(
            "Sólo se permiten direcciones https (o http en localhost, para Ollama).".to_string(),
        );
    }

    if !destino_permitido(&app, &host, url.port_or_known_default()) {
        return Err(format!(
            "El destino «{host}» no está permitido. Si es tu proveedor, habilitalo con diagnostico.permitirDestino('{host}') y volvé a probar."
        ));
    }

    let metodo = match req.method.to_ascii_uppercase().as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "PATCH" => reqwest::Method::PATCH,
        "DELETE" => reqwest::Method::DELETE,
        "HEAD" => reqwest::Method::HEAD,
        otro => return Err(format!("Método HTTP no soportado: {otro}")),
    };

    // Una redirección sólo se sigue si va al mismo destino: la clave no viaja
    // a otro dominio.
    let host_original = host.clone();
    let cliente = reqwest::Client::builder()
        .timeout(Duration::from_secs(TIEMPO_MAXIMO))
        .redirect(reqwest::redirect::Policy::custom(move |intento| {
            if intento.previous().len() >= 3 {
                return intento.error("demasiadas redirecciones");
            }
            let mismo_destino = intento
                .url()
                .host_str()
                .map(|h| h.eq_ignore_ascii_case(&host_original))
                .unwrap_or(false);
            if mismo_destino {
                intento.follow()
            } else {
                intento.stop()
            }
        }))
        .build()
        .map_err(|e| format!("No se pudo preparar el cliente HTTP: {e}"))?;

    let mut pedido = cliente.request(metodo, url);
    for (nombre, valor) in &req.headers {
        let Ok(cabecera) = reqwest::header::HeaderName::from_bytes(nombre.as_bytes()) else {
            return Err(format!("Encabezado inválido: {nombre}"));
        };
        if CABECERAS_IGNORADAS.contains(&cabecera.as_str()) {
            continue;
        }
        let Ok(v) = reqwest::header::HeaderValue::from_str(valor) else {
            return Err(format!("Valor inválido en el encabezado «{nombre}»."));
        };
        pedido = pedido.header(cabecera, v);
    }
    if let Some(cuerpo) = req.body {
        pedido = pedido.body(cuerpo);
    }

    let respuesta = pedido.send().await.map_err(|e| {
        if e.is_timeout() {
            format!("El proveedor no respondió en {TIEMPO_MAXIMO} segundos.")
        } else if e.is_connect() {
            format!("No se pudo conectar con «{host}». Revisá la conexión o la URL base.")
        } else {
            format!("Error de red: {e}")
        }
    })?;

    let estado = respuesta.status();
    let mut cabeceras = Vec::new();
    for (nombre, valor) in respuesta.headers().iter() {
        if let Ok(v) = valor.to_str() {
            cabeceras.push((nombre.as_str().to_string(), v.to_string()));
        }
    }
    let cuerpo = leer_cuerpo(respuesta).await?;

    Ok(Respuesta {
        status: estado.as_u16(),
        ok: estado.is_success(),
        headers: cabeceras,
        body: cuerpo,
    })
}

/// Guarda un archivo que arma la página, con el diálogo nativo de Windows.
/// Devuelve la ruta elegida, o None si la persona canceló.
#[tauri::command]
async fn guardar_archivo(
    app: tauri::AppHandle,
    nombre: String,
    base64: String,
) -> Result<Option<String>, String> {
    use base64::Engine;

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64.as_bytes())
        .map_err(|_| "El contenido del archivo llegó dañado.".to_string())?;

    let sugerido = nombre_archivo_seguro(&nombre);
    let ventana = app.clone();
    let elegido = tauri::async_runtime::spawn_blocking(move || {
        ventana
            .dialog()
            .file()
            .set_title("Guardar archivo")
            .set_file_name(&sugerido)
            .blocking_save_file()
    })
    .await
    .map_err(|e| format!("No se pudo abrir el diálogo para guardar: {e}"))?;

    let Some(destino) = elegido else {
        return Ok(None);
    };
    let ruta = destino
        .into_path()
        .map_err(|e| format!("No se pudo usar esa ubicación: {e}"))?;

    std::fs::write(&ruta, bytes).map_err(|e| format!("No se pudo guardar el archivo: {e}"))?;
    Ok(Some(ruta.display().to_string()))
}

/// Abre un enlace externo en el navegador del sistema. El webview no navega.
#[tauri::command]
fn abrir_enlace(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !enlace_permitido(&url) {
        // No se nombra el host recibido: puede venir de un script y no tiene
        // por qué aparecer en un mensaje que se muestra en pantalla.
        return Err("Ese enlace no está permitido.".to_string());
    }
    let destino = reqwest::Url::parse(&url).map_err(|_| "El enlace no es válido.".to_string())?;
    app.opener()
        .open_url(destino.as_str(), None::<&str>)
        .map_err(|e| format!("No se pudo abrir el navegador: {e}"))
}

/// Nombre del servicio y del usuario con el que la clave vive en el
/// Administrador de credenciales de Windows.
const SERVICIO_CLAVE: &str = "com.miguelsaa.diagnostico";
const USUARIO_CLAVE: &str = "api-key";

/// Guarda la clave de API en el Administrador de credenciales de Windows.
///
/// Ahí el sistema la cifra con la cuenta del usuario (DPAPI) y deja de estar en
/// texto plano dentro de `%APPDATA%`. No es una bóveda: un programa que corra
/// con tu misma sesión puede pedirla igual. Lo que sí evita es que quede
/// legible en un archivo copiable.
#[tauri::command]
fn guardar_clave(clave: String) -> Result<(), String> {
    let entrada = keyring::Entry::new(SERVICIO_CLAVE, USUARIO_CLAVE)
        .map_err(|e| format!("No se pudo abrir el Administrador de credenciales: {e}"))?;
    if clave.is_empty() {
        // Borrar y "no había nada" son lo mismo desde afuera.
        return match entrada.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("No se pudo borrar la clave guardada: {e}")),
        };
    }
    entrada
        .set_password(&clave)
        .map_err(|e| format!("No se pudo guardar la clave: {e}"))
}

/// Devuelve la clave guardada, o None si todavía no hay ninguna.
#[tauri::command]
fn leer_clave() -> Result<Option<String>, String> {
    let entrada = keyring::Entry::new(SERVICIO_CLAVE, USUARIO_CLAVE)
        .map_err(|e| format!("No se pudo abrir el Administrador de credenciales: {e}"))?;
    match entrada.get_password() {
        Ok(clave) => Ok(Some(clave)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("No se pudo leer la clave guardada: {e}")),
    }
}

/// Nombre con el que la guía viaja dentro del instalador, como recurso.
const NOMBRE_GUIA: &str = "guia-de-uso.pdf";

/// Abre la guía de uso con el visor de PDF del sistema.
///
/// La guía va empaquetada con la app, no se baja de internet: funciona sin
/// conexión, igual que el resto. El visor lo elige Windows.
#[tauri::command]
fn abrir_guia(app: tauri::AppHandle) -> Result<(), String> {
    let ruta = app
        .path()
        .resolve(NOMBRE_GUIA, tauri::path::BaseDirectory::Resource)
        .map_err(|e| format!("No se pudo ubicar la guía: {e}"))?;
    app.opener()
        .open_path(ruta.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("No se pudo abrir la guía: {e}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            http_request,
            permitir_destino,
            destinos_permitidos,
            guardar_archivo,
            abrir_enlace,
            guardar_clave,
            leer_clave,
            abrir_guia
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Diagnóstico");
}

// --------------------------------------------------------------------- pruebas

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn localhost_se_reconoce_en_todas_sus_formas() {
        for host in ["localhost", "LOCALHOST", "127.0.0.1", "::1", "[::1]"] {
            assert!(es_local(host), "{host} debería contar como local");
        }
        for host in ["localhost.evil.com", "127.0.0.2", "notlocalhost", "10.0.0.1"] {
            assert!(!es_local(host), "{host} no debería contar como local");
        }
    }

    #[test]
    fn por_http_solo_se_sale_a_la_propia_maquina() {
        assert!(esquema_seguro("https", "api.openai.com"));
        assert!(esquema_seguro("http", "localhost"));
        assert!(!esquema_seguro("http", "api.openai.com"));
        assert!(!esquema_seguro("ftp", "api.openai.com"));
        assert!(!esquema_seguro("file", "localhost"));
    }

    #[test]
    fn los_dominios_validos_pasan_y_los_rotos_no() {
        assert!(host_valido("api.miproveedor.com"));
        assert!(host_valido("a-b.co"));
        assert!(!host_valido("localhost"));
        assert!(!host_valido("192.168.1.1"));
        assert!(!host_valido("-malo.com"));
        assert!(!host_valido("malo-.com"));
        assert!(!host_valido("malo..com"));
        assert!(!host_valido("malo.com."));
        assert!(!host_valido("malo com"));
        assert!(!host_valido(""));
    }

    #[test]
    fn normalizar_host_acepta_las_formas_que_escribe_la_gente() {
        assert_eq!(normalizar_host("api.foo.com").as_deref(), Some("api.foo.com"));
        assert_eq!(
            normalizar_host("https://api.foo.com/v1").as_deref(),
            Some("api.foo.com")
        );
        assert_eq!(
            normalizar_host("  API.Foo.com:443/v1  ").as_deref(),
            Some("api.foo.com")
        );
        assert_eq!(normalizar_host("http://localhost:11434").as_deref(), Some("localhost"));
        assert_eq!(normalizar_host("   ").as_deref(), None);
    }

    #[test]
    fn el_nombre_del_archivo_no_puede_escaparse_de_la_carpeta() {
        assert_eq!(nombre_archivo_seguro("../../evil.xlsx"), "evil.xlsx");
        assert_eq!(nombre_archivo_seguro(r"..\..\evil.csv"), "evil.csv");
        assert_eq!(nombre_archivo_seguro("Plantilla de ventas.xlsx"), "Plantilla de ventas.xlsx");
        assert_eq!(nombre_archivo_seguro("a:b?.csv"), "ab.csv");
        assert_eq!(nombre_archivo_seguro("..."), "diagnostico.txt");
    }

    #[test]
    fn el_tope_de_respuesta_corta_justo_al_limite() {
        assert!(!excede_tope(0, MAX_RESPUESTA));
        assert!(excede_tope(1, MAX_RESPUESTA));
        assert!(!excede_tope(MAX_RESPUESTA - 1, 1));
    }

    #[test]
    fn los_enlaces_externos_solo_van_a_sitios_conocidos() {
        // Los que la propia interfaz muestra.
        for url in [
            "https://platform.openai.com/api-keys",
            "https://console.anthropic.com/settings/keys",
            "https://docs.claude.com/en/docs/about-claude/models/overview",
            "https://aistudio.google.com/apikey",
            "https://ai.google.dev/gemini-api/docs/models",
            "https://openrouter.ai/keys",
            "https://platform.deepseek.com/api_keys",
            "https://api-docs.deepseek.com/quick_start/pricing",
            "https://build.nvidia.com/settings/api-keys",
            "https://ollama.com/library",
            "https://www.linkedin.com/in/miguelsaa/",
        ] {
            assert!(enlace_permitido(url), "{url} debería poder abrirse");
        }

        // Cualquier otro destino lo abre el navegador del sistema, que no tiene
        // las restricciones de la app: ahí se puede mandar lo que sea.
        for url in [
            "https://collect.attacker.example/?d=datos",
            "https://evil.com",
            "https://openai.com.evil.com/",
            "https://notopenai.com/",
            "https://platform.openai.com.evil.example",
        ] {
            assert!(!enlace_permitido(url), "{url} NO debería poder abrirse");
        }
    }

    #[test]
    fn un_subdominio_no_alcanza_para_colarse_por_sufijo() {
        // El truco clásico: terminar el host con el dominio permitido.
        assert!(!enlace_permitido("https://evil-openai.com"));
        assert!(!enlace_permitido("https://myopenai.com"));
        // Pero un subdominio real del dominio permitido sí.
        assert!(enlace_permitido("https://help.openai.com"));
    }

    #[test]
    fn los_esquemas_que_no_son_web_no_se_abren() {
        for url in [
            "file:///C:/Windows/System32/calc.exe",
            "javascript:alert(1)",
            "ms-settings:privacy",
            "smb://servidor/recurso",
        ] {
            assert!(!enlace_permitido(url), "{url} no debería abrirse");
        }
    }

    #[test]
    fn habilitar_un_destino_exige_la_confirmacion_literal() {
        use tauri_plugin_dialog::MessageDialogResult;

        // El único caso que habilita.
        assert!(confirmacion_acepta(
            &MessageDialogResult::Custom("Permitir".to_string()),
            "Permitir"
        ));

        // Todo lo demás deja la lista como estaba: cancelar, cerrar con la X,
        // que el sistema devuelva un botón estándar o una etiqueta parecida.
        for resultado in [
            MessageDialogResult::Cancel,
            MessageDialogResult::Ok,
            MessageDialogResult::Yes,
            MessageDialogResult::No,
            MessageDialogResult::Custom("Cancelar".to_string()),
            MessageDialogResult::Custom("permitir".to_string()),
            MessageDialogResult::Custom("Permitir ".to_string()),
            MessageDialogResult::Custom(String::new()),
        ] {
            assert!(
                !confirmacion_acepta(&resultado, "Permitir"),
                "{resultado:?} no debería habilitar el destino"
            );
        }
    }

    #[test]
    fn los_puertos_locales_conocidos_pasan_y_el_resto_no() {
        // Ollama y LM Studio: los servidores que la interfaz ofrece.
        assert!(puerto_local_conocido(Some(11434)));
        assert!(puerto_local_conocido(Some(1234)));

        // Cualquier otro puerto de la propia máquina exige confirmación.
        for puerto in [Some(80), Some(443), Some(8080), Some(9090), Some(11435), None] {
            assert!(
                !puerto_local_conocido(puerto),
                "{puerto:?} no debería pasar sin confirmación"
            );
        }
    }

    #[test]
    fn un_destino_local_se_anota_con_su_puerto() {
        // En la misma máquina, dos puertos son dos servicios distintos: si se
        // anotaran sólo por host, habilitar :8080 habilitaría también :9090.
        assert_eq!(etiqueta_local("localhost", Some(8080)), "localhost:8080");
        assert_eq!(etiqueta_local("127.0.0.1", Some(9090)), "127.0.0.1:9090");
        // Sin puerto explícito se cae al host pelado, que es lo que ya había.
        assert_eq!(etiqueta_local("api.proveedor.com", None), "api.proveedor.com");
    }

    #[test]
    fn el_puerto_por_defecto_del_esquema_se_resuelve_bien() {
        // Lo que decide http_request: sin puerto explícito, https es 443 y http
        // es 80. Ninguno de los dos pasa el filtro local, así que una URL base
        // mal escrita no se cuela como si fuera Ollama.
        let https = reqwest::Url::parse("https://api.openai.com/v1").unwrap();
        assert_eq!(https.port_or_known_default(), Some(443));
        assert!(!puerto_local_conocido(https.port_or_known_default()));

        let local = reqwest::Url::parse("http://localhost:11434/v1").unwrap();
        assert_eq!(local.port_or_known_default(), Some(11434));
        assert!(puerto_local_conocido(local.port_or_known_default()));
    }
}
