// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Service Worker (Manifest V3) de Limpia Enlaces.
 *
 * Responsabilidades:
 * 1. Registrar el menú contextual "Copiar enlace limpio" sobre enlaces.
 * 2. Mantener sincronizadas las reglas dinámicas de Declarative Net Request
 *    (DNR) mediante una única cola secuencial (sin carreras de IDs).
 * 3. Copiar al portapapeles usando un documento offscreen temporal (patrón
 *    recomendado en MV3, ya que los service workers no tienen DOM).
 * 4. Guardar preferencias y contador únicamente en `chrome.storage.local`
 *    (nada sale del dispositivo; nunca se guardan URLs ni historial).
 */

import { limpiarUrl } from './limpiador.js';
import { CONFIGURACION_POR_DEFECTO, generarReglasDnr } from './reglas.js';

export const ID_MENU_COPIAR = 'limpia-enlaces-copiar';
export const RUTA_OFFSCREEN = 'offscreen.html';
export const CLAVE_CONTADOR = 'contadorLimpiados';

/**
 * Crea el controlador del service worker inyectando la API `chrome`
 * para facilitar tanto la ejecución real en MV3 como las pruebas unitarias.
 *
 * @param {typeof chrome} [apiChrome]
 * @param {{ duracionInsigniaMs?: number, duracionErrorMs?: number }} [opciones]
 */
export function crearControladorBackground(
  apiChrome = globalThis.chrome,
  { duracionInsigniaMs = 1800, duracionErrorMs = 2600 } = {},
) {
  let creandoOffscreen = null;
  let temporizadorInsignia = null;
  let colaSincronizacion = Promise.resolve();

  /**
   * Lee la configuración local combinada con los valores por defecto.
   */
  async function leerConfiguracion() {
    return apiChrome.storage.local.get({
      limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
      desenvolverRedirecciones: CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones,
      parametrosPropios: [...CONFIGURACION_POR_DEFECTO.parametrosPropios],
      listaBlanca: [...CONFIGURACION_POR_DEFECTO.listaBlanca],
    });
  }

  /**
   * Aplica las reglas dinámicas de DNR en una cola secuencial.
   *
   * Usar DNR evita interceptar solicitudes en JavaScript: Chromium limpia los
   * parámetros directamente en su motor de red nativo, sin exponer las URLs
   * visitadas al service worker y sin penalizar la carga de páginas.
   * Encadenar las llamadas en `colaSincronizacion` evita colisiones por IDs
   * duplicados si llegan varias solicitudes seguidas.
   */
  function sincronizarReglasDnr() {
    const ejecucion = colaSincronizacion
      .catch(() => {})
      .then(async () => {
        const config = await leerConfiguracion();
        const reglasNuevas = generarReglasDnr(config);
        const reglasActuales = await apiChrome.declarativeNetRequest.getDynamicRules();
        const removeRuleIds = reglasActuales.map((regla) => regla.id);

        await apiChrome.declarativeNetRequest.updateDynamicRules({
          removeRuleIds,
          addRules: reglasNuevas,
        });

        return reglasNuevas.length;
      });

    colaSincronizacion = ejecucion;
    return ejecucion;
  }

  /**
   * Crea o recrea el menú contextual sobre enlaces sin duplicados.
   */
  function registrarMenuContextual() {
    apiChrome.contextMenus.removeAll(() => {
      apiChrome.contextMenus.create({
        id: ID_MENU_COPIAR,
        title: apiChrome.i18n.getMessage('menuCopiarEnlace') || 'Copiar enlace limpio',
        contexts: ['link'],
      });
    });
  }

  /**
   * Incrementa el contador numérico local (nunca se guardan URLs ni historial).
   */
  async function incrementarContador() {
    const { [CLAVE_CONTADOR]: actual = 0 } = await apiChrome.storage.local.get({
      [CLAVE_CONTADOR]: 0,
    });
    const siguiente = Number.isFinite(actual) && actual >= 0 ? actual + 1 : 1;
    await apiChrome.storage.local.set({ [CLAVE_CONTADOR]: siguiente });
  }

  /**
   * Garantiza que exista un documento offscreen listo para escribir en el portapapeles.
   */
  async function asegurarDocumentoOffscreen() {
    const urlOffscreen = apiChrome.runtime.getURL(RUTA_OFFSCREEN);

    if (typeof apiChrome.runtime.getContexts === 'function') {
      const contextos = await apiChrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [urlOffscreen],
      });
      if (contextos.length > 0) {
        return;
      }
    }

    if (creandoOffscreen) {
      await creandoOffscreen;
      return;
    }

    creandoOffscreen = apiChrome.offscreen.createDocument({
      url: RUTA_OFFSCREEN,
      reasons: ['CLIPBOARD'],
      justification: 'Copiar enlace limpio al portapapeles desde el menú contextual.',
    });

    try {
      await creandoOffscreen;
    } finally {
      creandoOffscreen = null;
    }
  }

  /**
   * Copia texto al portapapeles mediante el documento offscreen y lo cierra al terminar.
   */
  async function copiarAlPortapapeles(texto) {
    await asegurarDocumentoOffscreen();
    const respuesta = await apiChrome.runtime.sendMessage({
      destino: 'offscreen',
      tipo: 'COPIAR_PORTAPAPELES',
      texto,
    });

    try {
      await apiChrome.offscreen.closeDocument();
    } catch {
      // Si ya estaba cerrado, no pasa nada.
    }

    if (!respuesta || !respuesta.ok) {
      throw new Error('No se pudo copiar al portapapeles.');
    }
  }

  /**
   * Muestra brevemente una insignia visual (éxito o error) en el icono de la extensión.
   */
  async function mostrarInsignia(texto, color, duracionMs) {
    if (temporizadorInsignia) {
      clearTimeout(temporizadorInsignia);
      temporizadorInsignia = null;
    }
    await apiChrome.action.setBadgeBackgroundColor({ color });
    await apiChrome.action.setBadgeText({ text: texto });
    if (duracionMs > 0) {
      temporizadorInsignia = setTimeout(() => {
        apiChrome.action.setBadgeText({ text: '' }).catch(() => {});
        temporizadorInsignia = null;
      }, duracionMs);
    }
  }

  /**
   * Maneja el clic en «Copiar enlace limpio» desde el menú contextual.
   */
  async function manejarClickMenu(info) {
    if (!info || info.menuItemId !== ID_MENU_COPIAR || !info.linkUrl) {
      return;
    }

    try {
      const config = await leerConfiguracion();
      const resultado = limpiarUrl(info.linkUrl, {
        parametrosExtra: config.parametrosPropios,
        listaBlanca: config.listaBlanca,
        desenvolverRedirecciones: config.desenvolverRedirecciones,
      });

      await copiarAlPortapapeles(resultado.url);

      if (resultado.url !== info.linkUrl) {
        await incrementarContador();
      }

      await mostrarInsignia('✓', '#0f766e', duracionInsigniaMs);
    } catch {
      await mostrarInsignia('!', '#b91c1c', duracionErrorMs).catch(() => {});
    }
  }

  /**
   * Maneja los mensajes internos enviados desde popup u opciones.
   */
  function manejarMensaje(mensaje, _remitente, responder) {
    if (!mensaje || mensaje.destino === 'offscreen') {
      return false;
    }

    if (mensaje.tipo === 'ACTUALIZAR_REGLAS') {
      sincronizarReglasDnr()
        .then((totalReglas) => responder({ ok: true, totalReglas }))
        .catch(() => responder({ ok: false }));
      return true;
    }

    return false;
  }

  /**
   * Registra los listeners del ciclo de vida de la extensión.
   */
  function registrarEventos() {
    apiChrome.runtime.onInstalled.addListener(() => {
      registrarMenuContextual();
      sincronizarReglasDnr().catch(() => {});
    });

    apiChrome.runtime.onStartup.addListener(() => {
      registrarMenuContextual();
      sincronizarReglasDnr().catch(() => {});
    });

    apiChrome.contextMenus.onClicked.addListener(manejarClickMenu);
    apiChrome.runtime.onMessage.addListener(manejarMensaje);
  }

  function limpiarTemporizadores() {
    if (temporizadorInsignia) {
      clearTimeout(temporizadorInsignia);
      temporizadorInsignia = null;
    }
  }

  return {
    leerConfiguracion,
    sincronizarReglasDnr,
    registrarMenuContextual,
    copiarAlPortapapeles,
    manejarClickMenu,
    manejarMensaje,
    registrarEventos,
    limpiarTemporizadores,
  };
}

if (typeof globalThis.chrome !== 'undefined' && globalThis.chrome?.runtime?.onInstalled) {
  crearControladorBackground(globalThis.chrome).registrarEventos();
}
