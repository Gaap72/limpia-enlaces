// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CODIGOS_ERROR_CONFIG,
  CONFIGURACION_POR_DEFECTO,
  MAX_LISTA_BLANCA,
  MAX_PARAMETROS_PROPIOS,
  MAX_REGLAS_DINAMICAS,
  VERSION_CONFIGURACION,
  exportarConfiguracion,
  generarReglasDnr,
  validarConfiguracionImportada,
} from '../extension/reglas.js';

describe('generarReglasDnr', () => {
  it('devuelve lista vacía cuando la limpieza automática está desactivada', () => {
    const reglas = generarReglasDnr({
      ...CONFIGURACION_POR_DEFECTO,
      limpiezaAutomatica: false,
    });
    assert.deepEqual(reglas, []);
  });

  it('genera reglas DNR válidas con IDs únicos y formato conforme a MV3', () => {
    const reglas = generarReglasDnr(CONFIGURACION_POR_DEFECTO);
    assert.ok(reglas.length >= 2);
    assert.ok(reglas.length <= MAX_REGLAS_DINAMICAS);

    const ids = new Set();
    for (const regla of reglas) {
      assert.ok(Number.isInteger(regla.id) && regla.id >= 1, 'ID debe ser entero positivo');
      assert.ok(!ids.has(regla.id), `ID duplicado: ${regla.id}`);
      ids.add(regla.id);

      assert.ok(Number.isInteger(regla.priority) && regla.priority >= 1);
      assert.equal(regla.action.type, 'redirect');
      const removeParams = regla.action.redirect?.transform?.queryTransform?.removeParams;
      assert.ok(Array.isArray(removeParams) && removeParams.length > 0);
      assert.equal(new Set(removeParams).size, removeParams.length, 'Sin parámetros duplicados');
      assert.deepEqual(regla.condition.resourceTypes, ['main_frame']);
    }

    // La regla global tiene prioridad 1 y la específica de YouTube/Spotify prioridad 2 con "si".
    const reglaGlobal = reglas.find((r) => r.priority === 1);
    const reglaMultimedia = reglas.find((r) => r.priority === 2);
    assert.ok(reglaGlobal);
    assert.ok(reglaMultimedia);
    assert.ok(!reglaGlobal.action.redirect.transform.queryTransform.removeParams.includes('si'));
    assert.ok(reglaMultimedia.action.redirect.transform.queryTransform.removeParams.includes('si'));
    assert.deepEqual(reglaMultimedia.condition.requestDomains, [
      'youtube.com',
      'youtu.be',
      'spotify.com',
    ]);
  });

  it('incluye parámetros propios y deduplica variantes', () => {
    const reglas = generarReglasDnr({
      limpiezaAutomatica: true,
      parametrosPropios: ['ref_propia', 'MiTag', 'ref_propia', 'utm_source'],
      listaBlanca: [],
    });

    const paramsGlobales = reglas[0].action.redirect.transform.queryTransform.removeParams;
    assert.ok(paramsGlobales.includes('ref_propia'));
    assert.ok(paramsGlobales.includes('MiTag'));
    assert.ok(paramsGlobales.includes('mitag'));
    assert.equal(new Set(paramsGlobales).size, paramsGlobales.length);
  });

  it('refleja la lista blanca en excludedRequestDomains y filtra requestDomains', () => {
    const reglas = generarReglasDnr({
      limpiezaAutomatica: true,
      parametrosPropios: [],
      listaBlanca: ['https://ejemplo.com/', 'youtube.com', 'open.spotify.com', 'münchen.example'],
    });

    const reglaGlobal = reglas.find((r) => r.priority === 1);
    assert.deepEqual(reglaGlobal.condition.excludedRequestDomains, [
      'ejemplo.com',
      'youtube.com',
      'open.spotify.com',
      'xn--mnchen-3ya.example',
    ]);

    const reglaMultimedia = reglas.find((r) => r.priority === 2);
    // youtube.com queda fuera de requestDomains; open.spotify.com queda como exclusión de subdominio.
    assert.deepEqual(reglaMultimedia.condition.requestDomains, ['youtu.be', 'spotify.com']);
    assert.deepEqual(reglaMultimedia.condition.excludedRequestDomains, ['open.spotify.com']);
  });
});

describe('exportarConfiguracion y validarConfiguracionImportada', () => {
  it('exporta y vuelve a validar una configuración completa correctamente', () => {
    const exportada = exportarConfiguracion({
      limpiezaAutomatica: false,
      desenvolverRedirecciones: true,
      parametrosPropios: ['ref_a', 'ref_b', 'REF_A'],
      listaBlanca: ['Ejemplo.com', 'https://sub.sitio.org/ruta'],
    });

    assert.equal(exportada.version, VERSION_CONFIGURACION);
    assert.deepEqual(exportada.parametrosPropios, ['ref_a', 'ref_b']);
    assert.deepEqual(exportada.listaBlanca, ['ejemplo.com', 'sub.sitio.org']);

    const resultado = validarConfiguracionImportada(JSON.stringify(exportada));
    assert.equal(resultado.valida, true);
    assert.deepEqual(resultado.configuracion, exportada);
  });

  it('acepta objetos parciales aplicando valores por defecto', () => {
    const resultado = validarConfiguracionImportada({
      parametrosPropios: ['mi_param'],
    });
    assert.equal(resultado.valida, true);
    assert.equal(resultado.configuracion.limpiezaAutomatica, true);
    assert.equal(resultado.configuracion.desenvolverRedirecciones, true);
    assert.deepEqual(resultado.configuracion.parametrosPropios, ['mi_param']);
    assert.deepEqual(resultado.configuracion.listaBlanca, []);
  });

  it('rechaza JSON inválido, tipos incorrectos y versiones no soportadas con códigos traducibles', () => {
    const vacio = validarConfiguracionImportada('');
    assert.equal(vacio.valida, false);
    assert.equal(vacio.errores[0].codigo, CODIGOS_ERROR_CONFIG.JSON_VACIO);

    const roto = validarConfiguracionImportada('{json roto');
    assert.equal(roto.valida, false);
    assert.equal(roto.errores[0].codigo, CODIGOS_ERROR_CONFIG.JSON_INVALIDO);

    const arreglo = validarConfiguracionImportada('[]');
    assert.equal(arreglo.valida, false);
    assert.equal(arreglo.errores[0].codigo, CODIGOS_ERROR_CONFIG.CONFIG_NO_OBJETO);

    assert.equal(validarConfiguracionImportada(null).errores[0].codigo, CODIGOS_ERROR_CONFIG.CONFIG_NO_OBJETO);

    const versionMal = validarConfiguracionImportada({ version: 99 });
    assert.equal(versionMal.valida, false);
    assert.equal(versionMal.errores[0].codigo, CODIGOS_ERROR_CONFIG.VERSION_NO_SOPORTADA);
    assert.deepEqual(versionMal.errores[0].parametros, [String(VERSION_CONFIGURACION)]);

    assert.equal(
      validarConfiguracionImportada({ limpiezaAutomatica: 'si' }).errores[0].codigo,
      CODIGOS_ERROR_CONFIG.CAMPO_LIMPIEZA_INVALIDO,
    );
    assert.equal(
      validarConfiguracionImportada({ desenvolverRedirecciones: 1 }).errores[0].codigo,
      CODIGOS_ERROR_CONFIG.CAMPO_REDIRECCIONES_INVALIDO,
    );
    assert.equal(
      validarConfiguracionImportada({ parametrosPropios: 'utm' }).errores[0].codigo,
      CODIGOS_ERROR_CONFIG.CAMPO_PARAMETROS_NO_LISTA,
    );
    assert.equal(
      validarConfiguracionImportada({ listaBlanca: {} }).errores[0].codigo,
      CODIGOS_ERROR_CONFIG.CAMPO_LISTA_BLANCA_NO_LISTA,
    );
  });

  it('rechaza parámetros o dominios mal formados y listas que superan el límite', () => {
    const paramMalo = validarConfiguracionImportada({ parametrosPropios: ['malo=1'] });
    assert.equal(paramMalo.valida, false);
    assert.equal(paramMalo.errores[0].codigo, CODIGOS_ERROR_CONFIG.PARAMETRO_INVALIDO);
    assert.deepEqual(paramMalo.errores[0].parametros, ['malo=1']);

    assert.equal(validarConfiguracionImportada({ parametrosPropios: ['con espacio'] }).valida, false);

    const domMalo = validarConfiguracionImportada({ listaBlanca: ['no es dominio'] });
    assert.equal(domMalo.valida, false);
    assert.equal(domMalo.errores[0].codigo, CODIGOS_ERROR_CONFIG.DOMINIO_INVALIDO);
    assert.deepEqual(domMalo.errores[0].parametros, ['no es dominio']);

    assert.equal(validarConfiguracionImportada({ listaBlanca: ['solo'] }).valida, false);

    const demasiadosParams = Array.from({ length: MAX_PARAMETROS_PROPIOS + 1 }, (_, i) => `p_${i}`);
    const resParams = validarConfiguracionImportada({ parametrosPropios: demasiadosParams });
    assert.equal(resParams.valida, false);
    assert.equal(resParams.errores[0].codigo, CODIGOS_ERROR_CONFIG.DEMASIADOS_PARAMETROS);
    assert.deepEqual(resParams.errores[0].parametros, [String(MAX_PARAMETROS_PROPIOS)]);

    const demasiadosDominios = Array.from(
      { length: MAX_LISTA_BLANCA + 1 },
      (_, i) => `d${i}.example.com`,
    );
    const resDominios = validarConfiguracionImportada({ listaBlanca: demasiadosDominios });
    assert.equal(resDominios.valida, false);
    assert.equal(resDominios.errores[0].codigo, CODIGOS_ERROR_CONFIG.DEMASIADOS_DOMINIOS);
    assert.deepEqual(resDominios.errores[0].parametros, [String(MAX_LISTA_BLANCA)]);
  });
});
