// ============================================================
// Utilidades e2e: levanta la aplicación completa (AppModule) como
// main.ts (prefijo /api/v1 + ValidationPipe) contra la base de
// pruebas, inicia sesión y crea cuentas de prueba por rol.
// ============================================================
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { marcaUnica } from './bd-pruebas';
import { claveAdmin, claveAleatoria } from './claves-pruebas';

export const API = '/api/v1';
// Administrador creado por AdminSeeder; su clave llega por variable de entorno.
export const ADMIN = { username: 'admin.simtrg', password: claveAdmin() };

export interface Cuenta {
  id: string;
  username: string;
  token: string;
}

export async function crearApp(): Promise<INestApplication> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  // Solo errores en consola: los 4xx esperados no ensucian la salida.
  const app = modulo.createNestApplication({ logger: ['error'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix(API);
  await app.init(); // dispara AdminSeeder (onApplicationBootstrap)
  return app;
}

export async function iniciarSesion(app: INestApplication, username: string, password: string): Promise<string> {
  const r = await request(app.getHttpServer()).post(`${API}/auth/login`).send({ username, password });
  if (r.status !== 200) throw new Error(`Login de ${username} falló: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.accessToken;
}

// Crea una cuenta con el rol indicado (usando el CRUD del MS1) y devuelve su token.
export async function crearCuenta(app: INestApplication, tokenAdmin: string, rol: string): Promise<Cuenta> {
  const username = `e2e.${rol.toLowerCase()}.${marcaUnica()}`;
  const password = claveAleatoria();
  const r = await request(app.getHttpServer())
    .post(`${API}/usuarios`)
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({ nombre: 'Prueba', apellido: `E2E ${rol}`, username, password, rol });
  if (r.status !== 201) throw new Error(`No se creó la cuenta ${rol}: ${r.status} ${JSON.stringify(r.body)}`);
  return { id: r.body.id, username, token: await iniciarSesion(app, username, password) };
}

// Borra (físicamente, solo en la base de pruebas) lo creado por las cuentas e2e.
export async function limpiarCuentas(app: INestApplication, cuentas: Cuenta[]): Promise<void> {
  const db = app.get(DataSource);
  const ids = cuentas.map((c) => c.id);
  if (!ids.length) return;
  await db.query('DELETE FROM evento_fotos WHERE evento_tactico_id IN (SELECT id FROM eventos_tacticos WHERE operador_id = ANY($1))', [ids]);
  await db.query('DELETE FROM eventos_tacticos WHERE operador_id = ANY($1)', [ids]);
  await db.query('DELETE FROM fotos_dron WHERE operador_id = ANY($1)', [ids]);
  await db.query('DELETE FROM usuario_rol WHERE id_usuario = ANY($1)', [ids]);
  const personas = await db.query('SELECT id_persona FROM usuario WHERE id_usuario = ANY($1)', [ids]);
  await db.query('DELETE FROM usuario WHERE id_usuario = ANY($1)', [ids]);
  await db.query('DELETE FROM persona WHERE id_persona = ANY($1)', [personas.map((p: { id_persona: string }) => p.id_persona)]);
}
