// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CODIGOS_ERROR_CONFIG } from '../extension/reglas.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');
const DIR_EXTENSION = resolve(RAIZ, 'extension');
const DIR_DOCS = resolve(RAIZ, 'docs');

const FIRMA_PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

describe('Integridad de la extensión Manifest V3', () => {
  const manifest = JSON.parse(readFileSync(resolve(DIR_EXTENSION, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(resolve(RAIZ, 'package.json'), 'utf8'));

  it('manifest.json cumple con Manifest V3, versión sincronizada y permisos mínimos', () => {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, pkg.version);
    assert.equal(manifest.default_locale, 'es');
    assert.equal(manifest.background?.type, 'module');

    const permisos = new Set(manifest.permissions || []);
    for (const requerido of [
      'contextMenus',
      'storage',
      'declarativeNetRequest',
      'activeTab',
      'clipboardWrite',
      'offscreen',
    ]) {
      assert.ok(permisos.has(requerido), `Falta el permiso esperado: ${requerido}`);
    }

    // Permisos excesivos que no deben existir.
    for (const prohibido of ['tabs', 'history', 'webRequest', 'scripting', '<all_urls>']) {
      assert.ok(!permisos.has(prohibido), `No debería pedir el permiso: ${prohibido}`);
    }
    assert.ok(
      !(manifest.host_permissions || []).includes('<all_urls>'),
      'No debe usar <all_urls>; debe limitarse a http://*/* y https://*/*',
    );
    assert.equal(manifest.content_security_policy, undefined, 'Debe usar la CSP estricta por defecto');
  });

  it('todos los archivos referenciados en manifest.json y offscreen existen', () => {
    const rutas = [
      manifest.background.service_worker,
      manifest.action.default_popup,
      manifest.options_ui.page,
      'offscreen.html',
      'offscreen.js',
      'iconos/icono.svg',
      ...Object.values(manifest.icons),
      ...Object.values(manifest.action.default_icon),
    ];

    for (const ruta of new Set(rutas)) {
      const completa = resolve(DIR_EXTENSION, ruta);
      assert.ok(existsSync(completa), `No existe el archivo referenciado: extension/${ruta}`);
    }
  });

  it('todos los iconos PNG son válidos y tienen exactamente las dimensiones declaradas', () => {
    for (const [tamanoTexto, ruta] of Object.entries(manifest.icons)) {
      const esperado = Number(tamanoTexto);
      const buffer = readFileSync(resolve(DIR_EXTENSION, ruta));
      assert.ok(buffer.subarray(0, 8).equals(FIRMA_PNG), `Firma PNG inválida en ${ruta}`);
      assert.equal(buffer.subarray(12, 16).toString('ascii'), 'IHDR');
      const ancho = buffer.readUInt32BE(16);
      const alto = buffer.readUInt32BE(20);
      assert.equal(ancho, esperado, `Ancho incorrecto en ${ruta}`);
      assert.equal(alto, esperado, `Alto incorrecto en ${ruta}`);
    }
  });

  it('los archivos de _locales/es y _locales/en tienen exactamente las mismas claves no vacías', () => {
    const es = JSON.parse(
      readFileSync(resolve(DIR_EXTENSION, '_locales', 'es', 'messages.json'), 'utf8'),
    );
    const en = JSON.parse(
      readFileSync(resolve(DIR_EXTENSION, '_locales', 'en', 'messages.json'), 'utf8'),
    );

    const clavesEs = Object.keys(es).sort();
    const clavesEn = Object.keys(en).sort();
    assert.deepEqual(clavesEs, clavesEn, 'Las claves de traducción es y en no coinciden');

    for (const clave of clavesEs) {
      assert.equal(typeof es[clave].message, 'string');
      assert.ok(es[clave].message.trim().length > 0, `Mensaje vacío en es: ${clave}`);
      assert.equal(typeof en[clave].message, 'string');
      assert.ok(en[clave].message.trim().length > 0, `Mensaje vacío en en: ${clave}`);
      assert.ok(
        !/\bwhitelist\b/i.test(en[clave].message),
        `Usar "allowlist" en lugar de "whitelist" en en/${clave}`,
      );
    }

    for (const codigo of Object.values(CODIGOS_ERROR_CONFIG)) {
      assert.ok(es[codigo], `Falta traducción en es para ${codigo}`);
      assert.ok(en[codigo], `Falta traducción en en para ${codigo}`);
    }
  });

  it('ningún archivo de extension/ usa chrome.storage.sync y se respeta el atributo hidden', () => {
    for (const archivo of readdirSync(DIR_EXTENSION)) {
      if (archivo.endsWith('.js')) {
        const codigo = readFileSync(join(DIR_EXTENSION, archivo), 'utf8');
        assert.ok(
          !/storage\.sync/.test(codigo),
          `No debe usarse chrome.storage.sync en extension/${archivo}`,
        );
      }
    }

    const optionsCss = readFileSync(resolve(DIR_EXTENSION, 'options.css'), 'utf8');
    assert.match(optionsCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;/);

    const optionsHtml = readFileSync(resolve(DIR_EXTENSION, 'options.html'), 'utf8');
    assert.match(optionsHtml, /<button[^>]*id="btn-importar"/);

    const popupHtml = readFileSync(resolve(DIR_EXTENSION, 'popup.html'), 'utf8');
    assert.match(popupHtml, /data-i18n-aria-label="popupContadorAria"/);
  });

  it('extension/limpiador.js y docs/limpiador.js son idénticos byte a byte', () => {
    const extBuf = readFileSync(resolve(DIR_EXTENSION, 'limpiador.js'));
    const docsBuf = readFileSync(resolve(DIR_DOCS, 'limpiador.js'));
    assert.ok(
      extBuf.equals(docsBuf),
      'docs/limpiador.js está desactualizado; ejecuta "npm run copiar-limpiador".',
    );
  });

  it('ningún archivo JS de extension/ o docs/ usa eval ni Function dinámica', () => {
    const directorios = [DIR_EXTENSION, DIR_DOCS];
    for (const dir of directorios) {
      for (const archivo of readdirSync(dir)) {
        if (!archivo.endsWith('.js')) {
          continue;
        }
        const codigo = readFileSync(join(dir, archivo), 'utf8');
        assert.ok(!/\beval\s*\(/.test(codigo), `Uso prohibido de eval en ${archivo}`);
        assert.ok(!/\bnew\s+Function\s*\(/.test(codigo), `Uso prohibido de Function en ${archivo}`);
      }
    }
  });
});
