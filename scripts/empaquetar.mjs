// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Empaqueta únicamente el contenido de `extension/` en un archivo ZIP estándar
 * `dist/limpia-enlaces-<version>.zip` listo para subir a Chrome Web Store o
 * Microsoft Edge Add-ons. Sin dependencias externas ni herramientas del SO.
 */

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');
const DIR_EXTENSION = resolve(RAIZ, 'extension');
const DIR_DIST = resolve(RAIZ, 'dist');

const ARCHIVOS_IGNORADOS = new Set(['.DS_Store', 'Thumbs.db']);

// Tabla CRC-32 estándar para encabezados ZIP.
const TABLA_CRC = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  TABLA_CRC[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = TABLA_CRC[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function recolectarArchivos(directorioBase, directorioActual = directorioBase) {
  const entradas = readdirSync(directorioActual, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const lista = [];

  for (const entrada of entradas) {
    if (ARCHIVOS_IGNORADOS.has(entrada.name)) {
      continue;
    }
    const rutaCompleta = join(directorioActual, entrada.name);
    if (entrada.isDirectory()) {
      lista.push(...recolectarArchivos(directorioBase, rutaCompleta));
    } else if (entrada.isFile()) {
      const rutaRelativa = relative(directorioBase, rutaCompleta).split('\\').join('/');
      lista.push({ rutaCompleta, rutaRelativa });
    }
  }

  return lista;
}

function fechaDos(fecha) {
  const anio = Math.max(1980, fecha.getFullYear());
  const mes = fecha.getMonth() + 1;
  const dia = fecha.getDate();
  const horas = fecha.getHours();
  const minutos = fecha.getMinutes();
  const segundos = Math.floor(fecha.getSeconds() / 2);

  const horaDos = (horas << 11) | (minutos << 5) | segundos;
  const diaDos = ((anio - 1980) << 9) | (mes << 5) | dia;
  return { horaDos, diaDos };
}

function crearZip(archivos) {
  const partesLocales = [];
  const directorioCentral = [];
  let desplazamiento = 0;

  for (const { rutaCompleta, rutaRelativa } of archivos) {
    const contenido = readFileSync(rutaCompleta);
    const nombreBuf = Buffer.from(rutaRelativa, 'utf8');
    const sumaCrc = crc32(contenido);
    const comprimido = deflateRawSync(contenido, { level: 9 });

    // Si comprimir no ahorra espacio (p. ej. PNG), guardamos sin compresión (método 0).
    const usarDeflate = comprimido.length < contenido.length;
    const metodo = usarDeflate ? 8 : 0;
    const datosFinales = usarDeflate ? comprimido : contenido;

    const stats = statSync(rutaCompleta);
    const { horaDos, diaDos } = fechaDos(stats.mtime);
    const banderas = 0x0800; // UTF-8 para nombres de archivo

    const cabeceraLocal = Buffer.alloc(30);
    cabeceraLocal.writeUInt32LE(0x04034b50, 0);
    cabeceraLocal.writeUInt16LE(20, 4); // versión necesaria
    cabeceraLocal.writeUInt16LE(banderas, 6);
    cabeceraLocal.writeUInt16LE(metodo, 8);
    cabeceraLocal.writeUInt16LE(horaDos, 10);
    cabeceraLocal.writeUInt16LE(diaDos, 12);
    cabeceraLocal.writeUInt32LE(sumaCrc, 14);
    cabeceraLocal.writeUInt32LE(datosFinales.length, 18);
    cabeceraLocal.writeUInt32LE(contenido.length, 22);
    cabeceraLocal.writeUInt16LE(nombreBuf.length, 26);
    cabeceraLocal.writeUInt16LE(0, 28);

    partesLocales.push(cabeceraLocal, nombreBuf, datosFinales);

    const cabeceraCentral = Buffer.alloc(46);
    cabeceraCentral.writeUInt32LE(0x02014b50, 0);
    cabeceraCentral.writeUInt16LE(20, 4); // versión creadora
    cabeceraCentral.writeUInt16LE(20, 6); // versión necesaria
    cabeceraCentral.writeUInt16LE(banderas, 8);
    cabeceraCentral.writeUInt16LE(metodo, 10);
    cabeceraCentral.writeUInt16LE(horaDos, 12);
    cabeceraCentral.writeUInt16LE(diaDos, 14);
    cabeceraCentral.writeUInt32LE(sumaCrc, 16);
    cabeceraCentral.writeUInt32LE(datosFinales.length, 20);
    cabeceraCentral.writeUInt32LE(contenido.length, 24);
    cabeceraCentral.writeUInt16LE(nombreBuf.length, 28);
    cabeceraCentral.writeUInt16LE(0, 30);
    cabeceraCentral.writeUInt16LE(0, 32);
    cabeceraCentral.writeUInt16LE(0, 34);
    cabeceraCentral.writeUInt16LE(0, 36);
    cabeceraCentral.writeUInt32LE(0, 38);
    cabeceraCentral.writeUInt32LE(desplazamiento, 42);

    directorioCentral.push(cabeceraCentral, nombreBuf);
    desplazamiento += cabeceraLocal.length + nombreBuf.length + datosFinales.length;
  }

  const centralBuf = Buffer.concat(directorioCentral);
  const finCentral = Buffer.alloc(22);
  finCentral.writeUInt32LE(0x06054b50, 0);
  finCentral.writeUInt16LE(0, 4);
  finCentral.writeUInt16LE(0, 6);
  finCentral.writeUInt16LE(archivos.length, 8);
  finCentral.writeUInt16LE(archivos.length, 10);
  finCentral.writeUInt32LE(centralBuf.length, 12);
  finCentral.writeUInt32LE(desplazamiento, 16);
  finCentral.writeUInt16LE(0, 20);

  return Buffer.concat([...partesLocales, centralBuf, finCentral]);
}

const manifest = JSON.parse(readFileSync(resolve(DIR_EXTENSION, 'manifest.json'), 'utf8'));
const version = manifest.version;
if (!version || typeof version !== 'string') {
  throw new Error('No se encontró una versión válida en extension/manifest.json');
}

const archivos = recolectarArchivos(DIR_EXTENSION);
const zipBuffer = crearZip(archivos);

mkdirSync(DIR_DIST, { recursive: true });
const nombreZip = `limpia-enlaces-${version}.zip`;
const rutaSalida = resolve(DIR_DIST, nombreZip);
writeFileSync(rutaSalida, zipBuffer);

console.log(`Empaquetado: dist/${nombreZip} (${archivos.length} archivos, ${zipBuffer.length} bytes)`);
