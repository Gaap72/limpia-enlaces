// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CLAVE_CONTADOR, ID_MENU_COPIAR, crearControladorBackground } from '../extension/background.js';
import { copiarTextoOffscreen } from '../extension/offscreen.js';
import { inicializarOpciones } from '../extension/options.js';
import { inicializarPopup } from '../extension/popup.js';
import { MAX_LISTA_BLANCA, MAX_PARAMETROS_PROPIOS } from '../extension/reglas.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR_EXTENSION = resolve(__dirname, '..', 'extension');

const MENSAJES_ES = JSON.parse(
  readFileSync(resolve(DIR_EXTENSION, '_locales', 'es', 'messages.json'), 'utf8'),
);
const MENSAJES_EN = JSON.parse(
  readFileSync(resolve(DIR_EXTENSION, '_locales', 'en', 'messages.json'), 'utf8'),
);

/**
 * Crea un entorno `chrome` simulado con `storage.local`, `declarativeNetRequest`,
 * `contextMenus`, `offscreen`, `action`, `tabs`, `runtime` e `i18n`.
 */
function crearChromeSimulado({ idioma = 'es', datosIniciales = {} } = {}) {
  const catalogo = idioma === 'en' ? MENSAJES_EN : MENSAJES_ES;
  const almacenamiento = { ...datosIniciales };
  const listenersStorage = [];
  const listenersMensaje = [];
  const listenersMenu = [];
  const listenersInstalado = [];
  const listenersInicio = [];

  let reglasDinamicas = [];
  let enCursoDnr = 0;
  let solapamientosDnr = 0;
  let offscreenAbierto = false;
  let errorAlGuardar = null;
  let errorEnDnr = null;
  let pestanaActiva = { url: 'https://ejemplo.com/articulo?utm_source=boletin&id=7' };

  const registros = {
    menusCreados: [],
    insignias: [],
    mensajesEnviados: [],
    actualizacionesDnr: 0,
    offscreenCreados: 0,
    offscreenCerrados: 0,
    opcionesAbiertas: 0,
  };

  let manejadorMensajesExterno = null;

  const apiChrome = {
    i18n: {
      getUILanguage: () => (idioma === 'en' ? 'en-US' : 'es-MX'),
      getMessage: (clave, sustituciones) => {
        const entrada = catalogo[clave];
        if (!entrada) {
          return '';
        }
        let texto = entrada.message;
        const lista = Array.isArray(sustituciones)
          ? sustituciones
          : sustituciones !== undefined
            ? [String(sustituciones)]
            : [];
        lista.forEach((valor, indice) => {
          texto = texto.replace(`$${indice + 1}`, String(valor));
        });
        return texto;
      },
    },
    storage: {
      local: {
        get: async (claves) => {
          if (claves && typeof claves === 'object' && !Array.isArray(claves)) {
            const salida = {};
            for (const [clave, defecto] of Object.entries(claves)) {
              salida[clave] = clave in almacenamiento ? almacenamiento[clave] : defecto;
            }
            return salida;
          }
          return { ...almacenamiento };
        },
        set: async (valores) => {
          if (errorAlGuardar) {
            throw errorAlGuardar;
          }
          const cambios = {};
          for (const [clave, nuevo] of Object.entries(valores)) {
            cambios[clave] = { oldValue: almacenamiento[clave], newValue: nuevo };
            almacenamiento[clave] = nuevo;
          }
          for (const fn of listenersStorage) {
            fn(cambios, 'local');
          }
        },
      },
      onChanged: {
        addListener: (fn) => listenersStorage.push(fn),
      },
    },
    declarativeNetRequest: {
      getDynamicRules: async () => [...reglasDinamicas],
      updateDynamicRules: async ({ removeRuleIds = [], addRules = [] }) => {
        enCursoDnr += 1;
        if (enCursoDnr > 1) {
          solapamientosDnr += 1;
        }
        registros.actualizacionesDnr += 1;
        await new Promise((r) => setTimeout(r, 5));
        try {
          if (errorEnDnr) {
            throw errorEnDnr;
          }
          const eliminados = new Set(removeRuleIds);
          const restantes = reglasDinamicas.filter((r) => !eliminados.has(r.id));
          const ids = new Set(restantes.map((r) => r.id));
          for (const nueva of addRules) {
            if (ids.has(nueva.id)) {
              throw new Error(`Duplicate rule ID: ${nueva.id}`);
            }
            ids.add(nueva.id);
          }
          reglasDinamicas = [...restantes, ...addRules];
        } finally {
          enCursoDnr -= 1;
        }
      },
    },
    contextMenus: {
      removeAll: (cb) => {
        registros.menusCreados = [];
        if (cb) {
          cb();
        }
      },
      create: (item) => {
        registros.menusCreados.push(item);
      },
      onClicked: {
        addListener: (fn) => listenersMenu.push(fn),
      },
    },
    offscreen: {
      createDocument: async () => {
        registros.offscreenCreados += 1;
        offscreenAbierto = true;
      },
      closeDocument: async () => {
        registros.offscreenCerrados += 1;
        offscreenAbierto = false;
      },
    },
    action: {
      setBadgeBackgroundColor: async ({ color }) => {
        registros.insignias.push({ tipo: 'color', color });
      },
      setBadgeText: async ({ text }) => {
        registros.insignias.push({ tipo: 'texto', text });
      },
    },
    tabs: {
      query: async () => (pestanaActiva ? [pestanaActiva] : []),
    },
    runtime: {
      getURL: (ruta) => `chrome-extension://prueba/${ruta}`,
      getContexts: async () => (offscreenAbierto ? [{ contextType: 'OFFSCREEN_DOCUMENT' }] : []),
      openOptionsPage: () => {
        registros.opcionesAbiertas += 1;
      },
      sendMessage: async (mensaje) => {
        registros.mensajesEnviados.push(mensaje);
        if (manejadorMensajesExterno) {
          return manejadorMensajesExterno(mensaje);
        }
        return new Promise((resolve) => {
          let respondio = false;
          for (const listener of listenersMensaje) {
            const asyncResp = listener(mensaje, {}, (resp) => {
              respondio = true;
              resolve(resp);
            });
            if (asyncResp) {
              return;
            }
          }
          if (!respondio) {
            resolve(undefined);
          }
        });
      },
      onInstalled: { addListener: (fn) => listenersInstalado.push(fn) },
      onStartup: { addListener: (fn) => listenersInicio.push(fn) },
      onMessage: { addListener: (fn) => listenersMensaje.push(fn) },
    },
  };

  return {
    apiChrome,
    almacenamiento,
    registros,
    obtenerReglasDinamicas: () => reglasDinamicas,
    obtenerSolapamientosDnr: () => solapamientosDnr,
    establecerErrorAlGuardar: (err) => {
      errorAlGuardar = err;
    },
    establecerErrorEnDnr: (err) => {
      errorEnDnr = err;
    },
    establecerPestanaActiva: (pestana) => {
      pestanaActiva = pestana;
    },
    establecerManejadorMensajes: (fn) => {
      manejadorMensajesExterno = fn;
    },
    dispararInstalacion: () => listenersInstalado.forEach((fn) => fn()),
  };
}

/**
 * Crea un elemento DOM ligero para probar popup.js y options.js sin navegador.
 */
function crearElementoFalso(tag = 'div', atributos = {}) {
  const clases = new Set();
  const listeners = new Map();
  const attrs = new Map(Object.entries(atributos));
  const hijos = [];

  const el = {
    tagName: tag.toUpperCase(),
    id: atributos.id || '',
    type: atributos.type || '',
    value: '',
    checked: false,
    hidden: Boolean(atributos.hidden),
    textContent: '',
    className: '',
    style: {},
    files: [],
    href: '',
    download: '',
    children: hijos,
    classList: {
      toggle: (nombre, fuerza) => {
        if (fuerza === undefined) {
          if (clases.has(nombre)) {
            clases.delete(nombre);
          } else {
            clases.add(nombre);
          }
        } else if (fuerza) {
          clases.add(nombre);
        } else {
          clases.delete(nombre);
        }
      },
      contains: (nombre) => clases.has(nombre),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: (evento, fn) => {
      const lista = listeners.get(evento) || [];
      lista.push(fn);
      listeners.set(evento, lista);
    },
    dispatch: async (evento, datos = {}) => {
      const lista = listeners.get(evento) || [];
      for (const fn of lista) {
        await fn({ preventDefault: () => {}, ...datos });
      }
    },
    appendChild: (hijo) => {
      hijos.push(hijo);
      return hijo;
    },
    append: (...nodos) => {
      hijos.push(...nodos);
    },
    remove: () => {},
    select: () => {},
    focus: () => {},
    clickCount: 0,
    click: () => {
      el.clickCount += 1;
    },
  };

  Object.defineProperty(el, 'textContent', {
    get: () => el._texto || '',
    set: (val) => {
      el._texto = String(val);
      if (val === '') {
        hijos.length = 0;
      }
    },
  });

  return el;
}

function crearDocumentoOpciones() {
  const elementos = {
    'chk-auto': crearElementoFalso('input', { id: 'chk-auto', type: 'checkbox' }),
    'chk-redirecciones': crearElementoFalso('input', { id: 'chk-redirecciones', type: 'checkbox' }),
    'form-parametro': crearElementoFalso('form', { id: 'form-parametro' }),
    'input-parametro': crearElementoFalso('input', {
      id: 'input-parametro',
      'data-i18n-placeholder': 'opcionesParametroPlaceholder',
    }),
    'lista-parametros': crearElementoFalso('ul', { id: 'lista-parametros' }),
    'vacio-parametros': crearElementoFalso('p', { id: 'vacio-parametros' }),
    'contenedor-integrados': crearElementoFalso('div', { id: 'contenedor-integrados' }),
    'form-dominio': crearElementoFalso('form', { id: 'form-dominio' }),
    'input-dominio': crearElementoFalso('input', {
      id: 'input-dominio',
      'data-i18n-placeholder': 'opcionesDominioPlaceholder',
    }),
    'lista-dominios': crearElementoFalso('ul', { id: 'lista-dominios' }),
    'vacio-dominios': crearElementoFalso('p', { id: 'vacio-dominios' }),
    'btn-exportar': crearElementoFalso('button', { id: 'btn-exportar' }),
    'btn-importar': crearElementoFalso('button', {
      id: 'btn-importar',
      'data-i18n': 'opcionesBotonImportar',
    }),
    'input-importar': crearElementoFalso('input', { id: 'input-importar', type: 'file', hidden: true }),
    'btn-restaurar': crearElementoFalso('button', { id: 'btn-restaurar' }),
    'confirmacion-restaurar': crearElementoFalso('div', {
      id: 'confirmacion-restaurar',
      hidden: true,
    }),
    'btn-confirmar-restaurar': crearElementoFalso('button', { id: 'btn-confirmar-restaurar' }),
    'btn-cancelar-restaurar': crearElementoFalso('button', { id: 'btn-cancelar-restaurar' }),
    aviso: crearElementoFalso('div', { id: 'aviso', hidden: true }),
  };

  const todos = Object.values(elementos);
  const body = crearElementoFalso('body');

  return {
    elementos,
    doc: {
      documentElement: { lang: 'es' },
      body,
      getElementById: (id) => elementos[id] || null,
      querySelectorAll: (selector) => {
        if (selector === '[data-i18n]') {
          return todos.filter((e) => e.getAttribute('data-i18n'));
        }
        if (selector === '[data-i18n-placeholder]') {
          return todos.filter((e) => e.getAttribute('data-i18n-placeholder'));
        }
        return [];
      },
      createElement: (tag) => crearElementoFalso(tag),
    },
  };
}

function crearDocumentoPopup() {
  const elementos = {
    'interruptor-auto': crearElementoFalso('input', { id: 'interruptor-auto', type: 'checkbox' }),
    'insignia-estado': crearElementoFalso('span', { id: 'insignia-estado' }),
    'valor-contador': crearElementoFalso('strong', { id: 'valor-contador' }),
    'btn-limpiar-pestana': crearElementoFalso('button', { id: 'btn-limpiar-pestana' }),
    'btn-opciones': crearElementoFalso('button', {
      id: 'btn-opciones',
      'data-i18n': 'popupBotonOpciones',
    }),
    'mensaje-estado': crearElementoFalso('p', { id: 'mensaje-estado', hidden: true }),
    'tarjeta-contador': crearElementoFalso('section', {
      id: 'tarjeta-contador',
      'aria-label': 'Estadística local',
      'data-i18n-aria-label': 'popupContadorAria',
    }),
  };
  const todos = Object.values(elementos);

  return {
    elementos,
    doc: {
      documentElement: { lang: 'es' },
      body: crearElementoFalso('body'),
      getElementById: (id) => elementos[id] || null,
      querySelectorAll: (selector) => {
        if (selector === '[data-i18n]') {
          return todos.filter((e) => e.getAttribute('data-i18n'));
        }
        if (selector === '[data-i18n-aria-label]') {
          return todos.filter((e) => e.getAttribute('data-i18n-aria-label'));
        }
        return [];
      },
      createElement: (tag) => crearElementoFalso(tag),
    },
  };
}

describe('background.js — menú contextual, sincronización DNR en cola e insignia', () => {
  it('encola llamadas concurrentes a sincronizarReglasDnr sin colisiones de IDs y se recupera tras un fallo', async () => {
    const sim = crearChromeSimulado();
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });

    const [n1, n2, n3] = await Promise.all([
      bg.sincronizarReglasDnr(),
      bg.sincronizarReglasDnr(),
      bg.sincronizarReglasDnr(),
    ]);

    assert.equal(n1, 2);
    assert.equal(n2, 2);
    assert.equal(n3, 2);
    assert.equal(sim.obtenerSolapamientosDnr(), 0, 'Las sincronizaciones no deben solaparse');
    assert.equal(sim.obtenerReglasDinamicas().length, 2);

    // Un fallo puntual no bloquea las sincronizaciones siguientes en la cola.
    sim.establecerErrorEnDnr(new Error('fallo DNR'));
    await assert.rejects(() => bg.sincronizarReglasDnr(), /fallo DNR/);

    sim.establecerErrorEnDnr(null);
    const trasRecuperar = await bg.sincronizarReglasDnr();
    assert.equal(trasRecuperar, 2);
    bg.limpiarTemporizadores();
  });

  it('el menú contextual limpia, copia vía offscreen, suma el contador solo si cambió y muestra insignia ✓', async () => {
    const sim = crearChromeSimulado({
      datosIniciales: { parametrosPropios: ['mi_ref'] },
    });
    const copiados = [];
    sim.establecerManejadorMensajes(async (mensaje) => {
      if (mensaje.destino === 'offscreen' && mensaje.tipo === 'COPIAR_PORTAPAPELES') {
        copiados.push(mensaje.texto);
        return { ok: true };
      }
      return { ok: false };
    });

    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();
    sim.dispararInstalacion();
    assert.equal(sim.registros.menusCreados.length, 1);
    assert.equal(sim.registros.menusCreados[0].id, ID_MENU_COPIAR);

    await bg.manejarClickMenu({
      menuItemId: ID_MENU_COPIAR,
      linkUrl: 'https://ejemplo.com/nota?utm_source=x&mi_ref=9&id=5',
    });

    assert.deepEqual(copiados, ['https://ejemplo.com/nota?id=5']);
    assert.equal(sim.almacenamiento[CLAVE_CONTADOR], 1);
    assert.equal(sim.registros.offscreenCerrados, 1);
    assert.deepEqual(sim.registros.insignias.at(-1), { tipo: 'texto', text: '✓' });

    // Si el enlace ya estaba limpio, copia pero no incrementa el contador.
    await bg.manejarClickMenu({
      menuItemId: ID_MENU_COPIAR,
      linkUrl: 'https://ejemplo.com/limpio?id=5',
    });
    assert.equal(sim.almacenamiento[CLAVE_CONTADOR], 1);
    bg.limpiarTemporizadores();
  });

  it('muestra insignia de error "!" si falla la copia desde el menú contextual', async () => {
    const sim = crearChromeSimulado();
    sim.establecerManejadorMensajes(async () => ({ ok: false }));

    const bg = crearControladorBackground(sim.apiChrome, {
      duracionInsigniaMs: 0,
      duracionErrorMs: 0,
    });

    await bg.manejarClickMenu({
      menuItemId: ID_MENU_COPIAR,
      linkUrl: 'https://ejemplo.com/?fbclid=123',
    });

    assert.equal(sim.almacenamiento[CLAVE_CONTADOR], undefined);
    assert.deepEqual(sim.registros.insignias, [
      { tipo: 'color', color: '#b91c1c' },
      { tipo: 'texto', text: '!' },
    ]);
    bg.limpiarTemporizadores();
  });

  it('responde { ok: false } ante ACTUALIZAR_REGLAS cuando falla updateDynamicRules', async () => {
    const sim = crearChromeSimulado();
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const respOk = await sim.apiChrome.runtime.sendMessage({ tipo: 'ACTUALIZAR_REGLAS' });
    assert.deepEqual(respOk, { ok: true, totalReglas: 2 });

    sim.establecerErrorEnDnr(new Error('fallo'));
    const respFallo = await sim.apiChrome.runtime.sendMessage({ tipo: 'ACTUALIZAR_REGLAS' });
    assert.deepEqual(respFallo, { ok: false });
    bg.limpiarTemporizadores();
  });
});

describe('options.js — guardado local, límites, errores, importación y botón accesible', () => {
  it('permite guardar listas grandes (500 dominios) en storage.local y aplica el límite al añadir a mano', async () => {
    const lista500 = Array.from(
      { length: MAX_LISTA_BLANCA },
      (_, i) => `dominio-largo-${String(i).padStart(3, '0')}.example.com`,
    );
    const sim = crearChromeSimulado({ datosIniciales: { listaBlanca: lista500 } });
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoOpciones();
    const opciones = inicializarOpciones({ doc, apiChrome: sim.apiChrome, duracionAvisoMs: 0 });
    await opciones.cargaInicial;

    assert.equal(opciones.obtenerEstado().listaBlanca.length, MAX_LISTA_BLANCA);

    // Intentar añadir el dominio 501 manualmente debe rechazarse sin tocar storage.
    elementos['input-dominio'].value = 'extra.example.com';
    await elementos['form-dominio'].dispatch('submit');
    assert.equal(opciones.obtenerEstado().listaBlanca.length, MAX_LISTA_BLANCA);
    assert.equal(elementos.aviso.className, 'aviso error');
    assert.match(elementos.aviso.textContent, /500/);

    // Lo mismo para parámetros propios cuando alcanza MAX_PARAMETROS_PROPIOS.
    const simParams = crearChromeSimulado({
      datosIniciales: {
        parametrosPropios: Array.from({ length: MAX_PARAMETROS_PROPIOS }, (_, i) => `p_${i}`),
      },
    });
    const bg2 = crearControladorBackground(simParams.apiChrome, { duracionInsigniaMs: 0 });
    bg2.registrarEventos();
    const doc2 = crearDocumentoOpciones();
    const op2 = inicializarOpciones({ doc: doc2.doc, apiChrome: simParams.apiChrome, duracionAvisoMs: 0 });
    await op2.cargaInicial;

    doc2.elementos['input-parametro'].value = 'p_extra';
    await doc2.elementos['form-parametro'].dispatch('submit');
    assert.equal(op2.obtenerEstado().parametrosPropios.length, MAX_PARAMETROS_PROPIOS);
    assert.equal(doc2.elementos.aviso.className, 'aviso error');
  });

  it('no modifica estadoActual si falla storage.local.set y avisa si falla la actualización de DNR', async () => {
    const sim = crearChromeSimulado();
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoOpciones();
    const opciones = inicializarOpciones({ doc, apiChrome: sim.apiChrome, duracionAvisoMs: 0 });
    await opciones.cargaInicial;

    // 1. Fallo al guardar en storage.local: el estado en memoria no cambia.
    sim.establecerErrorAlGuardar(new Error('quota'));
    elementos['input-parametro'].value = 'mi_tag';
    await elementos['form-parametro'].dispatch('submit');

    assert.deepEqual(opciones.obtenerEstado().parametrosPropios, []);
    assert.equal(elementos['input-parametro'].value, 'mi_tag');
    assert.equal(elementos.aviso.className, 'aviso error');
    assert.equal(elementos.aviso.textContent, MENSAJES_ES.opcionesErrorGuardar.message);

    // 2. Guardado OK, pero falla DNR: no debe decir "reglas actualizadas".
    sim.establecerErrorAlGuardar(null);
    sim.establecerErrorEnDnr(new Error('fallo DNR'));
    await elementos['form-parametro'].dispatch('submit');

    assert.deepEqual(opciones.obtenerEstado().parametrosPropios, ['mi_tag']);
    assert.equal(elementos.aviso.className, 'aviso error');
    assert.equal(elementos.aviso.textContent, MENSAJES_ES.opcionesErrorReglas.message);
  });

  it('el botón Importar JSON activa inputImportar y traduce errores de validación y lectura al inglés', async () => {
    const sim = crearChromeSimulado({ idioma: 'en' });
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoOpciones();
    const opciones = inicializarOpciones({ doc, apiChrome: sim.apiChrome, duracionAvisoMs: 0 });
    await opciones.cargaInicial;

    // Clic en el botón dispara el input file oculto.
    await elementos['btn-importar'].dispatch('click');
    assert.equal(elementos['input-importar'].clickCount, 1);

    // Error de lectura de archivo -> mensaje en inglés.
    elementos['input-importar'].files = [
      { text: async () => Promise.reject(new Error('IO')) },
    ];
    await elementos['input-importar'].dispatch('change');
    assert.equal(elementos.aviso.textContent, MENSAJES_EN.opcionesErrorLeerArchivo.message);

    // JSON con parámetro inválido -> código traducido al inglés.
    elementos['input-importar'].files = [
      { text: async () => JSON.stringify({ parametrosPropios: ['bad=param'] }) },
    ];
    await elementos['input-importar'].dispatch('change');
    assert.equal(elementos.aviso.className, 'aviso error');
    assert.equal(elementos.aviso.textContent, 'Invalid parameter: "bad=param".');

    // Fallo de guardado al importar -> muestra error de guardado, no de lectura.
    sim.establecerErrorAlGuardar(new Error('disk full'));
    elementos['input-importar'].files = [
      { text: async () => JSON.stringify({ listaBlanca: ['example.com'] }) },
    ];
    await elementos['input-importar'].dispatch('change');
    assert.equal(elementos.aviso.textContent, MENSAJES_EN.opcionesErrorGuardar.message);
    assert.deepEqual(opciones.obtenerEstado().listaBlanca, []);

    // Importación válida (500 dominios) -> guarda una sola sincronización DNR y muestra éxito.
    sim.establecerErrorAlGuardar(null);
    const listaGrande = Array.from({ length: 500 }, (_, i) => `site-${i}.example.com`);
    const actualizacionesAntes = sim.registros.actualizacionesDnr;
    elementos['input-importar'].files = [
      { text: async () => JSON.stringify({ version: 1, listaBlanca: listaGrande }) },
    ];
    await elementos['input-importar'].dispatch('change');
    assert.equal(opciones.obtenerEstado().listaBlanca.length, 500);
    assert.equal(elementos.aviso.className, 'aviso ok');
    assert.equal(elementos.aviso.textContent, MENSAJES_EN.opcionesImportado.message);
    assert.equal(
      sim.registros.actualizacionesDnr - actualizacionesAntes,
      1,
      'Cada guardado debe lanzar una única sincronización DNR',
    );
  });

  it('el flujo de restauración muestra confirmación, permite cancelar y restaura valores por defecto', async () => {
    const sim = crearChromeSimulado({
      datosIniciales: {
        limpiezaAutomatica: false,
        desenvolverRedirecciones: false,
        parametrosPropios: ['ref_x'],
        listaBlanca: ['ejemplo.com'],
      },
    });
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoOpciones();
    const opciones = inicializarOpciones({ doc, apiChrome: sim.apiChrome, duracionAvisoMs: 0 });
    await opciones.cargaInicial;

    assert.equal(elementos['confirmacion-restaurar'].hidden, true);
    await elementos['btn-restaurar'].dispatch('click');
    assert.equal(elementos['confirmacion-restaurar'].hidden, false);

    await elementos['btn-cancelar-restaurar'].dispatch('click');
    assert.equal(elementos['confirmacion-restaurar'].hidden, true);
    assert.deepEqual(opciones.obtenerEstado().listaBlanca, ['ejemplo.com']);

    await elementos['btn-restaurar'].dispatch('click');
    await elementos['btn-confirmar-restaurar'].dispatch('click');
    assert.equal(elementos['confirmacion-restaurar'].hidden, true);
    assert.deepEqual(opciones.obtenerEstado(), {
      limpiezaAutomatica: true,
      desenvolverRedirecciones: true,
      parametrosPropios: [],
      listaBlanca: [],
    });
    assert.equal(elementos.aviso.textContent, MENSAJES_ES.opcionesRestaurado.message);
  });
});

describe('popup.js y offscreen.js — lista blanca, i18n de aria-label y portapapeles', () => {
  it('informa específicamente cuando la pestaña activa está en lista blanca y traduce aria-label al inglés', async () => {
    const sim = crearChromeSimulado({
      idioma: 'en',
      datosIniciales: { listaBlanca: ['ejemplo.com'] },
    });
    sim.establecerPestanaActiva({ url: 'https://ejemplo.com/nota?utm_source=boletin&fbclid=1' });

    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoPopup();
    const copiados = [];
    const nav = {
      clipboard: {
        writeText: async (texto) => copiados.push(texto),
      },
    };

    const popup = inicializarPopup({ doc, apiChrome: sim.apiChrome, nav });
    await popup.cargaInicial;

    assert.equal(
      elementos['tarjeta-contador'].getAttribute('aria-label'),
      MENSAJES_EN.popupContadorAria.message,
    );
    assert.equal(elementos['btn-opciones'].textContent, 'Options & allowlist');

    await elementos['btn-limpiar-pestana'].dispatch('click');
    assert.deepEqual(copiados, ['https://ejemplo.com/nota?utm_source=boletin&fbclid=1']);
    assert.equal(elementos['mensaje-estado'].className, 'mensaje-estado aviso');
    assert.equal(elementos['mensaje-estado'].textContent, MENSAJES_EN.popupMensajeListaBlanca.message);
    assert.equal(sim.almacenamiento[CLAVE_CONTADOR], undefined);
  });

  it('limpia, copia e incrementa el contador cuando la pestaña tiene rastreadores y no está en lista blanca', async () => {
    const sim = crearChromeSimulado({ idioma: 'es' });
    sim.establecerPestanaActiva({ url: 'https://ejemplo.org/post?utm_source=x&fbclid=y&id=3' });

    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoPopup();
    const copiados = [];
    const nav = { clipboard: { writeText: async (t) => copiados.push(t) } };

    const popup = inicializarPopup({ doc, apiChrome: sim.apiChrome, nav });
    await popup.cargaInicial;

    await elementos['btn-limpiar-pestana'].dispatch('click');
    assert.deepEqual(copiados, ['https://ejemplo.org/post?id=3']);
    assert.equal(sim.almacenamiento[CLAVE_CONTADOR], 1);
    assert.equal(elementos['valor-contador'].textContent, '1');
    assert.equal(elementos['mensaje-estado'].className, 'mensaje-estado ok');
    assert.equal(elementos['mensaje-estado'].textContent, 'Enlace copiado (2 parámetros quitados).');
  });

  it('el interruptor del popup guarda en storage.local, sincroniza DNR una vez y avisa si falla', async () => {
    const sim = crearChromeSimulado({ idioma: 'es' });
    const bg = crearControladorBackground(sim.apiChrome, { duracionInsigniaMs: 0 });
    bg.registrarEventos();

    const { doc, elementos } = crearDocumentoPopup();
    const popup = inicializarPopup({ doc, apiChrome: sim.apiChrome, nav: {} });
    await popup.cargaInicial;

    elementos['interruptor-auto'].checked = false;
    await elementos['interruptor-auto'].dispatch('change');
    assert.equal(sim.almacenamiento.limpiezaAutomatica, false);
    assert.equal(sim.registros.actualizacionesDnr, 1);
    assert.equal(sim.obtenerReglasDinamicas().length, 0);

    sim.establecerErrorEnDnr(new Error('fallo DNR'));
    elementos['interruptor-auto'].checked = true;
    await elementos['interruptor-auto'].dispatch('change');
    assert.equal(elementos['mensaje-estado'].className, 'mensaje-estado error');
    assert.equal(elementos['mensaje-estado'].textContent, MENSAJES_ES.popupMensajeErrorReglas.message);
  });

  it('offscreen.js usa execCommand y cae a navigator.clipboard si falla', async () => {
    const area = crearElementoFalso('textarea', { id: 'area-copia' });
    const docOk = {
      getElementById: () => area,
      execCommand: () => true,
    };
    assert.equal(await copiarTextoOffscreen('https://ejemplo.com', docOk, {}), true);
    assert.equal(area.value, 'https://ejemplo.com');

    const respaldo = [];
    const docFallo = {
      getElementById: () => area,
      execCommand: () => false,
    };
    const navOk = {
      clipboard: { writeText: async (t) => respaldo.push(t) },
    };
    assert.equal(await copiarTextoOffscreen('https://respaldo.com', docFallo, navOk), true);
    assert.deepEqual(respaldo, ['https://respaldo.com']);
  });
});
