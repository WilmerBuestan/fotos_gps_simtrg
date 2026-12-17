// ============================================================
// Aplica las migraciones a la base EXCLUSIVA de pruebas.
// Copia DB_TEST_* (de .env o del entorno del CI) a DB_* solo para
// este proceso y ejecuta `npm run migration:run`.
// Uso: npm run db:test:migrar   (Linux, Windows y GitHub Actions)
// ============================================================
const path = require('path');
const { Client } = require('pg');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const e = process.env;
if (!e.DB_TEST_PASSWORD) {
  console.error('Falta DB_TEST_PASSWORD (en .env o como variable de entorno).');
  process.exit(1);
}
const database = e.DB_TEST_DATABASE || 'simtrg_test_db';
if (!/test/.test(database)) {
  console.error(`La base de pruebas debe contener "test" en su nombre: ${database}`);
  process.exit(1);
}

const env = {
  ...e,
  DB_HOST: e.DB_TEST_HOST || '127.0.0.1',
  DB_PORT: e.DB_TEST_PORT || '5436',
  DB_USERNAME: e.DB_TEST_USERNAME || 'simtrg_test',
  DB_PASSWORD: e.DB_TEST_PASSWORD,
  DB_DATABASE: database,
  NODE_ENV: 'test',
};
async function main() {
  // Las migraciones usan uuid_generate_v4() y PostGIS: se aseguran las
  // extensiones (en producción las crea scripts/init-postgis.sql).
  const cliente = new Client({
    host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USERNAME,
    password: env.DB_PASSWORD, database: env.DB_DATABASE,
  });
  await cliente.connect();
  await cliente.query('CREATE EXTENSION IF NOT EXISTS postgis');
  await cliente.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  await cliente.end();

  console.log(`Migrando ${env.DB_USERNAME}@${env.DB_HOST}:${env.DB_PORT}/${env.DB_DATABASE} ...`);
  const r = spawnSync('npm', ['run', 'migration:run'], { env, stdio: 'inherit', shell: process.platform === 'win32' });
  process.exit(r.status ?? 1);
}

main().catch((error) => {
  console.error('No se pudo preparar la base de pruebas:', error.message);
  process.exit(1);
});
