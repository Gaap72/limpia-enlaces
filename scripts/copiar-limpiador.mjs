/**
 * Copia `extension/limpiador.js` a `docs/limpiador.js` para que la demo web
 * utilice exactamente el mismo módulo que la extensión sin duplicar código a mano.
 */

import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const origen = resolve(__dirname, '..', 'extension', 'limpiador.js');
const destino = resolve(__dirname, '..', 'docs', 'limpiador.js');

mkdirSync(dirname(destino), { recursive: true });
copyFileSync(origen, destino);
console.log('Copiado: extension/limpiador.js -> docs/limpiador.js');
