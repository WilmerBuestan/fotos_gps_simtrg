// ============================================================
// MS3 · Eventos tácticos — pruebas funcionales HTTP (e2e)
// Casos F3-01 … F3-14 sobre la aplicación completa + PostgreSQL/PostGIS
// de pruebas: catálogo de tipos de actividad, registro georreferenciado,
// RBAC por propietario, fotos adjuntas y mapa de calor de eventos.
// ============================================================

import * as path from 'path';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { API, ADMIN, Cuenta, crearApp, crearCuenta, iniciarSesion, limpiarCuentas } from './app-e2e';
import { marcaUnica } from './bd-pruebas';

const UUID_INEXISTENTE = '01938a6e-9999-7000-8000-000000000999';

describe('MS3 · Eventos tácticos (HTTP e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let tokenAdmin: string;
  let op1: Cuenta;
  let op2: Cuenta;
  let sup: Cuenta;
  let tipoId: string;
  let eventoId: string;
  let fotoEventoId: string;
  const tiposCreados: string[] = [];
  const nombreTipo = `RECONOCIMIENTO E2E ${marcaUnica()}`;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const bearer = (c: Cuenta) => auth(c.token);
  const evento = (extra: object = {}) => ({
    fechaHora: '2026-11-20T10:30:00.000Z',
    latitud: -0.2201,
    longitud: -78.5123,
    tipoActividadId: tipoId,
    descripcionDetallada: 'Patrulla de reconocimiento en el sector norte',
    ...extra,
  });

  beforeAll(async () => {
    app = await crearApp();
    http = app.getHttpServer();
    tokenAdmin = await iniciarSesion(app, ADMIN.username, ADMIN.password);
    op1 = await crearCuenta(app, tokenAdmin, 'OPERADOR');
    op2 = await crearCuenta(app, tokenAdmin, 'OPERADOR');
    sup = await crearCuenta(app, tokenAdmin, 'SUPERVISOR');
  });

  afterAll(async () => {
    await limpiarCuentas(app, [op1, op2, sup].filter(Boolean));
    if (tiposCreados.length) {
      await app.get(DataSource).query('DELETE FROM tipos_actividad WHERE id = ANY($1)', [tiposCreados]);
    }
    await app.close();
  });

  it('F3-01: solo el Administrador crea tipos de actividad (Operador 403, Admin 201)', async () => {
    const op = await request(http).post(`${API}/catalogos/tipos-actividad`).set(bearer(op1)).send({ nombre: nombreTipo });
    const adm = await request(http).post(`${API}/catalogos/tipos-actividad`).set(auth(tokenAdmin)).send({ nombre: nombreTipo });

    expect(op.status).toBe(403);
    expect(adm.status).toBe(201);
    tipoId = adm.body.id;
    tiposCreados.push(tipoId);
  });

  it('F3-02: un tipo de actividad con nombre repetido → 409', async () => {
    const r = await request(http).post(`${API}/catalogos/tipos-actividad`).set(auth(tokenAdmin)).send({ nombre: nombreTipo });
    expect(r.status).toBe(409);
  });

  it('F3-03: el Operador registra un evento y se ubica en PICHINCHA (PostGIS)', async () => {
    const r = await request(http).post(`${API}/eventos`).set(bearer(op1)).send(evento());

    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ operadorId: op1.id, provincia: 'PICHINCHA', tipoActividadId: tipoId });
    eventoId = r.body.id;
  });

  it('F3-04: el Supervisor no registra eventos → 403; sin token → 401', async () => {
    const s = await request(http).post(`${API}/eventos`).set(bearer(sup)).send(evento());
    const n = await request(http).post(`${API}/eventos`).send(evento());
    expect([s.status, n.status]).toEqual([403, 401]);
  });

  it('F3-05: datos inválidos (latitud 95, sin descripción) → 400', async () => {
    const r = await request(http)
      .post(`${API}/eventos`)
      .set(bearer(op1))
      .send(evento({ latitud: 95, descripcionDetallada: '' }));
    expect(r.status).toBe(400);
  });

  it('F3-06: un tipo de actividad inexistente → 404', async () => {
    const r = await request(http).post(`${API}/eventos`).set(bearer(op1)).send(evento({ tipoActividadId: UUID_INEXISTENTE }));
    expect(r.status).toBe(404);
  });

  it('F3-07: cada Operador ve solo sus eventos; el Supervisor ve todos', async () => {
    const deOp2 = await request(http).get(`${API}/eventos`).set(bearer(op2));
    const deSup = await request(http).get(`${API}/eventos`).set(bearer(sup));

    expect(deOp2.body.some((e: { id: string }) => e.id === eventoId)).toBe(false);
    expect(deSup.body.some((e: { id: string }) => e.id === eventoId)).toBe(true);
  });

  it('F3-08: consultar por id: existente 200, inexistente 404', async () => {
    const ok = await request(http).get(`${API}/eventos/${eventoId}`).set(bearer(sup));
    const no = await request(http).get(`${API}/eventos/${UUID_INEXISTENTE}`).set(bearer(sup));

    expect(ok.status).toBe(200);
    expect(ok.body.tipoActividad?.nombre).toBe(nombreTipo);
    expect(no.status).toBe(404);
  });

  it('F3-09: otro Operador no edita el evento → 403; el dueño sí → 200 y se reubica', async () => {
    const ajeno = await request(http).patch(`${API}/eventos/${eventoId}`).set(bearer(op2)).send({ descripcionDetallada: 'x' });
    const propio = await request(http)
      .patch(`${API}/eventos/${eventoId}`)
      .set(bearer(op1))
      .send({ latitud: -0.9352, longitud: -78.6155 });

    expect(ajeno.status).toBe(403);
    expect(propio.status).toBe(200);
    expect(propio.body.provincia).toBe('COTOPAXI');
  });

  it('F3-10: el dueño adjunta una foto al evento', async () => {
    const r = await request(http)
      .post(`${API}/eventos/${eventoId}/fotos`)
      .set(bearer(op1))
      .attach('fotos', path.join(__dirname, 'fixtures', 'foto_gps_latacunga.jpg'));

    expect(r.status).toBe(201);
    expect(r.body).toHaveLength(1);
    fotoEventoId = r.body[0].id;
  });

  it('F3-11: mapa de calor de eventos: Supervisor 200 con tipo de actividad; Operador 403', async () => {
    const s = await request(http).get(`${API}/eventos/heatmap`).set(bearer(sup)).query({ tipoActividadId: tipoId });
    const o = await request(http).get(`${API}/eventos/heatmap`).set(bearer(op1));

    expect(s.status).toBe(200);
    expect(s.body[0]).toMatchObject({ tipoActividad: nombreTipo, peso: 1 });
    expect(o.status).toBe(403);
  });

  it('F3-12: eliminar la foto adjunta → 204', async () => {
    const r = await request(http).delete(`${API}/eventos/${eventoId}/fotos/${fotoEventoId}`).set(bearer(op1));
    expect(r.status).toBe(204);
  });

  it('F3-13: con el tipo desactivado ya no se registran eventos de ese tipo (404)', async () => {
    const t = await request(http).patch(`${API}/catalogos/tipos-actividad/${tipoId}/toggle`).set(auth(tokenAdmin));
    const e = await request(http).post(`${API}/eventos`).set(bearer(op1)).send(evento());

    expect(t.status).toBe(200);
    expect(t.body.activo).toBe(false);
    expect(e.status).toBe(404);
  });

  it('F3-14: eliminar: ajeno 403, propio 204 y luego ya no existe (404)', async () => {
    const ajeno = await request(http).delete(`${API}/eventos/${eventoId}`).set(bearer(op2));
    const propio = await request(http).delete(`${API}/eventos/${eventoId}`).set(bearer(op1));
    const despues = await request(http).get(`${API}/eventos/${eventoId}`).set(bearer(sup));

    expect([ajeno.status, propio.status, despues.status]).toEqual([403, 204, 404]);
  });
});
