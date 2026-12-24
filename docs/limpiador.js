// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Módulo puro de limpieza de enlaces para Limpia Enlaces.
 *
 * No depende de ninguna API de Chrome ni del DOM, por lo que se comparte
 * sin cambios entre el service worker, el popup, la página de opciones,
 * la demo web en docs/ y las pruebas unitarias en Node.
 */

/**
 * Catálogo organizado de parámetros de rastreo conocidos.
 * Se usa tanto para la limpieza como para documentar cada grupo en la interfaz.
 */
export const CATALOGO_PARAMETROS = Object.freeze([
  Object.freeze({
    categoria: 'utm',
    parametros: Object.freeze([
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'utm_id',
      'utm_source_platform',
      'utm_creative_format',
      'utm_marketing_tactic',
      'utm_name',
      'utm_cid',
      'utm_reader',
    ]),
  }),
  Object.freeze({
    categoria: 'publicidad',
    parametros: Object.freeze([
      'fbclid',
      'gclid',
      'gclsrc',
      'dclid',
      'gbraid',
      'wbraid',
      'msclkid',
      'yclid',
      'twclid',
      'ttclid',
      'li_fat_id',
      'sclid',
      'ScCid',
      'igshid',
      'igsh',
    ]),
  }),
  Object.freeze({
    categoria: 'correo',
    parametros: Object.freeze([
      'mc_cid',
      'mc_eid',
      '_hsenc',
      '_hsmi',
      'hsCtaTracking',
      'mkt_tok',
      'vero_id',
      'vero_conv',
      'oly_enc_id',
      'oly_anon_id',
      'rb_clickid',
      'wickedid',
      '_openstat',
    ]),
  }),
  Object.freeze({
    categoria: 'social',
    parametros: Object.freeze([
      'ref_src',
      'ref_url',
      'fb_action_ids',
      'fb_action_types',
      'fb_source',
      's_cid',
    ]),
  }),
]);

/**
 * Lista plana de todos los parámetros globales de rastreo.
 */
export const PARAMETROS_RASTREO = Object.freeze(
  CATALOGO_PARAMETROS.flatMap((grupo) => grupo.parametros),
);

/**
 * Parámetros de rastreo que solo deben eliminarse en dominios específicos
 * para evitar falsos positivos en otros sitios.
 */
export const PARAMETROS_POR_DOMINIO = Object.freeze([
  Object.freeze({
    id: 'si-multimedia',
    dominios: Object.freeze(['youtube.com', 'youtu.be', 'spotify.com']),
    parametros: Object.freeze(['si']),
  }),
]);

/**
 * Reglas para desenvolver redirecciones conocidas y obtener el destino real.
 * Solo se desenvuelven si el destino final tiene protocolo http: o https:.
 */
export const REDIRECCIONES_CONOCIDAS = Object.freeze([
  Object.freeze({
    nombre: 'google',
    coincideHost: (host) => /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/i.test(host),
    ruta: '/url',
    parametrosDestino: Object.freeze(['q', 'url']),
  }),
  Object.freeze({
    nombre: 'facebook',
    coincideHost: (host) => /^(?:l|lm|m)\.facebook\.com$/i.test(host),
    ruta: '/l.php',
    parametrosDestino: Object.freeze(['u']),
  }),
  Object.freeze({
    nombre: 'instagram',
    coincideHost: (host) => /^l\.instagram\.com$/i.test(host),
    ruta: '/',
    parametrosDestino: Object.freeze(['u']),
  }),
  Object.freeze({
    nombre: 'youtube',
    coincideHost: (host) => /^(?:www\.|m\.)?youtube\.com$/i.test(host),
    ruta: '/redirect',
    parametrosDestino: Object.freeze(['q']),
  }),
  Object.freeze({
    nombre: 'linkedin',
    coincideHost: (host) => /^(?:www\.)?linkedin\.com$/i.test(host),
    ruta: '/redir/redirect',
    parametrosDestino: Object.freeze(['url']),
  }),
]);

const MAX_SALTOS_REDIRECCION = 3;
const PROTOCOLOS_SOPORTADOS = new Set(['http:', 'https:']);

/**
 * Decodifica un componente de consulta sin lanzar excepciones ante secuencias
 * porcentuales mal formadas.
 *
 * @param {string} valor
 * @returns {string}
 */
function decodificarSeguro(valor) {
  if (!valor.includes('%') && !valor.includes('+')) {
    return valor;
  }
  const conEspacios = valor.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(conEspacios);
  } catch {
    return valor;
  }
}

/**
 * Normaliza una entrada de dominio (acepta dominios simples, comodines `*.` o URLs)
 * a su forma ASCII (punycode) en minúsculas sin punto final.
 *
 * @param {unknown} entrada
 * @returns {string} Cadena vacía si no es un dominio interpretable.
 */
export function normalizarDominio(entrada) {
  if (typeof entrada !== 'string') {
    return '';
  }

  let texto = entrada.trim().toLowerCase();
  if (!texto) {
    return '';
  }

  // Si pegaron una URL completa, extraemos el host directamente.
  if (texto.includes('://')) {
    try {
      const parsed = new URL(texto);
      texto = parsed.hostname.toLowerCase();
    } catch {
      return '';
    }
  } else {
    texto = texto.split(/[/?#]/, 1)[0];
    // Quitar puerto si viene escrito, siempre que no sea IPv6 entre corchetes.
    if (!texto.startsWith('[')) {
      texto = texto.split(':', 1)[0];
    }
  }

  texto = texto.replace(/^\*\./, '').replace(/^\.+/, '').replace(/\.+$/, '');
  if (!texto || /\s/.test(texto)) {
    return '';
  }

  try {
    const urlPrueba = new URL(`https://${texto}`);
    return urlPrueba.hostname.toLowerCase().replace(/\.+$/, '');
  } catch {
    return '';
  }
}

/**
 * Comprueba si `hostname` coincide exactamente con `dominioRegla` o es un
 * subdominio suyo (p. ej. `open.spotify.com` coincide con `spotify.com`,
 * pero `notspotify.com` no).
 *
 * @param {string} hostname
 * @param {string} dominioRegla
 * @returns {boolean}
 */
export function coincideDominio(hostname, dominioRegla) {
  const hostNorm = normalizarDominio(hostname);
  const reglaNorm = normalizarDominio(dominioRegla);
  if (!hostNorm || !reglaNorm) {
    return false;
  }
  return hostNorm === reglaNorm || hostNorm.endsWith(`.${reglaNorm}`);
}

/**
 * Indica si un hostname pertenece a la lista blanca proporcionada.
 *
 * @param {string} hostname
 * @param {readonly string[]} listaBlanca
 * @returns {boolean}
 */
export function estaEnListaBlanca(hostname, listaBlanca = []) {
  if (!hostname || !Array.isArray(listaBlanca) || listaBlanca.length === 0) {
    return false;
  }
  const hostNorm = normalizarDominio(hostname);
  if (!hostNorm) {
    return false;
  }
  for (const entrada of listaBlanca) {
    const dominio = normalizarDominio(entrada);
    if (dominio && (hostNorm === dominio || hostNorm.endsWith(`.${dominio}`))) {
      return true;
    }
  }
  return false;
}

/**
 * Separa una URL en parte anterior a `?`, cadena de consulta cruda y `#fragmento`
 * sin alterar la codificación, mayúsculas, puertos ni dominios IDN originales.
 *
 * @param {string} urlCruda
 * @returns {{ base: string, consulta: string | null, fragmento: string }}
 */
function separarPartesUrl(urlCruda) {
  const indiceHash = urlCruda.indexOf('#');
  const sinFragmento = indiceHash === -1 ? urlCruda : urlCruda.slice(0, indiceHash);
  const fragmento = indiceHash === -1 ? '' : urlCruda.slice(indiceHash);

  const indiceQuery = sinFragmento.indexOf('?');
  if (indiceQuery === -1) {
    return { base: sinFragmento, consulta: null, fragmento };
  }

  return {
    base: sinFragmento.slice(0, indiceQuery),
    consulta: sinFragmento.slice(indiceQuery + 1),
    fragmento,
  };
}

/**
 * Intenta extraer el destino de una redirección conocida si su protocolo es http/https.
 *
 * @param {URL} urlObj
 * @returns {{ destino: string, servicio: string } | null}
 */
function intentarDesenvolverRedireccion(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  const ruta = urlObj.pathname;

  for (const regla of REDIRECCIONES_CONOCIDAS) {
    if (!regla.coincideHost(host)) {
      continue;
    }
    const rutaCoincide = ruta === regla.ruta || (regla.ruta === '/' && ruta === '/l.php');
    if (!rutaCoincide) {
      continue;
    }

    for (const nombreParam of regla.parametrosDestino) {
      const candidato = urlObj.searchParams.get(nombreParam);
      if (!candidato) {
        continue;
      }
      const recortado = candidato.trim();
      try {
        const destinoObj = new URL(recortado);
        if (PROTOCOLOS_SOPORTADOS.has(destinoObj.protocol)) {
          return { destino: recortado, servicio: regla.nombre };
        }
      } catch {
        // Destino inválido: no desenvolvemos por seguridad.
      }
    }
  }

  return null;
}

/**
 * Construye el conjunto de parámetros de rastreo activos (en minúsculas) para
 * un hostname concreto, combinando la lista base, los condicionales por dominio
 * y los parámetros personalizados del usuario.
 *
 * @param {string} hostname
 * @param {{ parametrosBase?: readonly string[], parametrosExtra?: readonly string[] }} opciones
 * @returns {Set<string>}
 */
function construirConjuntoRastreo(hostname, opciones) {
  const base = Array.isArray(opciones.parametrosBase)
    ? opciones.parametrosBase
    : PARAMETROS_RASTREO;

  const conjunto = new Set();

  for (const param of base) {
    if (typeof param === 'string' && param.trim()) {
      conjunto.add(param.trim().toLowerCase());
    }
  }

  for (const reglaDominio of PARAMETROS_POR_DOMINIO) {
    const aplica = reglaDominio.dominios.some((dom) => coincideDominio(hostname, dom));
    if (aplica) {
      for (const param of reglaDominio.parametros) {
        conjunto.add(param.toLowerCase());
      }
    }
  }

  if (Array.isArray(opciones.parametrosExtra)) {
    for (const param of opciones.parametrosExtra) {
      if (typeof param === 'string' && param.trim()) {
        conjunto.add(param.trim().toLowerCase());
      }
    }
  }

  return conjunto;
}

/**
 * Analiza y limpia una URL devolviendo tanto el resultado final como el detalle
 * de cada parámetro (útil para resaltar cambios en la demo interactiva).
 *
 * Nunca lanza excepciones ante entradas inesperadas.
 *
 * @param {unknown} entrada
 * @param {{
 *   parametrosExtra?: readonly string[],
 *   parametrosBase?: readonly string[],
 *   listaBlanca?: readonly string[],
 *   desenvolverRedirecciones?: boolean,
 * }} [opciones]
 * @returns {{
 *   urlOriginal: string,
 *   url: string,
 *   quitados: string[],
 *   detalles: Array<{ nombre: string, valor: string | null, crudo: string, quitado: boolean }>,
 *   base: string,
 *   fragmento: string,
 *   redireccionDesenvuelta: boolean,
 *   redirecciones: string[],
 *   dominioEnListaBlanca: boolean,
 *   protocoloSoportado: boolean,
 * }}
 */
export function analizarUrl(entrada, opciones = {}) {
  const urlOriginal = typeof entrada === 'string' ? entrada : '';
  const resultadoBase = {
    urlOriginal,
    url: urlOriginal,
    quitados: [],
    detalles: [],
    base: urlOriginal,
    fragmento: '',
    redireccionDesenvuelta: false,
    redirecciones: [],
    dominioEnListaBlanca: false,
    protocoloSoportado: false,
  };

  if (!urlOriginal || !urlOriginal.trim()) {
    return resultadoBase;
  }

  const config = opciones && typeof opciones === 'object' ? opciones : {};
  const listaBlanca = Array.isArray(config.listaBlanca) ? config.listaBlanca : [];
  const desenvolver = config.desenvolverRedirecciones !== false;

  let actual = urlOriginal;
  let urlObj;
  try {
    urlObj = new URL(actual);
  } catch {
    return resultadoBase;
  }

  if (!PROTOCOLOS_SOPORTADOS.has(urlObj.protocol)) {
    return resultadoBase;
  }

  // Si el dominio inicial está en lista blanca, no se toca nada.
  if (estaEnListaBlanca(urlObj.hostname, listaBlanca)) {
    const partes = separarPartesUrl(actual);
    return {
      ...resultadoBase,
      base: partes.base,
      fragmento: partes.fragmento,
      dominioEnListaBlanca: true,
      protocoloSoportado: true,
    };
  }

  const redirecciones = [];
  if (desenvolver) {
    for (let salto = 0; salto < MAX_SALTOS_REDIRECCION; salto += 1) {
      const desenvuelta = intentarDesenvolverRedireccion(urlObj);
      if (!desenvuelta) {
        break;
      }
      redirecciones.push(desenvuelta.servicio);
      actual = desenvuelta.destino;
      try {
        urlObj = new URL(actual);
      } catch {
        return resultadoBase;
      }
      if (!PROTOCOLOS_SOPORTADOS.has(urlObj.protocol)) {
        return resultadoBase;
      }
      // Si el destino desenvuelto pertenece a la lista blanca, respetamos sus parámetros.
      if (estaEnListaBlanca(urlObj.hostname, listaBlanca)) {
        const partes = separarPartesUrl(actual);
        return {
          ...resultadoBase,
          url: actual,
          base: partes.base,
          fragmento: partes.fragmento,
          redireccionDesenvuelta: redirecciones.length > 0,
          redirecciones,
          dominioEnListaBlanca: true,
          protocoloSoportado: true,
        };
      }
    }
  }

  const { base, consulta, fragmento } = separarPartesUrl(actual);

  if (consulta === null || consulta === '') {
    return {
      ...resultadoBase,
      url: actual,
      base,
      fragmento,
      redireccionDesenvuelta: redirecciones.length > 0,
      redirecciones,
      protocoloSoportado: true,
    };
  }

  const conjuntoRastreo = construirConjuntoRastreo(urlObj.hostname, config);
  const segmentos = consulta.split('&');
  const conservados = [];
  const quitados = [];
  const detalles = [];

  for (const segmento of segmentos) {
    if (segmento === '') {
      continue;
    }

    const indiceIgual = segmento.indexOf('=');
    const nombreCrudo = indiceIgual === -1 ? segmento : segmento.slice(0, indiceIgual);
    const valorCrudo = indiceIgual === -1 ? null : segmento.slice(indiceIgual + 1);
    const nombreDecodificado = decodificarSeguro(nombreCrudo);
    const claveNormalizada = nombreDecodificado.toLowerCase();

    if (conjuntoRastreo.has(claveNormalizada)) {
      quitados.push(nombreDecodificado);
      detalles.push({
        nombre: nombreDecodificado,
        valor: valorCrudo,
        crudo: segmento,
        quitado: true,
      });
    } else {
      conservados.push(segmento);
      detalles.push({
        nombre: nombreDecodificado,
        valor: valorCrudo,
        crudo: segmento,
        quitado: false,
      });
    }
  }

  // Si no se eliminó ningún parámetro, preservamos la cadena exacta sin retoques.
  const urlFinal =
    quitados.length === 0
      ? actual
      : `${base}${conservados.length > 0 ? `?${conservados.join('&')}` : ''}${fragmento}`;

  return {
    urlOriginal,
    url: urlFinal,
    quitados,
    detalles,
    base,
    fragmento,
    redireccionDesenvuelta: redirecciones.length > 0,
    redirecciones,
    dominioEnListaBlanca: false,
    protocoloSoportado: true,
  };
}

/**
 * Limpia los parámetros de rastreo de una URL y desenvuelve redirecciones
 * conocidas según las opciones indicadas.
 *
 * Nunca lanza excepciones: ante entradas no válidas o protocolos distintos de
 * http/https, devuelve la entrada tal cual con `quitados: []`.
 *
 * @param {unknown} url
 * @param {{
 *   parametrosExtra?: readonly string[],
 *   parametrosBase?: readonly string[],
 *   listaBlanca?: readonly string[],
 *   desenvolverRedirecciones?: boolean,
 * }} [opciones]
 * @returns {{ url: string, quitados: string[] }}
 */
export function limpiarUrl(url, opciones = {}) {
  try {
    const analisis = analizarUrl(url, opciones);
    return {
      url: analisis.url,
      quitados: analisis.quitados,
    };
  } catch {
    return {
      url: typeof url === 'string' ? url : '',
      quitados: [],
    };
  }
}
