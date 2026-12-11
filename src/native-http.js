/*
 * Diagnóstico · puente de red
 *
 * La app de escritorio no puede llamar a las APIs de modelos desde el navegador
 * embebido (el navegador bloquea esas llamadas por CORS). Este archivo reemplaza
 * a fetch() para que esas llamadas salgan por la app, que además filtra a qué
 * destinos se puede llamar.
 *
 * Se carga una sola vez, antes que el código de la app. Si la página se abre en
 * un navegador común, no hace nada y todo queda como estaba.
 */
(function () {
  'use strict';

  if (window.__DIAGNOSTICO_PUENTE) {
    return;
  }
  window.__DIAGNOSTICO_PUENTE = true;

  function buscarInvoke() {
    var t = window.__TAURI__;
    var fn =
      (t && t.core && t.core.invoke) ||
      (t && t.invoke) ||
      (window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke);
    return typeof fn === 'function' ? fn : null;
  }

  function invocar(comando, argumentos) {
    var fn = buscarInvoke();
    if (!fn) {
      throw new Error(
        'El puente de la app no está disponible. Abrí el Diagnóstico desde la app de escritorio.'
      );
    }
    return fn(comando, argumentos || {});
  }

  // Sin app de escritorio no hay nada que hacer: la página sigue funcionando
  // como siempre en un navegador común.
  if (!buscarInvoke()) {
    return;
  }
  window.__DIAGNOSTICO_ES_APP = true;

  var fetchDelNavegador = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;

  function vaPorLaApp(direccion) {
    var u;
    try {
      u = new URL(direccion, window.location.href);
    } catch (e) {
      return false;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return false;
    }
    // El IPC de Tauri viaja por http://ipc.localhost. Si lo interceptamos, el
    // invoke se reenvía a sí mismo y la app se queda sin puente.
    if (u.hostname === 'ipc.localhost') {
      return false;
    }
    // Los archivos propios de la app se leen como siempre.
    return u.host !== window.location.host;
  }

  function armarCabeceras(entrada, opciones) {
    var h = new Headers();
    if (typeof Request !== 'undefined' && entrada instanceof Request && entrada.headers) {
      entrada.headers.forEach(function (valor, nombre) {
        h.set(nombre, valor);
      });
    }
    if (opciones && opciones.headers) {
      new Headers(opciones.headers).forEach(function (valor, nombre) {
        h.set(nombre, valor);
      });
    }
    var salida = [];
    h.forEach(function (valor, nombre) {
      salida.push([nombre, valor]);
    });
    return salida;
  }

  async function armarCuerpo(entrada, opciones) {
    if (opciones && opciones.body != null) {
      var cuerpo = opciones.body;
      if (typeof cuerpo === 'string') {
        return cuerpo;
      }
      if (typeof URLSearchParams !== 'undefined' && cuerpo instanceof URLSearchParams) {
        return cuerpo.toString();
      }
      throw new Error('El cuerpo de la solicitud tiene que ser texto, por ejemplo JSON.stringify(datos).');
    }
    if (typeof Request !== 'undefined' && entrada instanceof Request) {
      var texto = await entrada.clone().text();
      return texto === '' ? null : texto;
    }
    return null;
  }

  function esperarConSenal(pendiente, senal) {
    if (!senal) {
      return pendiente;
    }
    // Si la app cancela (por ejemplo por tiempo de espera), la promesa se corta
    // aunque la llamada nativa siga viajando.
    pendiente.catch(function () {});
    return Promise.race([
      pendiente,
      new Promise(function (_, rechazar) {
        if (senal.aborted) {
          rechazar(new DOMException('La solicitud se canceló.', 'AbortError'));
          return;
        }
        senal.addEventListener(
          'abort',
          function () {
            rechazar(new DOMException('La solicitud se canceló.', 'AbortError'));
          },
          { once: true }
        );
      }),
    ]);
  }

  async function pedirALaApp(direccion, entrada, opciones) {
    opciones = opciones || {};

    if (opciones.signal && opciones.signal.aborted) {
      throw new DOMException('La solicitud se canceló.', 'AbortError');
    }

    var esRequest = typeof Request !== 'undefined' && entrada instanceof Request;
    var metodo = String((opciones.method || (esRequest ? entrada.method : 'GET') || 'GET')).toUpperCase();
    var cabeceras = armarCabeceras(entrada, opciones);
    var cuerpo = await armarCuerpo(entrada, opciones);

    var respuesta;
    try {
      respuesta = await esperarConSenal(
        invocar('http_request', {
          req: { method: metodo, url: direccion, headers: cabeceras, body: cuerpo },
        }),
        opciones.signal
      );
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw error;
      }
      var mensaje =
        typeof error === 'string' ? error : error && error.message ? error.message : String(error);
      throw new Error(mensaje);
    }

    var cabecerasRespuesta = new Headers();
    (respuesta.headers || []).forEach(function (par) {
      try {
        cabecerasRespuesta.append(par[0], par[1]);
      } catch (e) {
        // Algunos encabezados del proveedor no se pueden reconstruir acá.
      }
    });

    var sinCuerpo = respuesta.status === 204 || respuesta.status === 205 || respuesta.status === 304;
    return new Response(sinCuerpo ? null : respuesta.body, {
      status: respuesta.status,
      headers: cabecerasRespuesta,
    });
  }

  window.fetch = function (entrada, opciones) {
    var direccion =
      typeof Request !== 'undefined' && entrada instanceof Request ? entrada.url : String(entrada);

    if (!vaPorLaApp(direccion)) {
      if (!fetchDelNavegador) {
        return Promise.reject(new Error('fetch no está disponible.'));
      }
      return fetchDelNavegador(entrada, opciones);
    }

    return pedirALaApp(direccion, entrada, opciones);
  };

  // Bytes a base64, en trozos para no desbordar la pila de llamadas.
  function aBase64(bytes) {
    var trozos = [];
    var paso = 0x8000;
    for (var i = 0; i < bytes.length; i += paso) {
      trozos.push(String.fromCharCode.apply(null, bytes.subarray(i, i + paso)));
    }
    return btoa(trozos.join(''));
  }

  // Guarda un archivo con el diálogo nativo. Devuelve la ruta elegida, o null
  // si la persona canceló.
  function guardarBytes(nombre, bytes) {
    if (!bytes || typeof bytes.length !== 'number') {
      return Promise.reject(new Error('El archivo llegó vacío.'));
    }
    return invocar('guardar_archivo', {
      nombre: String(nombre),
      base64: aBase64(bytes),
    });
  }

  // Abre un enlace en el navegador del sistema, no en la ventana de la app.
  function abrirEnlace(url) {
    return invocar('abrir_enlace', { url: String(url) });
  }

  // Para cuando la app quiera habilitar el proveedor propio ("Otro").
  window.diagnostico = {
    hayApp: true,
    permitirDestino: function (host, puerto) {
      return invocar('permitir_destino', { host: String(host), puerto: puerto == null ? null : Number(puerto) });
    },
    destinosPermitidos: function () {
      return invocar('destinos_permitidos', {});
    },
    guardarBytes: guardarBytes,
    abrirEnlace: abrirEnlace,
    // La clave de API vive en el Administrador de credenciales de Windows, no
    // en el almacenamiento del webview: así no queda en texto plano en disco.
    guardarClave: function (clave) {
      return invocar('guardar_clave', { clave: String(clave == null ? '' : clave) });
    },
    leerClave: function () {
      return invocar('leer_clave', {});
    },
    // Abre la guía de uso, que viaja dentro del instalador.
    abrirGuia: function () {
      return invocar('abrir_guia', {});
    },
  };
})();
