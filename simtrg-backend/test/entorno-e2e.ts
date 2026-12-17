// ============================================================
// Entorno de las pruebas e2e (se ejecuta ANTES de importar la app).
// Apunta la aplicación a la base EXCLUSIVA de pruebas y a una carpeta
// temporal de subidas: nunca toca simtrg_db ni /app/uploads.
// ============================================================
import { randomBytes } from 'crypto';
import * as os from 'os';
import * as path from 'path';
import { datosBdPruebas } from './bd-pruebas';

const bd = datosBdPruebas();
process.env.NODE_ENV = 'test';
process.env.DB_HOST = bd.host;
process.env.DB_PORT = String(bd.port);
process.env.DB_USERNAME = bd.username;
process.env.DB_PASSWORD = bd.password;
process.env.DB_DATABASE = bd.database;
process.env.UPLOAD_PATH = path.join(os.tmpdir(), 'simtrg-e2e-uploads');
process.env.JWT_SECRET ??= randomBytes(32).toString('hex'); // secreto distinto en cada ejecución
process.env.JWT_EXPIRATION ??= '30m';
process.env.GEMINI_API_KEY = ''; // sin servicios externos en las pruebas
