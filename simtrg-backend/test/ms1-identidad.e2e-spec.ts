// ============================================================
// MS1 · Identidad y Acceso — pruebas HTTP (e2e) de autenticación y RBAC
// Casos H01–H10 (equivalentes a I01–I08 del Laboratorio 04) +
// MS4 · Auditoría (H11–H12): los accesos quedan registrados.
// 401 = no autenticado · 403 = autenticado sin el rol requerido.
// ============================================================

import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { API, ADMIN, Cuenta, crearApp, crearCuenta, iniciarSesion, limpiarCuentas } from './app-e2e';
import { claveAleatoria } from './claves-pruebas';

describe('MS1 · Identidad y Acceso (HTTP e2e) + MS4 · Auditoría', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let tokenAdmin: string;
  let op: Cuenta;
  let sup: Cuenta;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await crearApp();
    http = app.getHttpServer();
    tokenAdmin = await iniciarSesion(app, ADMIN.username, ADMIN.password);
    op = await crearCuenta(app, tokenAdmin, 'OPERADOR');
    sup = await crearCuenta(app, tokenAdmin, 'SUPERVISOR');
  });

  afterAll(async () => {
    await limpiarCuentas(app, [op, sup].filter(Boolean));
    await app.close();
  });

  it('H01: login correcto → 200 con JWT y datos del usuario (sin hash)', async () => {
    const r = await request(http).post(`${API}/auth/login`).send(ADMIN);

    expect(r.status).toBe(200);
    expect(r.body.accessToken.split('.')).toHaveLength(3);
    expect(r.body.usuario).toMatchObject({ username: ADMIN.username, rol: 'ADMINISTRADOR' });
    expect(JSON.stringify(r.body)).not.toMatch(/password/i);
  });

  it('H02: contraseña incorrecta → 401', async () => {
    const r = await request(http).post(`${API}/auth/login`).send({ ...ADMIN, password: `${ADMIN.password}-incorrecta` });
    expect(r.status).toBe(401);
  });

  it('H03: login sin datos → 400 (validación del DTO)', async () => {
    const r = await request(http).post(`${API}/auth/login`).send({});
    expect(r.status).toBe(400);
  });

  it('H04: perfil: sin token 401, token falso 401, token válido 200', async () => {
    const sin = await request(http).get(`${API}/auth/perfil`);
    const falso = await request(http).get(`${API}/auth/perfil`).set(auth('token.invalido.falso'));
    const ok = await request(http).get(`${API}/auth/perfil`).set(auth(op.token));

    expect([sin.status, falso.status, ok.status]).toEqual([401, 401, 200]);
    expect(ok.body).toMatchObject({ username: op.username, rol: 'OPERADOR' });
  });

  it('H05: CRUD Persona: sin token 401, Operador 403, Supervisor 200 (lectura)', async () => {
    const sin = await request(http).get(`${API}/persona`);
    const o = await request(http).get(`${API}/persona`).set(auth(op.token));
    const s = await request(http).get(`${API}/persona`).set(auth(sup.token));
    expect([sin.status, o.status, s.status]).toEqual([401, 403, 200]);
  });

  it('H06: CRUD Rol: el Supervisor lee (200) pero no crea roles (403)', async () => {
    const lee = await request(http).get(`${API}/rol`).set(auth(sup.token));
    const crea = await request(http).post(`${API}/rol`).set(auth(sup.token)).send({ nombre: 'NO_PERMITIDO' });
    expect([lee.status, crea.status]).toEqual([200, 403]);
  });

  it('H07: el Administrador gestiona usuarios; el Operador no (403)', async () => {
    const a = await request(http).get(`${API}/usuarios`).set(auth(tokenAdmin));
    const o = await request(http).get(`${API}/usuarios`).set(auth(op.token));
    expect([a.status, o.status]).toEqual([200, 403]);
  });

  it('H08: username duplicado → 409', async () => {
    const r = await request(http)
      .post(`${API}/usuarios`)
      .set(auth(tokenAdmin))
      .send({ nombre: 'Dup', apellido: 'Licado', username: op.username, password: claveAleatoria(), rol: 'OPERADOR' });
    expect(r.status).toBe(409);
  });

  it('H09: el sistema protege al Administrador: no puede revocarse su propio rol (403)', async () => {
    const lista = await request(http).get(`${API}/usuario-rol`).set(auth(tokenAdmin));
    const perfil = await request(http).get(`${API}/auth/perfil`).set(auth(tokenAdmin));
    const propia = lista.body.find(
      (ur: { id_usuario: string; rol: string }) => ur.id_usuario === perfil.body.id && ur.rol === 'ADMINISTRADOR',
    );

    const r = await request(http).delete(`${API}/usuario-rol/${propia.id_usuario_rol}`).set(auth(tokenAdmin));
    expect(r.status).toBe(403);
  });

  it('H10: los roles se asignan con el CRUD usuario-rol (Operador también Supervisor)', async () => {
    const roles = await request(http).get(`${API}/rol`).set(auth(tokenAdmin));
    const supervisor = roles.body.find((r: { nombre: string }) => r.nombre === 'SUPERVISOR');

    const r = await request(http)
      .post(`${API}/usuario-rol`)
      .set(auth(tokenAdmin))
      .send({ id_usuario: op.id, id_rol: supervisor.id_rol });

    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ nombre_usuario: op.username, rol: 'SUPERVISOR', estado: 'ACTIVO' });
  });

  it('H11 (MS4): la auditoría registra los inicios de sesión y solo la ve el Administrador', async () => {
    const a = await request(http).get(`${API}/logs`).set(auth(tokenAdmin)).query({ tipoEvento: 'LOGIN', limit: 200 });
    const s = await request(http).get(`${API}/logs`).set(auth(sup.token));

    expect(a.status).toBe(200);
    expect(a.body.data.some((l: { username: string }) => l.username === op.username)).toBe(true);
    expect(s.status).toBe(403);
  });

  it('H12 (MS4): un filtro de auditoría inválido → 400', async () => {
    const r = await request(http).get(`${API}/logs`).set(auth(tokenAdmin)).query({ tipoEvento: 'BORRAR_TODO' });
    expect(r.status).toBe(400);
  });
});
