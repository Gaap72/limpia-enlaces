// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PARAMETROS_RASTREO, analizarUrl, limpiarUrl } from '../extension/limpiador.js';

describe('limpiarUrl — catálogo completo de parámetros', () => {
  it('elimina cada parámetro conocido de la lista base conservando los legítimos', () => {
    for (const parametro of PARAMETROS_RASTREO) {
      const entrada = `https://ejemplo.com/articulo?id=42&${parametro}=valor123&orden=fecha`;
      const resultado = limpiarUrl(entrada);
      assert.equal(
        resultado.url,
        'https://ejemplo.com/articulo?id=42&orden=fecha',
        `Falló al quitar el parámetro "${parametro}"`,
      );
      assert.deepEqual(resultado.quitados, [parametro]);
    }
  });

  it('elimina mezclas de varios rastreadores y deja una URL sin ? sobrante', () => {
    const entrada =
      'https://ejemplo.com/guia?utm_source=boletin&utm_medium=email&fbclid=IwAR123&gclid=abc&mc_cid=99';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://ejemplo.com/guia');
    assert.deepEqual(resultado.quitados, [
      'utm_source',
      'utm_medium',
      'fbclid',
      'gclid',
      'mc_cid',
    ]);
  });

  it('quita "si" en YouTube y Spotify pero lo conserva en otros sitios', () => {
    const casosMultimedia = [
      'https://www.youtube.com/watch?v=abc123&si=rastre0&t=45s',
      'https://youtu.be/abc123?si=rastre0&t=12',
      'https://m.youtube.com/watch?v=abc123&si=rastre0',
      'https://music.youtube.com/watch?v=abc123&si=rastre0',
      'https://open.spotify.com/track/xyz789?si=abcd1234',
      'https://spotify.com/playlist/123?si=efgh5678',
    ];

    for (const entrada of casosMultimedia) {
      const resultado = limpiarUrl(entrada);
      assert.ok(!resultado.url.includes('si='), `Debió quitar si en ${entrada}`);
      assert.deepEqual(resultado.quitados, ['si']);
    }

    const otroSitio = 'https://ejemplo.com/busqueda?si=espanol&pagina=2';
    const resultadoOtro = limpiarUrl(otroSitio);
    assert.equal(resultadoOtro.url, otroSitio);
    assert.deepEqual(resultadoOtro.quitados, []);
  });
});

describe('limpiarUrl — fidelidad de formato y casos límite', () => {
  it('coincide mayúsculas y minúsculas en rastreadores y respeta el caso de los demás', () => {
    const entrada = 'https://ejemplo.com/ruta?MiClave=ValorX&UTM_SOURCE=x&FbClid=y&GCLID=z&Otro=1';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://ejemplo.com/ruta?MiClave=ValorX&Otro=1');
    assert.deepEqual(resultado.quitados, ['UTM_SOURCE', 'FbClid', 'GCLID']);
  });

  it('preserva parámetros repetidos y elimina rastreadores repetidos', () => {
    const entrada = 'https://ejemplo.com/buscar?tag=js&utm_source=a&tag=web&utm_source=b&tag=mv3';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://ejemplo.com/buscar?tag=js&tag=web&tag=mv3');
    assert.deepEqual(resultado.quitados, ['utm_source', 'utm_source']);
  });

  it('respeta parámetros sin valor o con valor vacío', () => {
    const entrada = 'https://ejemplo.com/lista?activo&utm_source=&vacio=&fbclid&orden=asc';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://ejemplo.com/lista?activo&vacio=&orden=asc');
    assert.deepEqual(resultado.quitados, ['utm_source', 'fbclid']);
  });

  it('preserva intacto el fragmento # con y sin otros parámetros', () => {
    const conOtros = limpiarUrl(
      'https://ejemplo.com/docs?tema=api&utm_campaign=lanzamiento#seccion-2',
    );
    assert.equal(conOtros.url, 'https://ejemplo.com/docs?tema=api#seccion-2');
    assert.deepEqual(conOtros.quitados, ['utm_campaign']);

    const sinOtros = limpiarUrl('https://ejemplo.com/docs?fbclid=123#ancla-final');
    assert.equal(sinOtros.url, 'https://ejemplo.com/docs#ancla-final');
    assert.deepEqual(sinOtros.quitados, ['fbclid']);
  });

  it('respeta puertos personalizados y localhost', () => {
    const entrada = 'http://localhost:8080/panel?vista=resumen&utm_medium=test&modo=1';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'http://localhost:8080/panel?vista=resumen&modo=1');
    assert.deepEqual(resultado.quitados, ['utm_medium']);

    const puertoHttps = limpiarUrl('https://ejemplo.com:8443/recurso?gclid=abc&ok=1');
    assert.equal(puertoHttps.url, 'https://ejemplo.com:8443/recurso?ok=1');
  });

  it('mantiene dominios IDN y caracteres Unicode', () => {
    const entrada = 'https://münchen.example/café?tema=té&fbclid=xyz#sección';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://münchen.example/café?tema=té#sección');
    assert.deepEqual(resultado.quitados, ['fbclid']);
  });

  it('no modifica URLs limpias (incluso con ? vacío)', () => {
    const sinParams = 'https://ejemplo.com/pagina';
    assert.deepEqual(limpiarUrl(sinParams), { url: sinParams, quitados: [] });

    const queryVacia = 'https://ejemplo.com/pagina?';
    assert.deepEqual(limpiarUrl(queryVacia), { url: queryVacia, quitados: [] });
  });

  it('nunca lanza excepciones con protocolos no http/https ni entradas raras', () => {
    const entradasIntactas = [
      'javascript:alert(1)',
      'data:text/html,<h1>hola</h1>',
      'mailto:contacto@ejemplo.com?subject=hola&utm_source=x',
      'chrome://extensions/?id=abc',
      'about:blank',
      'file:///documentos/notas.txt?utm_source=x',
      '',
      '   ',
      'esto no es una url',
      'http://',
    ];

    for (const entrada of entradasIntactas) {
      const resultado = limpiarUrl(entrada);
      assert.equal(resultado.url, entrada);
      assert.deepEqual(resultado.quitados, []);
    }

    // Valores no cadena: nunca lanza excepción.
    assert.deepEqual(limpiarUrl(null), { url: '', quitados: [] });
    assert.deepEqual(limpiarUrl(undefined), { url: '', quitados: [] });
    assert.deepEqual(limpiarUrl(12345), { url: '', quitados: [] });
    assert.deepEqual(limpiarUrl({}), { url: '', quitados: [] });

    // Codificación porcentual mal formada en otro parámetro.
    const malCodificada = limpiarUrl('https://ejemplo.com/?roto=%E0%A4%A&utm_source=x');
    assert.equal(malCodificada.url, 'https://ejemplo.com/?roto=%E0%A4%A');
    assert.deepEqual(malCodificada.quitados, ['utm_source']);
  });
});

describe('limpiarUrl — redirecciones conocidas', () => {
  it('desenvuelve redirecciones de Google y limpia el destino', () => {
    const entrada =
      'https://www.google.com/url?q=https%3A%2F%2Fejemplo.com%2Fnota%3Futm_source%3Dgoogle%26id%3D7&sa=D&ust=1700000000';
    const resultado = limpiarUrl(entrada);
    assert.equal(resultado.url, 'https://ejemplo.com/nota?id=7');
    assert.deepEqual(resultado.quitados, ['utm_source']);

    const googleRegional = limpiarUrl(
      'https://www.google.es/url?url=https%3A%2F%2Fejemplo.org%2Fguia%3Fgclid%3D123',
    );
    assert.equal(googleRegional.url, 'https://ejemplo.org/guia');
    assert.deepEqual(googleRegional.quitados, ['gclid']);
  });

  it('desenvuelve redirecciones de Facebook, Instagram, YouTube y LinkedIn', () => {
    const fb = limpiarUrl(
      'https://l.facebook.com/l.php?u=https%3A%2F%2Fejemplo.com%2Fpost%3Ffbclid%3Dabc%26p%3D3&h=AT0',
    );
    assert.equal(fb.url, 'https://ejemplo.com/post?p=3');
    assert.deepEqual(fb.quitados, ['fbclid']);

    const ig = limpiarUrl(
      'https://l.instagram.com/?u=https%3A%2F%2Fejemplo.com%2Ffoto%3Figshid%3D999',
    );
    assert.equal(ig.url, 'https://ejemplo.com/foto');
    assert.deepEqual(ig.quitados, ['igshid']);

    const yt = limpiarUrl(
      'https://www.youtube.com/redirect?q=https%3A%2F%2Fejemplo.com%2Frepo%3Futm_campaign%3Dvideo',
    );
    assert.equal(yt.url, 'https://ejemplo.com/repo');
    assert.deepEqual(yt.quitados, ['utm_campaign']);

    const li = limpiarUrl(
      'https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fejemplo.com%2Fempleo%3Fli_fat_id%3D42',
    );
    assert.equal(li.url, 'https://ejemplo.com/empleo');
    assert.deepEqual(li.quitados, ['li_fat_id']);
  });

  it('desenvuelve redirecciones anidadas con límite seguro', () => {
    const interna = encodeURIComponent(
      'https://l.facebook.com/l.php?u=' +
        encodeURIComponent('https://ejemplo.com/final?utm_source=red'),
    );
    const anidada = `https://www.google.com/url?q=${interna}`;
    const analisis = analizarUrl(anidada);
    assert.equal(analisis.url, 'https://ejemplo.com/final');
    assert.equal(analisis.redireccionDesenvuelta, true);
    assert.deepEqual(analisis.redirecciones, ['google', 'facebook']);
    assert.deepEqual(analisis.quitados, ['utm_source']);
  });

  it('no desenvuelve redirecciones cuyo destino no es http/https', () => {
    const peligrosas = [
      'https://www.google.com/url?q=javascript%3Aalert(1)',
      'https://l.facebook.com/l.php?u=data%3Atext%2Fhtml%2Chola',
      'https://www.google.com/url?q=file%3A%2F%2F%2Fetc%2Fhosts',
      'https://www.google.com/url?q=no-es-una-url',
    ];

    for (const entrada of peligrosas) {
      const resultado = limpiarUrl(entrada);
      assert.equal(resultado.url, entrada);
      assert.deepEqual(resultado.quitados, []);
    }
  });

  it('permite desactivar el desenvuelto de redirecciones por opción', () => {
    const entrada = 'https://www.google.com/url?q=https%3A%2F%2Fejemplo.com%2Fnota';
    const resultado = limpiarUrl(entrada, { desenvolverRedirecciones: false });
    assert.equal(resultado.url, entrada);
  });
});

describe('limpiarUrl — lista blanca y parámetros propios', () => {
  it('respeta la lista blanca para dominio exacto y subdominios, pero no dominios parecidos', () => {
    const opciones = { listaBlanca: ['ejemplo.com'] };

    const exacto = 'https://ejemplo.com/ruta?utm_source=x&fbclid=y';
    assert.deepEqual(limpiarUrl(exacto, opciones), { url: exacto, quitados: [] });

    const subdominio = 'https://tienda.ejemplo.com/pago?utm_source=x&gclid=z';
    assert.deepEqual(limpiarUrl(subdominio, opciones), { url: subdominio, quitados: [] });

    const parecido = 'https://noejemplo.com/ruta?utm_source=x';
    assert.deepEqual(limpiarUrl(parecido, opciones), {
      url: 'https://noejemplo.com/ruta',
      quitados: ['utm_source'],
    });
  });

  it('normaliza entradas de lista blanca con protocolo o comodín e IDN', () => {
    const url = 'https://sub.ejemplo.com/?utm_source=a';
    assert.equal(limpiarUrl(url, { listaBlanca: ['https://*.ejemplo.com/ruta'] }).url, url);

    const idn = 'https://münchen.example/?fbclid=1';
    assert.equal(limpiarUrl(idn, { listaBlanca: ['münchen.example'] }).url, idn);
  });

  it('respeta la lista blanca tanto en el origen como en el destino de una redirección', () => {
    const redir =
      'https://www.google.com/url?q=https%3A%2F%2Fconfianza.example%2Fapp%3Futm_source%3Dinterno';

    assert.equal(limpiarUrl(redir, { listaBlanca: ['google.com'] }).url, redir);

    const destinoProtegido = limpiarUrl(redir, { listaBlanca: ['confianza.example'] });
    assert.equal(destinoProtegido.url, 'https://confianza.example/app?utm_source=interno');
    assert.deepEqual(destinoProtegido.quitados, []);
  });

  it('elimina parámetros personalizados añadidos por el usuario', () => {
    const entrada = 'https://ejemplo.com/producto?sku=10&mi_rastreo=abc&REF_PROPIA=1';
    const resultado = limpiarUrl(entrada, {
      parametrosExtra: ['mi_rastreo', 'ref_propia'],
    });
    assert.equal(resultado.url, 'https://ejemplo.com/producto?sku=10');
    assert.deepEqual(resultado.quitados, ['mi_rastreo', 'REF_PROPIA']);
  });
});
