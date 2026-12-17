// ============================================================
// Claves de las pruebas: ninguna se escribe en el código.
//  - Las cuentas creadas por las pruebas usan una clave aleatoria
//    distinta en cada ejecución.
//  - La clave del Administrador sembrado (AdminSeeder) se lee de
//    E2E_ADMIN_PASSWORD (.env en local, secreto en la CI).
// ============================================================
import { randomBytes } from 'crypto';

export function claveAleatoria(): string {
  return `Pr#${randomBytes(12).toString('base64url')}9a`;
}

export function claveAdmin(): string {
  const clave = process.env.E2E_ADMIN_PASSWORD;
  if (!clave) {
    throw new Error('Defina E2E_ADMIN_PASSWORD (clave del Administrador creado por AdminSeeder) en .env o en los secretos de la CI.');
  }
  return clave;
}
