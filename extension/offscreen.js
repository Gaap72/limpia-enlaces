// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Documento offscreen temporal usado únicamente para copiar al portapapeles
 * desde el menú contextual en Manifest V3.
 */

/**
 * Copia texto al portapapeles usando el textarea auxiliar (patrón oficial de
 * Chrome MV3 para documentos offscreen sin foco) y navigator.clipboard como respaldo.
 *
 * @param {string} texto
 * @param {Document} [doc]
 * @param {Navigator} [nav]
 * @returns {Promise<boolean>}
 */
export async function copiarTextoOffscreen(
  texto,
  doc = globalThis.document,
  nav = globalThis.navigator,
) {
  if (typeof texto !== 'string') {
    return false;
  }

  const area = doc?.getElementById('area-copia');
  if (area && typeof area.select === 'function' && typeof doc?.execCommand === 'function') {
    area.value = texto;
    if (typeof area.focus === 'function') {
      area.focus();
    }
    area.select();
    try {
      if (doc.execCommand('copy')) {
        return true;
      }
    } catch {
      // Continuamos con la API asíncrona del portapapeles.
    }
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    await nav.clipboard.writeText(texto);
    return true;
  }

  return false;
}

export function inicializarOffscreen(
  apiChrome = globalThis.chrome,
  doc = globalThis.document,
  nav = globalThis.navigator,
) {
  const manejarMensaje = (mensaje, _remitente, responder) => {
    if (!mensaje || mensaje.destino !== 'offscreen' || mensaje.tipo !== 'COPIAR_PORTAPAPELES') {
      return false;
    }

    copiarTextoOffscreen(mensaje.texto, doc, nav)
      .then((ok) => responder({ ok }))
      .catch(() => responder({ ok: false }));

    return true;
  };

  apiChrome.runtime.onMessage.addListener(manejarMensaje);
  return { manejarMensaje };
}

if (typeof globalThis.chrome !== 'undefined' && globalThis.chrome?.runtime?.onMessage) {
  inicializarOffscreen(globalThis.chrome, globalThis.document, globalThis.navigator);
}
