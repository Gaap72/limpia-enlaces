// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Generación de reglas dinámicas de Declarative Net Request (DNR) y validación
 * de configuración para Limpia Enlaces.
 *
 * ¿Por qué usar Declarative Net Request (DNR) en lugar de interceptar con JS?
 * 1. Privacidad: el navegador aplica las transformaciones de forma nativa sin
 *    que el código JavaScript de la extensión necesite leer ni registrar las
 *    URLs que visita el usuario.
 * 2. Rendimiento: las reglas se evalúan en la pila de red nativa de Chromium
 *    sin despertar el service worker en cada navegación ni bloquear la carga.
 * 3. Seguridad: al no inyectar scripts en las páginas web, se reduce al mínimo
 *    la superficie de ataque y el consumo de memoria.
 */

import {
  PARAMETROS_POR_DOMINIO,
  PARAMETROS_RASTREO,
  coincideDominio,
  normalizarDominio,
} from './limpiador.js';

export const VERSION_CONFIGURACION = 1;
export const MAX_REGLAS_DINAMICAS = 5000;
export const MAX_PARAMETROS_PROPIOS = 500;
export const MAX_LISTA_BLANCA = 500;
export const MAX_LONGITUD_PARAMETRO = 128;
export const MAX_LONGITUD_DOMINIO = 253;

/**
 * Códigos de error devueltos al validar configuración importada.
 * Coinciden con las claves de traducción en `_locales/{es,en}/messages.json`.
 */
export const CODIGOS_ERROR_CONFIG = Object.freeze({
  JSON_VACIO: 'errorJsonVacio',
  JSON_INVALIDO: 'errorJsonInvalido',
  CONFIG_NO_OBJETO: 'errorConfigNoObjeto',
  VERSION_NO_SOPORTADA: 'errorVersionNoSoportada',
  CAMPO_LIMPIEZA_INVALIDO: 'errorCampoLimpiezaInvalido',
  CAMPO_REDIRECCIONES_INVALIDO: 'errorCampoRedireccionesInvalido',
  CAMPO_PARAMETROS_NO_LISTA: 'errorCampoParametrosNoLista',
  DEMASIADOS_PARAMETROS: 'errorDemasiadosParametros',
  PARAMETRO_INVALIDO: 'errorParametroInvalidoImportar',
  CAMPO_LISTA_BLANCA_NO_LISTA: 'errorCampoListaBlancaNoLista',
  DEMASIADOS_DOMINIOS: 'errorDemasiadosDominios',
  DOMINIO_INVALIDO: 'errorDominioInvalidoImportar',
});

/**
 * Configuración inicial de la extensión.
 */
export const CONFIGURACION_POR_DEFECTO = Object.freeze({
  limpiezaAutomatica: true,
  desenvolverRedirecciones: true,
  parametrosPropios: Object.freeze([]),
  listaBlanca: Object.freeze([]),
});

const PATRON_PARAMETRO = /^[A-Za-z0-9._~-]+$/;
const PATRON_HOST_VALIDO =
  /^(?:localhost|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;

/**
 * Valida y normaliza un nombre de parámetro personalizado.
 *
 * @param {unknown} entrada
 * @returns {string | null}
 */
export function normalizarParametro(entrada) {
  if (typeof entrada !== 'string') {
    return null;
  }
  const limpio = entrada.trim();
  if (!limpio || limpio.length > MAX_LONGITUD_PARAMETRO) {
    return null;
  }
  if (!PATRON_PARAMETRO.test(limpio)) {
    return null;
  }
  return limpio;
}

/**
 * Valida y normaliza un dominio para la lista blanca (ASCII/punycode).
 *
 * @param {unknown} entrada
 * @returns {string | null}
 */
export function validarDominio(entrada) {
  const normalizado = normalizarDominio(entrada);
  if (!normalizado || normalizado.length > MAX_LONGITUD_DOMINIO) {
    return null;
  }
  if (!PATRON_HOST_VALIDO.test(normalizado)) {
    return null;
  }
  return normalizado;
}

/**
 * Deduplica una lista de parámetros manteniendo el orden de aparición.
 * En DNR `removeParams` distingue mayúsculas/minúsculas; por ello conservamos
 * cada variante exacta y evitamos duplicados idénticos.
 *
 * @param {readonly string[]} lista
 * @returns {string[]}
 */
function deduplicarParametros(lista) {
  const vistos = new Set();
  const resultado = [];
  for (const item of lista) {
    const limpio = normalizarParametro(item);
    if (!limpio) {
      continue;
    }
    if (!vistos.has(limpio)) {
      vistos.add(limpio);
      resultado.push(limpio);
    }
    // Añadimos también la variante en minúsculas si difiere para mayor cobertura en DNR.
    const minus = limpio.toLowerCase();
    if (minus !== limpio && !vistos.has(minus)) {
      vistos.add(minus);
      resultado.push(minus);
    }
  }
  return resultado;
}

/**
 * Deduplica y valida la lista blanca de dominios.
 *
 * @param {readonly string[]} lista
 * @returns {string[]}
 */
function deduplicarDominios(lista) {
  const vistos = new Set();
  const resultado = [];
  for (const item of lista) {
    const dom = validarDominio(item);
    if (dom && !vistos.has(dom)) {
      vistos.add(dom);
      resultado.push(dom);
    }
  }
  return resultado;
}

/**
 * Genera el conjunto de reglas dinámicas compatibles con
 * `chrome.declarativeNetRequest.updateDynamicRules`.
 *
 * - Regla 1 (prioridad 1): elimina los parámetros globales + propios en toda
 *   navegación principal HTTP/HTTPS, respetando `excludedRequestDomains`.
 * - Reglas 2..N (prioridad 2): reglas específicas por dominio (como `si` en
 *   YouTube y Spotify) que combinan parámetros globales + específicos para
 *   limpiar la URL en una sola redirección sin saltos dobles.
 *
 * @param {{
 *   limpiezaAutomatica?: boolean,
 *   parametrosPropios?: readonly string[],
 *   listaBlanca?: readonly string[],
 * }} [configuracion]
 * @returns {Array<object>}
 */
export function generarReglasDnr(configuracion = CONFIGURACION_POR_DEFECTO) {
  const config =
    configuracion && typeof configuracion === 'object'
      ? { ...CONFIGURACION_POR_DEFECTO, ...configuracion }
      : CONFIGURACION_POR_DEFECTO;

  if (!config.limpiezaAutomatica) {
    return [];
  }

  const parametrosGlobales = deduplicarParametros([
    ...PARAMETROS_RASTREO,
    ...(Array.isArray(config.parametrosPropios) ? config.parametrosPropios : []),
  ]);

  const dominiosExcluidos = deduplicarDominios(
    Array.isArray(config.listaBlanca) ? config.listaBlanca : [],
  );

  const reglas = [];
  let siguienteId = 1;

  if (parametrosGlobales.length > 0) {
    const condicionGlobal = {
      urlFilter: '?',
      resourceTypes: ['main_frame'],
    };

    if (dominiosExcluidos.length > 0) {
      condicionGlobal.excludedRequestDomains = [...dominiosExcluidos];
    }

    reglas.push({
      id: siguienteId,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: {
          transform: {
            queryTransform: {
              removeParams: parametrosGlobales,
            },
          },
        },
      },
      condition: condicionGlobal,
    });
    siguienteId += 1;
  }

  for (const grupoDominio of PARAMETROS_POR_DOMINIO) {
    // Excluimos dominios completos que ya estén en la lista blanca.
    const dominiosActivos = grupoDominio.dominios.filter(
      (dom) => !dominiosExcluidos.some((excluido) => coincideDominio(dom, excluido)),
    );

    if (dominiosActivos.length === 0) {
      continue;
    }

    const parametrosCombinados = deduplicarParametros([
      ...parametrosGlobales,
      ...grupoDominio.parametros,
    ]);

    const condicionDominio = {
      urlFilter: '?',
      requestDomains: dominiosActivos,
      resourceTypes: ['main_frame'],
    };

    // Si algún subdominio está en la lista blanca (p. ej. music.youtube.com), lo excluimos.
    const subdominiosExcluidos = dominiosExcluidos.filter((excluido) =>
      dominiosActivos.some((dom) => coincideDominio(excluido, dom)),
    );
    if (subdominiosExcluidos.length > 0) {
      condicionDominio.excludedRequestDomains = subdominiosExcluidos;
    }

    reglas.push({
      id: siguienteId,
      priority: 2,
      action: {
        type: 'redirect',
        redirect: {
          transform: {
            queryTransform: {
              removeParams: parametrosCombinados,
            },
          },
        },
      },
      condition: condicionDominio,
    });
    siguienteId += 1;
  }

  return reglas.slice(0, MAX_REGLAS_DINAMICAS);
}

/**
 * Serializa la configuración actual en un formato JSON versionado para exportar.
 *
 * @param {object} configuracion
 * @returns {{
 *   version: number,
 *   limpiezaAutomatica: boolean,
 *   desenvolverRedirecciones: boolean,
 *   parametrosPropios: string[],
 *   listaBlanca: string[],
 * }}
 */
export function exportarConfiguracion(configuracion = CONFIGURACION_POR_DEFECTO) {
  const config =
    configuracion && typeof configuracion === 'object'
      ? { ...CONFIGURACION_POR_DEFECTO, ...configuracion }
      : CONFIGURACION_POR_DEFECTO;

  const parametrosPropios = [];
  const vistosParam = new Set();
  if (Array.isArray(config.parametrosPropios)) {
    for (const p of config.parametrosPropios) {
      const limpio = normalizarParametro(p);
      if (limpio && !vistosParam.has(limpio.toLowerCase())) {
        vistosParam.add(limpio.toLowerCase());
        parametrosPropios.push(limpio);
      }
    }
  }

  const listaBlanca = deduplicarDominios(
    Array.isArray(config.listaBlanca) ? config.listaBlanca : [],
  );

  return {
    version: VERSION_CONFIGURACION,
    limpiezaAutomatica: Boolean(config.limpiezaAutomatica),
    desenvolverRedirecciones: Boolean(config.desenvolverRedirecciones),
    parametrosPropios,
    listaBlanca,
  };
}

/**
 * Valida una configuración importada (cadena JSON u objeto) antes de guardarla.
 * Devuelve códigos de error traducibles en lugar de textos fijos en un solo idioma.
 *
 * @param {unknown} entrada
 * @returns {
 *   | { valida: true, configuracion: ReturnType<typeof exportarConfiguracion> }
 *   | { valida: false, errores: Array<{ codigo: string, parametros: string[] }> }
 * }
 */
export function validarConfiguracionImportada(entrada) {
  let datos = entrada;

  if (typeof entrada === 'string') {
    if (!entrada.trim()) {
      return {
        valida: false,
        errores: [{ codigo: CODIGOS_ERROR_CONFIG.JSON_VACIO, parametros: [] }],
      };
    }
    try {
      datos = JSON.parse(entrada);
    } catch {
      return {
        valida: false,
        errores: [{ codigo: CODIGOS_ERROR_CONFIG.JSON_INVALIDO, parametros: [] }],
      };
    }
  }

  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    return {
      valida: false,
      errores: [{ codigo: CODIGOS_ERROR_CONFIG.CONFIG_NO_OBJETO, parametros: [] }],
    };
  }

  const errores = [];

  if (datos.version !== undefined) {
    if (!Number.isInteger(datos.version) || datos.version !== VERSION_CONFIGURACION) {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.VERSION_NO_SOPORTADA,
        parametros: [String(VERSION_CONFIGURACION)],
      });
    }
  }

  let limpiezaAutomatica = CONFIGURACION_POR_DEFECTO.limpiezaAutomatica;
  if (datos.limpiezaAutomatica !== undefined) {
    if (typeof datos.limpiezaAutomatica !== 'boolean') {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.CAMPO_LIMPIEZA_INVALIDO,
        parametros: [],
      });
    } else {
      limpiezaAutomatica = datos.limpiezaAutomatica;
    }
  }

  let desenvolverRedirecciones = CONFIGURACION_POR_DEFECTO.desenvolverRedirecciones;
  if (datos.desenvolverRedirecciones !== undefined) {
    if (typeof datos.desenvolverRedirecciones !== 'boolean') {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.CAMPO_REDIRECCIONES_INVALIDO,
        parametros: [],
      });
    } else {
      desenvolverRedirecciones = datos.desenvolverRedirecciones;
    }
  }

  const parametrosPropios = [];
  if (datos.parametrosPropios !== undefined) {
    if (!Array.isArray(datos.parametrosPropios)) {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.CAMPO_PARAMETROS_NO_LISTA,
        parametros: [],
      });
    } else if (datos.parametrosPropios.length > MAX_PARAMETROS_PROPIOS) {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.DEMASIADOS_PARAMETROS,
        parametros: [String(MAX_PARAMETROS_PROPIOS)],
      });
    } else {
      const vistos = new Set();
      for (const item of datos.parametrosPropios) {
        const valido = normalizarParametro(item);
        if (!valido) {
          errores.push({
            codigo: CODIGOS_ERROR_CONFIG.PARAMETRO_INVALIDO,
            parametros: [String(item)],
          });
          continue;
        }
        const clave = valido.toLowerCase();
        if (!vistos.has(clave)) {
          vistos.add(clave);
          parametrosPropios.push(valido);
        }
      }
    }
  }

  const listaBlanca = [];
  if (datos.listaBlanca !== undefined) {
    if (!Array.isArray(datos.listaBlanca)) {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.CAMPO_LISTA_BLANCA_NO_LISTA,
        parametros: [],
      });
    } else if (datos.listaBlanca.length > MAX_LISTA_BLANCA) {
      errores.push({
        codigo: CODIGOS_ERROR_CONFIG.DEMASIADOS_DOMINIOS,
        parametros: [String(MAX_LISTA_BLANCA)],
      });
    } else {
      const vistos = new Set();
      for (const item of datos.listaBlanca) {
        const dominio = validarDominio(item);
        if (!dominio) {
          errores.push({
            codigo: CODIGOS_ERROR_CONFIG.DOMINIO_INVALIDO,
            parametros: [String(item)],
          });
          continue;
        }
        if (!vistos.has(dominio)) {
          vistos.add(dominio);
          listaBlanca.push(dominio);
        }
      }
    }
  }

  if (errores.length > 0) {
    return { valida: false, errores };
  }

  return {
    valida: true,
    configuracion: {
      version: VERSION_CONFIGURACION,
      limpiezaAutomatica,
      desenvolverRedirecciones,
      parametrosPropios,
      listaBlanca,
    },
  };
}
