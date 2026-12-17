// ============================================================
// Conexión a la base EXCLUSIVA de pruebas (nunca a simtrg_db).
// La usan las pruebas de integración (src/**/*.integration.spec.ts)
// y las e2e (test/*.e2e-spec.ts).
//
// Variables (en simtrg-backend/.env o en el entorno del CI):
//   DB_TEST_HOST, DB_TEST_PORT, DB_TEST_USERNAME, DB_TEST_DATABASE,
//   DB_TEST_PASSWORD (obligatoria; en GitHub es un secreto).
// La base debe estar migrada: npm run db:test:migrar
// ============================================================

import * as path from 'path';
import * as dotenv from 'dotenv';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { Persona } from '../src/persona/entities/persona.entity';
import { Rol } from '../src/rol/entities/rol.entity';
import { UsuarioRol } from '../src/usuario-rol/entities/usuario-rol.entity';
import { UsuarioOrmEntity } from '../src/infrastructure/database/entities/usuario.orm-entity';
import { FotoDronOrmEntity } from '../src/infrastructure/database/entities/foto-dron.orm-entity';
import { TipoActividadOrmEntity } from '../src/infrastructure/database/entities/tipo-actividad.orm-entity';
import { EventoTacticoOrmEntity } from '../src/infrastructure/database/entities/evento-tactico.orm-entity';
import { EventoFotoOrmEntity } from '../src/infrastructure/database/entities/evento-foto.orm-entity';
import { AuditoriaLogOrmEntity } from '../src/infrastructure/database/entities/auditoria-log.orm-entity';
import { DronFisicoOrmEntity } from '../src/infrastructure/database/entities/dron-fisico.orm-entity';
import { PrestamoDronOrmEntity } from '../src/infrastructure/database/entities/prestamo-dron.orm-entity';
import { MovimientoPendienteOrmEntity } from '../src/infrastructure/database/entities/movimiento-pendiente.orm-entity';
import { TareaMantenimientoOrmEntity } from '../src/infrastructure/database/entities/tarea-mantenimiento.orm-entity';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

export const ENTIDADES = [
  Persona, UsuarioOrmEntity, Rol, UsuarioRol, FotoDronOrmEntity, TipoActividadOrmEntity,
  EventoTacticoOrmEntity, EventoFotoOrmEntity, AuditoriaLogOrmEntity, DronFisicoOrmEntity,
  PrestamoDronOrmEntity, MovimientoPendienteOrmEntity, TareaMantenimientoOrmEntity,
];

export interface DatosBdPruebas {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

export function datosBdPruebas(): DatosBdPruebas {
  const password = process.env.DB_TEST_PASSWORD;
  if (!password) {
    throw new Error('Falta DB_TEST_PASSWORD: las pruebas solo corren contra la base de pruebas.');
  }
  const database = process.env.DB_TEST_DATABASE ?? 'simtrg_test_db';
  if (!/test/.test(database)) {
    throw new Error(`Por seguridad, la base de pruebas debe contener "test" en su nombre (${database}).`);
  }
  return {
    host: process.env.DB_TEST_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_TEST_PORT ?? 5436),
    username: process.env.DB_TEST_USERNAME ?? 'simtrg_test',
    password,
    database,
  };
}

export function opcionesTypeOrmPruebas(): TypeOrmModuleOptions {
  return {
    type: 'postgres',
    ...datosBdPruebas(),
    entities: ENTIDADES,
    synchronize: false, // el esquema lo crean las migraciones, igual que en producción
    logging: false,
  };
}

// Marca única para identificar (y luego borrar) los datos de cada ejecución.
export function marcaUnica(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

// Cédula de 10 dígitos única por ejecución.
export function cedulaUnica(): string {
  return `${Date.now()}`.slice(-7) + `${Math.floor(Math.random() * 1000)}`.padStart(3, '0');
}
