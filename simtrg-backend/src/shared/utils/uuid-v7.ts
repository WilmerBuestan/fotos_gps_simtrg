// ============================================================
// UTILIDAD: uuidv7
// Genera identificadores UUID versión 7 (RFC 9562): los primeros
// 48 bits son el tiempo Unix en milisegundos y el resto es
// aleatorio. Quedan ordenados por fecha de creación, lo que
// mejora los índices frente a UUID v4. Es la convención de PK de
// todas las tablas (ver database/00_diseno_objetivo.sql).
// En la base existe la función equivalente uuid_generate_v7().
// ============================================================

import { randomBytes } from 'crypto';

export function uuidv7(): string {
  const bytes = randomBytes(16);
  const ms = Date.now();

  // 48 bits de tiempo (big-endian). Date.now() < 2^53, así que la
  // división es exacta en punto flotante.
  bytes[0] = Math.floor(ms / 2 ** 40) & 0xff;
  bytes[1] = Math.floor(ms / 2 ** 32) & 0xff;
  bytes[2] = Math.floor(ms / 2 ** 24) & 0xff;
  bytes[3] = Math.floor(ms / 2 ** 16) & 0xff;
  bytes[4] = Math.floor(ms / 2 ** 8) & 0xff;
  bytes[5] = ms & 0xff;

  bytes[6] = (bytes[6] & 0x0f) | 0x70; // versión 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
