// SPDX-FileCopyrightText: 2026 Genaro Aurelio Antonio Pacheco (Gaap72)
// SPDX-License-Identifier: MIT
// https://github.com/Gaap72/limpia-enlaces · gaap72-fp-64fbae4f8a

/**
 * Genera los iconos PNG (16, 32, 48 y 128 px) de la extensión sin dependencias
 * externas, usando únicamente `node:zlib` y geometría SDF con antialiasing 4x.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR_ICONOS = resolve(__dirname, '..', 'extension', 'iconos');
const TAMANOS = [16, 32, 48, 128];

// Tabla precalculada para CRC-32 (IEEE 802.3), estándar de bloques PNG.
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

function crearChunk(tipo, datos) {
  const tipoBuf = Buffer.from(tipo, 'ascii');
  const longitud = Buffer.alloc(4);
  longitud.writeUInt32BE(datos.length, 0);

  const cuerpo = Buffer.concat([tipoBuf, datos]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(cuerpo), 0);

  return Buffer.concat([longitud, cuerpo, crcBuf]);
}

function codificarPng(ancho, alto, pixelesRgba) {
  const firma = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const bytesPorFila = ancho * 4;
  const crudo = Buffer.alloc((bytesPorFila + 1) * alto);
  for (let y = 0; y < alto; y += 1) {
    const inicioCrudo = y * (bytesPorFila + 1);
    crudo[inicioCrudo] = 0; // Filtro None
    pixelesRgba.copy(crudo, inicioCrudo + 1, y * bytesPorFila, (y + 1) * bytesPorFila);
  }

  const comprimido = deflateSync(crudo, { level: 9 });

  return Buffer.concat([
    firma,
    crearChunk('IHDR', ihdr),
    crearChunk('IDAT', comprimido),
    crearChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Distancia con signo a un rectángulo redondeado centrado en el origen.
function sdfRectRedondeado(px, py, mediaAncho, mediaAlto, radio) {
  const qx = Math.abs(px) - (mediaAncho - radio);
  const qy = Math.abs(py) - (mediaAlto - radio);
  const fuera = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const dentro = Math.min(Math.max(qx, qy), 0);
  return fuera + dentro - radio;
}

// Distancia con signo a un segmento horizontal centrado en (0,0) con semilongitud `l`.
function sdfSegmentoHorizontal(px, py, semiLong) {
  const dx = Math.max(Math.abs(px) - semiLong, 0);
  return Math.hypot(dx, py);
}

// Evalúa un punto en coordenadas normalizadas [0, 128] devolviendo [r, g, b, a] en 0..1.
function muestrearIcono(u, v) {
  // 1. Fondo cuadrado redondeado con degradado verde azulado.
  const dFondo = sdfRectRedondeado(u - 64, v - 64, 60, 60, 28);
  if (dFondo > 0.7) {
    return [0, 0, 0, 0];
  }

  const t = Math.max(0, Math.min(1, (u + v) / 256));
  let r = (15 * (1 - t) + 20 * t) / 255;
  let g = (118 * (1 - t) + 184 * t) / 255;
  let b = (110 * (1 - t) + 166 * t) / 255;
  const alfaFondo = dFondo < -0.7 ? 1 : 1 - (dFondo + 0.7) / 1.4;

  // 2. Eslabones del enlace rotados -45 grados respecto a (64, 66).
  const dx = u - 64;
  const dy = v - 66;
  const invRaiz2 = Math.SQRT1_2;
  const rx = (dx - dy) * invRaiz2;
  const ry = (dx + dy) * invRaiz2;

  const dAnilloIzq = Math.abs(sdfRectRedondeado(rx + 19, ry, 19, 14, 14)) - 5.5;
  const dAnilloDer = Math.abs(sdfRectRedondeado(rx - 19, ry, 19, 14, 14)) - 5.5;
  const dBarraCentral = sdfSegmentoHorizontal(rx, ry, 11) - 5;
  const dEnlace = Math.min(dAnilloIzq, dAnilloDer, dBarraCentral);

  if (dEnlace < 0.7) {
    const alfaEnlace = dEnlace < -0.7 ? 1 : 1 - (dEnlace + 0.7) / 1.4;
    r = r * (1 - alfaEnlace) + 1 * alfaEnlace;
    g = g * (1 - alfaEnlace) + 1 * alfaEnlace;
    b = b * (1 - alfaEnlace) + 1 * alfaEnlace;
  }

  // 3. Destello de limpieza en la esquina superior derecha (97, 32).
  const sx = Math.abs(u - 97);
  const sy = Math.abs(v - 32);
  // Estrella de 4 puntas: unión de dos rombos estilizados.
  const dEstrella = Math.min(sx / 13 + sy / 4.2, sx / 4.2 + sy / 13) - 1;
  if (dEstrella < 0.08) {
    const alfaEstrella = dEstrella < -0.08 ? 1 : 1 - (dEstrella + 0.08) / 0.16;
    const er = 254 / 255;
    const eg = 240 / 255;
    const eb = 138 / 255;
    r = r * (1 - alfaEstrella) + er * alfaEstrella;
    g = g * (1 - alfaEstrella) + eg * alfaEstrella;
    b = b * (1 - alfaEstrella) + eb * alfaEstrella;
  }

  return [r, g, b, alfaFondo];
}

function renderizarIcono(tamano) {
  const pixeles = Buffer.alloc(tamano * tamano * 4);
  const muestras = 4;
  const factor = 128 / tamano;

  for (let y = 0; y < tamano; y += 1) {
    for (let x = 0; x < tamano; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;

      for (let sy = 0; sy < muestras; sy += 1) {
        for (let sx = 0; sx < muestras; sx += 1) {
          const u = (x + (sx + 0.5) / muestras) * factor;
          const v = (y + (sy + 0.5) / muestras) * factor;
          const [r, g, b, a] = muestrearIcono(u, v);
          sr += r * a;
          sg += g * a;
          sb += b * a;
          sa += a;
        }
      }

      const total = muestras * muestras;
      const alfa = sa / total;
      const offset = (y * tamano + x) * 4;
      if (alfa > 0) {
        pixeles[offset] = Math.round((sr / sa) * 255);
        pixeles[offset + 1] = Math.round((sg / sa) * 255);
        pixeles[offset + 2] = Math.round((sb / sa) * 255);
        pixeles[offset + 3] = Math.round(alfa * 255);
      }
    }
  }

  return codificarPng(tamano, tamano, pixeles);
}

mkdirSync(DIR_ICONOS, { recursive: true });

for (const tamano of TAMANOS) {
  const png = renderizarIcono(tamano);
  const destino = resolve(DIR_ICONOS, `icono-${tamano}.png`);
  writeFileSync(destino, png);
  console.log(`Generado: extension/iconos/icono-${tamano}.png (${png.length} bytes)`);
}
