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
  // Se ejecuta la CLI de TypeORM con el mismo Node (ruta absoluta), sin buscar
  // ejecutables en el PATH: equivale a npm run migration:run.
  const backend = path.join(__dirname, '..');
  const cli = path.join(backend, 'node_modules', 'typeorm', 'cli-ts-node-commonjs.js');
  const r = spawnSync(process.execPath, [cli, 'migration:run', '-d', 'src/infrastructure/config/typeorm.config.ts'], { cwd: backend, env, stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

main().catch((error) => {
  console.error('No se pudo preparar la base de pruebas:', error.message);
  process.exit(1);
});
