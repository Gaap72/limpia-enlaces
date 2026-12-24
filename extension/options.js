// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Lógica de la página de opciones de Limpia Enlaces.
 */

import { PARAMETROS_POR_DOMINIO, PARAMETROS_RASTREO } from './limpiador.js';
import {
  CONFIGURACION_POR_DEFECTO,
  MAX_LISTA_BLANCA,
  MAX_PARAMETROS_PROPIOS,
  exportarConfiguracion,
  normalizarParametro,
  validarConfiguracionImportada,
  validarDominio,
} from './reglas.js';

/**
 * Inicializa la página de opciones con dependencias inyectables para pruebas.
 *
 * @param {{
 *   doc?: Document,
 *   apiChrome?: typeof chrome,
 *   urlApi?: typeof URL,
 *   duracionAvisoMs?: number,
 * }} [entorno]
 */
export function inicializarOpciones({
  doc = globalThis.document,
  apiChrome = globalThis.chrome,
  urlApi = globalThis.URL,
  duracionAvisoMs = 4500,
} = {}) {
  const chkAuto = doc.getElementById('chk-auto');
  const chkRedirecciones = doc.getElementById('chk-redirecciones');
  const formParametro = doc.getElementById('form-parametro');
  const inputParametro = doc.getElementById('input-parametro');
  const listaParametros = doc.getElementById('lista-parametros');
  const vacioParametros = doc.getElementById('vacio-parametros');
  const contenedorIntegrados = doc.getElementById('contenedor-integrados');
  const formDominio = doc.getElementById('form-dominio');
  const inputDominio = doc.getElementById('input-dominio');
  const listaDominios = doc.getElementById('lista-dominios');
  const vacioDominios = doc.getElementById('vacio-dominios');
  const btnExportar = doc.getElementById('btn-exportar');
  const btnImportar = doc.getElementById('btn-importar');
  const inputImportar = doc.getElementById('input-importar');
  const btnRestaurar = doc.getElementById('btn-restaurar');
  const confirmacionRestaurar = doc.getElementById('confirmacion-restaurar');
  const btnConfirmarRestaurar = doc.getElementById('btn-confirmar-restaurar');
  const btnCancelarRestaurar = doc.getElementById('btn-cancelar-restaurar');
  const aviso = doc.getElementById('aviso');

  let estadoActual = {
    limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
    desenvolverRedirecciones: CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones,
    parametrosPropios: [],
    listaBlanca: [],
  };

  let temporizadorAviso = null;

  function t(clave, sustituciones) {
    return apiChrome.i18n.getMessage(clave, sustituciones) || clave;
  }

  function aplicarTraducciones() {
    doc.documentElement.lang = apiChrome.i18n.getUILanguage().startsWith('en') ? 'en' : 'es';
    for (const el of doc.querySelectorAll('[data-i18n]')) {
      const traduccion = apiChrome.i18n.getMessage(el.getAttribute('data-i18n'));
      if (traduccion) {
        el.textContent = traduccion;
      }
    }
    for (const el of doc.querySelectorAll('[data-i18n-placeholder]')) {
      const traduccion = apiChrome.i18n.getMessage(el.getAttribute('data-i18n-placeholder'));
      if (traduccion) {
        el.setAttribute('placeholder', traduccion);
      }
    }
  }

  function mostrarAviso(texto, tipo = 'ok') {
    if (temporizadorAviso) {
      clearTimeout(temporizadorAviso);
      temporizadorAviso = null;
    }
    aviso.textContent = texto;
    aviso.className = `aviso ${tipo}`;
    aviso.hidden = false;
    if (duracionAvisoMs > 0) {
      temporizadorAviso = setTimeout(() => {
        aviso.hidden = true;
        temporizadorAviso = null;
      }, duracionAvisoMs);
    }
  }

  function renderizarLista(ul, mensajeVacio, elementos, alEliminar) {
    ul.textContent = '';
    mensajeVacio.hidden = elementos.length > 0;

    for (const valor of elementos) {
      const li = doc.createElement('li');
      li.className = 'etiqueta-item';

      const span = doc.createElement('span');
      span.textContent = valor;

      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-quitar';
      btn.textContent = '×';
      btn.setAttribute('aria-label', `${t('opcionesEliminarElemento')} ${valor}`);
      btn.addEventListener('click', () => alEliminar(valor));

      li.append(span, btn);
      ul.appendChild(li);
    }
  }

  function renderizarIntegrados() {
    contenedorIntegrados.textContent = '';
    for (const param of PARAMETROS_RASTREO) {
      const chip = doc.createElement('span');
      chip.className = 'chip-integrado';
      chip.textContent = param;
      contenedorIntegrados.appendChild(chip);
    }
    for (const grupo of PARAMETROS_POR_DOMINIO) {
      for (const param of grupo.parametros) {
        const chip = doc.createElement('span');
        chip.className = 'chip-integrado';
        chip.textContent = `${param} (${grupo.dominios.join(', ')})`;
        contenedorIntegrados.appendChild(chip);
      }
    }
  }

  function renderizarTodo() {
    chkAuto.checked = Boolean(estadoActual.limpiezaAutomatica);
    chkRedirecciones.checked = Boolean(estadoActual.desenvolverRedirecciones);

    renderizarLista(
      listaParametros,
      vacioParametros,
      estadoActual.parametrosPropios,
      async (valor) => {
        await guardarEstado({
          ...estadoActual,
          parametrosPropios: estadoActual.parametrosPropios.filter((p) => p !== valor),
        });
      },
    );

    renderizarLista(listaDominios, vacioDominios, estadoActual.listaBlanca, async (valor) => {
      await guardarEstado({
        ...estadoActual,
        listaBlanca: estadoActual.listaBlanca.filter((d) => d !== valor),
      });
    });
  }

  /**
   * Guarda un nuevo estado en `chrome.storage.local` y sincroniza las reglas DNR.
   * No modifica `estadoActual` hasta que el guardado en almacenamiento tiene éxito.
   */
  async function guardarEstado(nuevoEstado, mensajePersonalizado) {
    const datosAGuardar = {
      limpiezaAutomatica: Boolean(nuevoEstado.limpiezaAutomatica),
      desenvolverRedirecciones: Boolean(nuevoEstado.desenvolverRedirecciones),
      parametrosPropios: [...nuevoEstado.parametrosPropios],
      listaBlanca: [...nuevoEstado.listaBlanca],
    };

    try {
      await apiChrome.storage.local.set(datosAGuardar);
    } catch {
      renderizarTodo();
      mostrarAviso(t('opcionesErrorGuardar'), 'error');
      return { guardado: false, reglasActualizadas: false };
    }

    estadoActual = datosAGuardar;
    renderizarTodo();

    try {
      const respuesta = await apiChrome.runtime.sendMessage({ tipo: 'ACTUALIZAR_REGLAS' });
      if (!respuesta || !respuesta.ok) {
        mostrarAviso(t('opcionesErrorReglas'), 'error');
        return { guardado: true, reglasActualizadas: false };
      }
    } catch {
      mostrarAviso(t('opcionesErrorReglas'), 'error');
      return { guardado: true, reglasActualizadas: false };
    }

    mostrarAviso(mensajePersonalizado || t('opcionesGuardado'), 'ok');
    return { guardado: true, reglasActualizadas: true };
  }

  async function cargarConfiguracion() {
    const almacenado = await apiChrome.storage.local.get({
      limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
      desenvolverRedirecciones: CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones,
      parametrosPropios: [...CONFIGURACION_POR_DEFECTO.parametrosPropios],
      listaBlanca: [...CONFIGURACION_POR_DEFECTO.listaBlanca],
    });

    estadoActual = {
      limpiezaAutomatica: Boolean(almacenado.limpiezaAutomatica),
      desenvolverRedirecciones: Boolean(almacenado.desenvolverRedirecciones),
      parametrosPropios: Array.isArray(almacenado.parametrosPropios)
        ? [...almacenado.parametrosPropios]
        : [],
      listaBlanca: Array.isArray(almacenado.listaBlanca) ? [...almacenado.listaBlanca] : [],
    };

    renderizarTodo();
  }

  // Si otra vista (por ejemplo el popup) cambia los ajustes, se reflejan aquí para no pisarlos al guardar.
  apiChrome.storage.onChanged?.addListener((cambios, area) => {
    if (area !== 'local') return;
    const claves = ['limpiezaAutomatica', 'desenvolverRedirecciones', 'parametrosPropios', 'listaBlanca'];
    if (!claves.some((clave) => clave in cambios)) return;
    cargarConfiguracion().catch(() => {});
  });

  async function manejarCambioAuto() {
    await guardarEstado({
      ...estadoActual,
      limpiezaAutomatica: Boolean(chkAuto.checked),
    });
  }

  async function manejarCambioRedirecciones() {
    await guardarEstado({
      ...estadoActual,
      desenvolverRedirecciones: Boolean(chkRedirecciones.checked),
    });
  }

  async function manejarAnadirParametro(evento) {
    evento.preventDefault();
    const limpio = normalizarParametro(inputParametro.value);
    if (!limpio) {
      mostrarAviso(t('opcionesParametroInvalido'), 'error');
      return;
    }

    if (estadoActual.parametrosPropios.length >= MAX_PARAMETROS_PROPIOS) {
      mostrarAviso(t('errorDemasiadosParametros', [String(MAX_PARAMETROS_PROPIOS)]), 'error');
      return;
    }

    const yaExiste = estadoActual.parametrosPropios.some(
      (p) => p.toLowerCase() === limpio.toLowerCase(),
    );
    if (yaExiste) {
      mostrarAviso(t('opcionesParametroDuplicado'), 'error');
      return;
    }

    const resultado = await guardarEstado({
      ...estadoActual,
      parametrosPropios: [...estadoActual.parametrosPropios, limpio],
    });
    if (resultado.guardado) {
      inputParametro.value = '';
    }
  }

  async function manejarAnadirDominio(evento) {
    evento.preventDefault();
    const dominio = validarDominio(inputDominio.value);
    if (!dominio) {
      mostrarAviso(t('opcionesDominioInvalido'), 'error');
      return;
    }

    if (estadoActual.listaBlanca.length >= MAX_LISTA_BLANCA) {
      mostrarAviso(t('errorDemasiadosDominios', [String(MAX_LISTA_BLANCA)]), 'error');
      return;
    }

    if (estadoActual.listaBlanca.includes(dominio)) {
      mostrarAviso(t('opcionesDominioDuplicado'), 'error');
      return;
    }

    const resultado = await guardarEstado({
      ...estadoActual,
      listaBlanca: [...estadoActual.listaBlanca, dominio],
    });
    if (resultado.guardado) {
      inputDominio.value = '';
    }
  }

  function manejarExportar() {
    const payload = exportarConfiguracion(estadoActual);
    const contenido = JSON.stringify(payload, null, 2);
    const blob = new Blob([contenido], { type: 'application/json' });
    const urlObjeto = urlApi.createObjectURL(blob);

    const enlace = doc.createElement('a');
    enlace.href = urlObjeto;
    enlace.download = 'limpia-enlaces-config.json';
    doc.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    urlApi.revokeObjectURL(urlObjeto);

    mostrarAviso(t('opcionesExportado'), 'ok');
  }

  async function manejarImportar() {
    const archivo = inputImportar.files?.[0];
    inputImportar.value = '';
    if (!archivo) {
      return;
    }

    let texto;
    try {
      texto = await archivo.text();
    } catch {
      mostrarAviso(t('opcionesErrorLeerArchivo'), 'error');
      return;
    }

    const resultado = validarConfiguracionImportada(texto);
    if (!resultado.valida) {
      const mensajes = resultado.errores.map((error) => t(error.codigo, error.parametros));
      mostrarAviso(mensajes.join(' '), 'error');
      return;
    }

    await guardarEstado(
      {
        limpiezaAutomatica: resultado.configuracion.limpiezaAutomatica,
        desenvolverRedirecciones: resultado.configuracion.desenvolverRedirecciones,
        parametrosPropios: [...resultado.configuracion.parametrosPropios],
        listaBlanca: [...resultado.configuracion.listaBlanca],
      },
      t('opcionesImportado'),
    );
  }

  async function manejarConfirmarRestaurar() {
    confirmacionRestaurar.hidden = true;
    await guardarEstado(
      {
        limpiezaAutomatica: CONFIGURACION_POR_DEFECTO.limpiezaAutomatica,
        desenvolverRedirecciones: CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones,
        parametrosPropios: [],
        listaBlanca: [],
      },
      t('opcionesRestaurado'),
    );
  }

  chkAuto.addEventListener('change', manejarCambioAuto);
  chkRedirecciones.addEventListener('change', manejarCambioRedirecciones);
  formParametro.addEventListener('submit', manejarAnadirParametro);
  formDominio.addEventListener('submit', manejarAnadirDominio);
  btnExportar.addEventListener('click', manejarExportar);
  btnImportar.addEventListener('click', () => {
    inputImportar.click();
  });
  inputImportar.addEventListener('change', manejarImportar);

  btnRestaurar.addEventListener('click', () => {
    confirmacionRestaurar.hidden = false;
  });

  btnCancelarRestaurar.addEventListener('click', () => {
    confirmacionRestaurar.hidden = true;
  });

  btnConfirmarRestaurar.addEventListener('click', manejarConfirmarRestaurar);

  aplicarTraducciones();
  renderizarIntegrados();
  const cargaInicial = cargarConfiguracion();

  return {
    cargaInicial,
    obtenerEstado: () => ({
      ...estadoActual,
      parametrosPropios: [...estadoActual.parametrosPropios],
      listaBlanca: [...estadoActual.listaBlanca],
    }),
    manejarAnadirParametro,
    manejarAnadirDominio,
    manejarImportar,
    manejarConfirmarRestaurar,
    limpiarTemporizadores: () => {
      if (temporizadorAviso) {
        clearTimeout(temporizadorAviso);
        temporizadorAviso = null;
      }
    },
  };
}

if (
  typeof globalThis.document !== 'undefined' &&
  typeof globalThis.chrome !== 'undefined' &&
  globalThis.chrome?.storage
) {
  inicializarOpciones();
}
