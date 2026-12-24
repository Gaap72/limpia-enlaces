// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Lógica interactiva de la demo web de Limpia Enlaces.
 * Importa la copia idéntica de `extension/limpiador.js` generada por
 * `scripts/copiar-limpiador.mjs`.
 */

import { analizarUrl, CATALOGO_PARAMETROS, PARAMETROS_POR_DOMINIO } from './limpiador.js';

const EJEMPLOS = {
  utm: 'https://ejemplo.com/blog/guia-privacidad?utm_source=boletin&utm_medium=correo&utm_campaign=primavera&tema=navegador#resumen',
  google:
    'https://www.google.com/url?q=https%3A%2F%2Fejemplo.org%2Farticulo%3Fgclid%3DEAIaIQobChMI123%26id%3D42&sa=D&ust=1700000000',
  facebook:
    'https://l.facebook.com/l.php?u=https%3A%2F%2Fejemplo.net%2Fnoticia%3Ffbclid%3DIwAR3abc123%26pagina%3D2&h=AT0xyz',
  youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123XYZ&t=42s',
  spotify: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=8a9b0c1d2e3f',
};

const TEXTOS = {
  es: {
    salto: 'Ir al contenido principal',
    navDemo: 'Limpiador',
    navComo: 'Cómo funciona',
    navInstalar: 'Instalar',
    navPrivacidad: 'Privacidad',
    temaClaro: 'Claro',
    temaOscuro: 'Oscuro',
    heroEtiqueta: 'Chrome y Edge · Manifest V3 · Sin dependencias',
    heroTitulo: 'Comparte enlaces limpios sin parámetros de rastreo',
    heroLead:
      'Limpia Enlaces quita automáticamente parámetros como utm_source, fbclid, gclid o si de YouTube y Spotify, desenvuelve redirecciones conocidas y funciona 100 % en tu navegador sin enviar datos a ningún servidor.',
    heroBtnProbar: 'Probar el limpiador',
    heroBtnInstalar: 'Instalar en modo desarrollador',
    heroBtnRepo: 'Ver código en GitHub',
    demoTitulo: 'Limpiador interactivo',
    demoSubtexto: [
      'Esta prueba usa exactamente el mismo módulo ',
      { code: 'limpiador.js' },
      ' que ejecuta la extensión. Pega cualquier enlace para ver al instante qué se quita y qué se conserva.',
    ],
    demoEntradaLabel: 'Enlace original',
    demoEjemplosLabel: 'Ejemplos rápidos:',
    ejUtm: 'Artículo con UTM',
    ejGoogle: 'Redirección Google',
    ejFacebook: 'Redirección Facebook',
    ejYoutube: 'YouTube (si + t)',
    ejSpotify: 'Spotify (si)',
    demoExtraLabel: 'Parámetros propios (separados por coma)',
    demoBlancaLabel: 'Lista blanca de dominios (separados por coma)',
    demoRedirLabel: 'Desenvolver redirecciones',
    demoAnalisisTitulo: 'Análisis resaltado',
    demoResultadoLabel: 'Enlace limpio',
    demoBtnCopiar: 'Copiar enlace limpio',
    metricaQuitados: 'Parámetros quitados:',
    metricaAhorrados: 'Caracteres ahorrados:',
    copiado: '¡Copiado al portapapeles!',
    avisoRedireccion: 'Redirección desenvuelta:',
    avisoListaBlanca: 'Dominio en lista blanca: enlace intacto',
    avisoNoHttp: 'No es una URL http/https válida: se deja sin cambios',
    avisoYaLimpio: 'Sin parámetros de rastreo detectados',
    comoTitulo: '¿Por qué importa limpiar los parámetros de rastreo?',
    comoSubtexto: [
      'Cuando copias un enlace desde redes sociales, boletines o anuncios, suele incluir etiquetas de campaña (como ',
      { code: 'utm_source' },
      ') e identificadores únicos (como ',
      { code: 'fbclid' },
      ' o ',
      { code: 'si' },
      ') que rastrean el origen del tráfico o vinculan quién compartió el enlace con quién lo abre. Limpiarlos protege tu privacidad y deja direcciones más cortas y legibles.',
    ],
    cardDnrTitulo: 'Limpieza automática con DNR',
    cardDnrTexto:
      'Usa Declarative Net Request de Manifest V3 (transform.queryTransform.removeParams). El navegador limpia las URLs de forma nativa sin ejecutar JavaScript en cada página ni exponer tu historial.',
    cardMenuTitulo: 'Menú contextual y pestaña activa',
    cardMenuTexto:
      'Haz clic derecho sobre cualquier enlace para copiarlo limpio al portapapeles, o limpia la pestaña actual desde el popup con un clic.',
    cardPrivTitulo: 'Permisos mínimos y cero telemetría',
    cardPrivTexto:
      'Sin código remoto, sin analítica y sin historial. Solo guarda tu configuración y un contador numérico local en tu equipo.',
    instalarTitulo: 'Instalar en modo desarrollador (Chrome y Edge)',
    instalarSubtexto:
      'Puedes probar la extensión directamente desde el código fuente sin pasos de compilación:',
    paso1: ['Descarga o clona el repositorio ', { code: 'limpia-enlaces' }, '.'],
    paso2: [
      'Abre ',
      { code: 'chrome://extensions' },
      ' en Chrome o ',
      { code: 'edge://extensions' },
      ' en Microsoft Edge.',
    ],
    paso3: ['Activa el interruptor ', { strong: 'Modo de desarrollador' }, '.'],
    paso4: [
      'Pulsa ',
      { strong: 'Cargar descomprimida' },
      ' y selecciona la carpeta ',
      { code: 'extension/' },
      '.',
    ],
    paso5: 'Fija el icono en la barra de herramientas para ver el estado y limpiar la pestaña activa.',
    catUtm: 'Campañas UTM',
    catPublicidad: 'Publicidad y clics',
    catCorreo: 'Correo y CRM',
    catSocial: 'Referencias sociales',
    catDominio: 'Condicionales por dominio',
  },
  en: {
    salto: 'Skip to main content',
    navDemo: 'Cleaner',
    navComo: 'How it works',
    navInstalar: 'Install',
    navPrivacidad: 'Privacy',
    temaClaro: 'Light',
    temaOscuro: 'Dark',
    heroEtiqueta: 'Chrome & Edge · Manifest V3 · Zero dependencies',
    heroTitulo: 'Share clean links without tracking parameters',
    heroLead:
      'Limpia Enlaces automatically strips parameters like utm_source, fbclid, gclid, and YouTube/Spotify si, unwraps known redirects, and runs 100% locally in your browser with zero servers.',
    heroBtnProbar: 'Try the cleaner',
    heroBtnInstalar: 'Install in developer mode',
    heroBtnRepo: 'View source on GitHub',
    demoTitulo: 'Interactive link cleaner',
    demoSubtexto: [
      'This demo runs the exact same ',
      { code: 'limpiador.js' },
      ' module used by the browser extension. Paste any link to see what is stripped and what is preserved.',
    ],
    demoEntradaLabel: 'Original link',
    demoEjemplosLabel: 'Quick examples:',
    ejUtm: 'Article with UTM',
    ejGoogle: 'Google redirect',
    ejFacebook: 'Facebook redirect',
    ejYoutube: 'YouTube (si + t)',
    ejSpotify: 'Spotify (si)',
    demoExtraLabel: 'Custom parameters (comma-separated)',
    demoBlancaLabel: 'Domain allowlist (comma-separated)',
    demoRedirLabel: 'Unwrap redirects',
    demoAnalisisTitulo: 'Highlighted breakdown',
    demoResultadoLabel: 'Clean link',
    demoBtnCopiar: 'Copy clean link',
    metricaQuitados: 'Parameters removed:',
    metricaAhorrados: 'Characters saved:',
    copiado: 'Copied to clipboard!',
    avisoRedireccion: 'Unwrapped redirect:',
    avisoListaBlanca: 'Domain in allowlist: link left untouched',
    avisoNoHttp: 'Not a valid http/https URL: left untouched',
    avisoYaLimpio: 'No tracking parameters detected',
    comoTitulo: 'Why strip URL tracking parameters?',
    comoSubtexto: [
      'Links copied from social networks, newsletters, or ads often carry campaign tags (like ',
      { code: 'utm_source' },
      ') and unique identifiers (like ',
      { code: 'fbclid' },
      ' or ',
      { code: 'si' },
      ') that track traffic sources or link who shared a URL with who opens it. Removing them protects privacy and produces shorter, cleaner links.',
    ],
    cardDnrTitulo: 'Automatic DNR cleaning',
    cardDnrTexto:
      'Powered by Manifest V3 Declarative Net Request (transform.queryTransform.removeParams). The browser cleans URLs natively without running JavaScript on every page or exposing your history.',
    cardMenuTitulo: 'Context menu & active tab',
    cardMenuTexto:
      'Right-click any link to copy a clean version to your clipboard, or clean and copy the current tab URL from the popup in one click.',
    cardPrivTitulo: 'Minimal permissions & zero telemetry',
    cardPrivTexto:
      'No remote code, no analytics, and no history logging. Only your preferences and a local numeric counter are stored on your device.',
    instalarTitulo: 'Install in developer mode (Chrome & Edge)',
    instalarSubtexto:
      'Load the extension directly from source with zero build steps:',
    paso1: ['Download or clone the ', { code: 'limpia-enlaces' }, ' repository.'],
    paso2: [
      'Open ',
      { code: 'chrome://extensions' },
      ' in Chrome or ',
      { code: 'edge://extensions' },
      ' in Microsoft Edge.',
    ],
    paso3: ['Enable ', { strong: 'Developer mode' }, '.'],
    paso4: [
      'Click ',
      { strong: 'Load unpacked' },
      ' and select the ',
      { code: 'extension/' },
      ' folder.',
    ],
    paso5: 'Pin the icon to your toolbar to toggle protection and clean the active tab.',
    catUtm: 'UTM campaigns',
    catPublicidad: 'Ads & click IDs',
    catCorreo: 'Email & CRM',
    catSocial: 'Social referrals',
    catDominio: 'Domain-specific',
  },
};

const urlEntrada = document.getElementById('url-entrada');
const demoExtra = document.getElementById('demo-extra');
const demoBlanca = document.getElementById('demo-blanca');
const demoRedirecciones = document.getElementById('demo-redirecciones');
const avisosAnalisis = document.getElementById('avisos-analisis');
const vistaResaltada = document.getElementById('vista-resaltada');
const urlSalida = document.getElementById('url-salida');
const btnCopiar = document.getElementById('btn-copiar');
const mQuitados = document.getElementById('m-quitados');
const mAhorrados = document.getElementById('m-ahorrados');
const avisoCopia = document.getElementById('aviso-copia');
const btnTema = document.getElementById('btn-tema');
const btnIdioma = document.getElementById('btn-idioma');
const catalogoContenedor = document.getElementById('catalogo-contenedor');

let idiomaActual = 'es';
let temaActual = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';

try {
  const temaGuardado = localStorage.getItem('limpia-enlaces-tema');
  if (temaGuardado === 'claro' || temaGuardado === 'oscuro') {
    temaActual = temaGuardado;
  }
  const idiomaGuardado = localStorage.getItem('limpia-enlaces-idioma');
  if (idiomaGuardado === 'es' || idiomaGuardado === 'en') {
    idiomaActual = idiomaGuardado;
  }
} catch {
  // Ignorar si localStorage no está disponible.
}

function dividirLista(texto) {
  return texto
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function aplicarTema() {
  document.documentElement.setAttribute('data-tema', temaActual);
  const textos = TEXTOS[idiomaActual];
  btnTema.textContent = temaActual === 'oscuro' ? textos.temaClaro : textos.temaOscuro;
}

function renderizarCatalogo() {
  const textos = TEXTOS[idiomaActual];
  const nombresCategoria = {
    utm: textos.catUtm,
    publicidad: textos.catPublicidad,
    correo: textos.catCorreo,
    social: textos.catSocial,
  };

  catalogoContenedor.textContent = '';

  for (const grupo of CATALOGO_PARAMETROS) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'tarjeta';

    const titulo = document.createElement('h3');
    titulo.textContent = nombresCategoria[grupo.categoria] || grupo.categoria;

    const chips = document.createElement('div');
    chips.className = 'chips-params';
    for (const p of grupo.parametros) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = p;
      chips.appendChild(chip);
    }

    tarjeta.append(titulo, chips);
    catalogoContenedor.appendChild(tarjeta);
  }

  const tarjetaDom = document.createElement('div');
  tarjetaDom.className = 'tarjeta';
  const tituloDom = document.createElement('h3');
  tituloDom.textContent = textos.catDominio;
  const chipsDom = document.createElement('div');
  chipsDom.className = 'chips-params';
  for (const regla of PARAMETROS_POR_DOMINIO) {
    for (const p of regla.parametros) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = `${p} (${regla.dominios.join(', ')})`;
      chipsDom.appendChild(chip);
    }
  }
  tarjetaDom.append(tituloDom, chipsDom);
  catalogoContenedor.appendChild(tarjetaDom);
}

function renderizarTextoElemento(elemento, valor) {
  if (typeof valor === 'string') {
    elemento.textContent = valor;
    return;
  }

  elemento.textContent = '';
  for (const segmento of valor) {
    if (typeof segmento === 'string') {
      elemento.appendChild(document.createTextNode(segmento));
    } else if (segmento.code) {
      const nodo = document.createElement('code');
      nodo.textContent = segmento.code;
      elemento.appendChild(nodo);
    } else if (segmento.strong) {
      const nodo = document.createElement('strong');
      nodo.textContent = segmento.strong;
      elemento.appendChild(nodo);
    }
  }
}

function aplicarIdioma() {
  const textos = TEXTOS[idiomaActual];
  document.documentElement.lang = idiomaActual;
  btnIdioma.textContent = idiomaActual === 'es' ? 'EN' : 'ES';

  for (const el of document.querySelectorAll('[data-t]')) {
    const clave = el.getAttribute('data-t');
    if (textos[clave]) {
      renderizarTextoElemento(el, textos[clave]);
    }
  }

  aplicarTema();
  renderizarCatalogo();
  actualizarDemo();
}

function actualizarDemo() {
  const textos = TEXTOS[idiomaActual];
  const entrada = urlEntrada.value.trim();

  const analisis = analizarUrl(entrada, {
    parametrosExtra: dividirLista(demoExtra.value),
    listaBlanca: dividirLista(demoBlanca.value),
    desenvolverRedirecciones: demoRedirecciones.checked,
  });

  avisosAnalisis.textContent = '';
  vistaResaltada.textContent = '';

  const agregarPildora = (texto, esOk = false) => {
    const span = document.createElement('span');
    span.className = esOk ? 'pildora-aviso pildora-ok' : 'pildora-aviso';
    span.textContent = texto;
    avisosAnalisis.appendChild(span);
  };

  if (!entrada) {
    urlSalida.textContent = '';
    mQuitados.textContent = '0';
    mAhorrados.textContent = '0';
    return;
  }

  if (!analisis.protocoloSoportado) {
    agregarPildora(textos.avisoNoHttp);
    vistaResaltada.textContent = entrada;
  } else if (analisis.dominioEnListaBlanca) {
    if (analisis.redireccionDesenvuelta) {
      agregarPildora(`${textos.avisoRedireccion} ${analisis.redirecciones.join(' → ')}`, true);
    }
    agregarPildora(textos.avisoListaBlanca);
    vistaResaltada.textContent = analisis.url;
  } else {
    if (analisis.redireccionDesenvuelta) {
      agregarPildora(`${textos.avisoRedireccion} ${analisis.redirecciones.join(' → ')}`, true);
    }
    if (analisis.quitados.length === 0 && !analisis.redireccionDesenvuelta) {
      agregarPildora(textos.avisoYaLimpio, true);
    }

    const baseSpan = document.createElement('span');
    baseSpan.className = 'parte-base';
    baseSpan.textContent = analisis.base;
    vistaResaltada.appendChild(baseSpan);

    if (analisis.detalles.length > 0) {
      analisis.detalles.forEach((detalle, indice) => {
        const sep = document.createElement('span');
        sep.className = 'parte-sep';
        sep.textContent = indice === 0 ? '?' : '&';
        vistaResaltada.appendChild(sep);

        const paramSpan = document.createElement('span');
        paramSpan.className = detalle.quitado ? 'param-quitado' : 'param-conservado';
        paramSpan.textContent = detalle.crudo;
        vistaResaltada.appendChild(paramSpan);
      });
    }

    if (analisis.fragmento) {
      const fragSpan = document.createElement('span');
      fragSpan.className = 'parte-fragmento';
      fragSpan.textContent = analisis.fragmento;
      vistaResaltada.appendChild(fragSpan);
    }
  }

  urlSalida.textContent = analisis.url;
  mQuitados.textContent = String(analisis.quitados.length);
  const ahorrados = Math.max(0, entrada.length - analisis.url.length);
  mAhorrados.textContent = String(ahorrados);
}

for (const boton of document.querySelectorAll('[data-ejemplo]')) {
  boton.addEventListener('click', () => {
    const clave = boton.getAttribute('data-ejemplo');
    if (EJEMPLOS[clave]) {
      urlEntrada.value = EJEMPLOS[clave];
      actualizarDemo();
    }
  });
}

urlEntrada.addEventListener('input', actualizarDemo);
demoExtra.addEventListener('input', actualizarDemo);
demoBlanca.addEventListener('input', actualizarDemo);
demoRedirecciones.addEventListener('change', actualizarDemo);

btnCopiar.addEventListener('click', async () => {
  const texto = urlSalida.textContent;
  if (!texto) {
    return;
  }
  try {
    await navigator.clipboard.writeText(texto);
    avisoCopia.textContent = TEXTOS[idiomaActual].copiado;
    avisoCopia.hidden = false;
    setTimeout(() => {
      avisoCopia.hidden = true;
    }, 2200);
  } catch {
    // Portapapeles restringido por el navegador.
  }
});

btnTema.addEventListener('click', () => {
  temaActual = temaActual === 'oscuro' ? 'claro' : 'oscuro';
  try {
    localStorage.setItem('limpia-enlaces-tema', temaActual);
  } catch {
    // Ignorar.
  }
  aplicarTema();
});

btnIdioma.addEventListener('click', () => {
  idiomaActual = idiomaActual === 'es' ? 'en' : 'es';
  try {
    localStorage.setItem('limpia-enlaces-idioma', idiomaActual);
  } catch {
    // Ignorar.
  }
  aplicarIdioma();
});

urlEntrada.value = EJEMPLOS.utm;
aplicarIdioma();

// Crédito de autoría en la consola.
console.info('limpia-enlaces · © 2026 Gaap72 · https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a');
