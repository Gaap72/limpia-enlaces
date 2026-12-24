// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Lógica del popup de Limpia Enlaces.
 */

import { analizarUrl } from './limpiador.js';
import { CONFIGURACION_POR_DEFECTO } from './reglas.js';

const CLAVE_CONTADOR = 'contadorLimpiados';

/**
 * Inicializa la interfaz del popup con dependencias inyectables para pruebas.
 *
 * @param {{
 *   doc?: Document,
 *   apiChrome?: typeof chrome,
 *   nav?: Navigator,
 * }} [entorno]
 */
export function inicializarPopup({
  doc = globalThis.document,
  apiChrome = globalThis.chrome,
  nav = globalThis.navigator,
} = {}) {
  const interruptorAuto = doc.getElementById('interruptor-auto');
  const insigniaEstado = doc.getElementById('insignia-estado');
  const valorContador = doc.getElementById('valor-contador');
  const btnLimpiarPestana = doc.getElementById('btn-limpiar-pestana');
  const btnOpciones = doc.getElementById('btn-opciones');
  const mensajeEstado = doc.getElementById('mensaje-estado');

  function t(clave, sustituciones) {
    const texto = apiChrome.i18n.getMessage(clave, sustituciones);
    return texto || clave;
  }

  function aplicarTraducciones() {
    doc.documentElement.lang = apiChrome.i18n.getUILanguage().startsWith('en') ? 'en' : 'es';
    for (const elemento of doc.querySelectorAll('[data-i18n]')) {
      const clave = elemento.getAttribute('data-i18n');
      const traduccion = apiChrome.i18n.getMessage(clave);
      if (traduccion) {
        elemento.textContent = traduccion;
      }
    }
    for (const elemento of doc.querySelectorAll('[data-i18n-aria-label]')) {
      const clave = elemento.getAttribute('data-i18n-aria-label');
      const traduccion = apiChrome.i18n.getMessage(clave);
      if (traduccion) {
        elemento.setAttribute('aria-label', traduccion);
      }
    }
  }

  function actualizarInsignia(activa) {
    insigniaEstado.textContent = activa ? t('estadoActiva') : t('estadoPausada');
    insigniaEstado.classList.toggle('activa', activa);
    insigniaEstado.classList.toggle('pausada', !activa);
  }

  function mostrarMensaje(texto, tipo = 'ok') {
    mensajeEstado.textContent = texto;
    mensajeEstado.className = `mensaje-estado ${tipo}`;
    mensajeEstado.hidden = false;
  }

  async function leerConfiguracion() {
    return apiChrome.storage.local.get({
      limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
      desenvolverRedirecciones: CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones,
      parametrosPropios: [...CONFIGURACION_POR_DEFECTO.parametrosPropios],
      listaBlanca: [...CONFIGURACION_POR_DEFECTO.listaBlanca],
    });
  }

  async function cargarEstadoInicial() {
    const almacenado = await apiChrome.storage.local.get({
      limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
      [CLAVE_CONTADOR]: 0,
    });

    const activa = Boolean(almacenado.limpiezaAutomatica);
    interruptorAuto.checked = activa;
    actualizarInsignia(activa);

    const cuenta = Number.isFinite(almacenado[CLAVE_CONTADOR]) ? almacenado[CLAVE_CONTADOR] : 0;
    valorContador.textContent = String(cuenta);
  }

  async function copiarTexto(texto) {
    if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(texto);
      return;
    }
    const area = doc.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    area.select();
    doc.execCommand('copy');
    area.remove();
  }

  async function manejarCambioInterruptor() {
    const activa = Boolean(interruptorAuto.checked);
    try {
      await apiChrome.storage.local.set({ limpiezaAutomatica: activa });
    } catch {
      interruptorAuto.checked = !activa;
      actualizarInsignia(!activa);
      mostrarMensaje(t('popupMensajeErrorReglas'), 'error');
      return;
    }

    actualizarInsignia(activa);

    try {
      const respuesta = await apiChrome.runtime.sendMessage({ tipo: 'ACTUALIZAR_REGLAS' });
      if (!respuesta || !respuesta.ok) {
        mostrarMensaje(t('popupMensajeErrorReglas'), 'error');
      }
    } catch {
      mostrarMensaje(t('popupMensajeErrorReglas'), 'error');
    }
  }

  async function manejarLimpiarPestana() {
    try {
      const [pestana] = await apiChrome.tabs.query({ active: true, currentWindow: true });
      if (!pestana || typeof pestana.url !== 'string') {
        mostrarMensaje(t('popupMensajeError'), 'error');
        return;
      }

      const config = await leerConfiguracion();
      const analisis = analizarUrl(pestana.url, {
        parametrosExtra: config.parametrosPropios,
        listaBlanca: config.listaBlanca,
        desenvolverRedirecciones: config.desenvolverRedirecciones,
      });

      if (!analisis.protocoloSoportado) {
        mostrarMensaje(t('popupMensajeNoHttp'), 'aviso');
        return;
      }

      await copiarTexto(analisis.url);

      if (analisis.url !== pestana.url) {
        const { [CLAVE_CONTADOR]: actual = 0 } = await apiChrome.storage.local.get({
          [CLAVE_CONTADOR]: 0,
        });
        const siguiente = (Number.isFinite(actual) ? actual : 0) + 1;
        await apiChrome.storage.local.set({ [CLAVE_CONTADOR]: siguiente });
        valorContador.textContent = String(siguiente);
      }

      if (analisis.quitados.length === 1) {
        mostrarMensaje(t('popupMensajeCopiadoUnParam'), 'ok');
      } else if (analisis.quitados.length > 1) {
        mostrarMensaje(t('popupMensajeCopiadoLimpio', [String(analisis.quitados.length)]), 'ok');
      } else if (analisis.redireccionDesenvuelta) {
        mostrarMensaje(t('popupMensajeCopiadoRedireccion'), 'ok');
      } else if (analisis.dominioEnListaBlanca) {
        mostrarMensaje(t('popupMensajeListaBlanca'), 'aviso');
      } else {
        mostrarMensaje(t('popupMensajeYaLimpio'), 'ok');
      }
    } catch {
      mostrarMensaje(t('popupMensajeError'), 'error');
    }
  }

  interruptorAuto.addEventListener('change', manejarCambioInterruptor);
  btnLimpiarPestana.addEventListener('click', manejarLimpiarPestana);
  btnOpciones.addEventListener('click', () => {
    apiChrome.runtime.openOptionsPage();
  });

  if (apiChrome.storage?.onChanged) {
    apiChrome.storage.onChanged.addListener((cambios, area) => {
      if (area !== 'local') {
        return;
      }
      if (cambios[CLAVE_CONTADOR]) {
        valorContador.textContent = String(cambios[CLAVE_CONTADOR].newValue ?? 0);
      }
      if (cambios.limpiezaAutomatica) {
        const activa = Boolean(cambios.limpiezaAutomatica.newValue);
        interruptorAuto.checked = activa;
        actualizarInsignia(activa);
      }
    });
  }

  aplicarTraducciones();
  const cargaInicial = cargarEstadoInicial();

  return {
    cargaInicial,
    manejarCambioInterruptor,
    manejarLimpiarPestana,
  };
}

if (
  typeof globalThis.document !== 'undefined' &&
  typeof globalThis.chrome !== 'undefined' &&
  globalThis.chrome?.storage
) {
  inicializarPopup();
}
