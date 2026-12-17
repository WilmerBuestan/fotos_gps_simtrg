// ============================================================
// MS2 · Fotos georreferenciadas — pruebas funcionales HTTP (e2e)
// Casos F2-01 … F2-14 sobre la aplicación completa + PostgreSQL/PostGIS
// de pruebas, con imágenes reales (EXIF) de test/fixtures.
// Roles: Operador (carga y corrige lo suyo), Supervisor (consulta y
// mapa de calor), Administrador.
// ============================================================

import * as path from 'path';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { API, ADMIN, Cuenta, crearApp, crearCuenta, iniciarSesion, limpiarCuentas } from './app-e2e';

const fixture = (archivo: string) => path.join(__dirname, 'fixtures', archivo);
const UUID_INEXISTENTE = '01938a6e-9999-7000-8000-000000000999';

interface Foto {
  id: string;
  nombreArchivo: string;
  operadorId: string;
  latitud: number | null;
  longitud: number | null;
  provincia: string | null;
  canton: string | null;
  origenCoordenada: string | null;
}

describe('MS2 · Fotos georreferenciadas (HTTP e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let op1: Cuenta;
  let op2: Cuenta;
  let sup: Cuenta;
  const bearer = (c: Cuenta) => ({ Authorization: `Bearer ${c.token}` });
  const fotos: Record<string, Foto> = {};

  beforeAll(async () => {
    app = await crearApp();
    http = app.getHttpServer();
    const tokenAdmin = await iniciarSesion(app, ADMIN.username, ADMIN.password);
    op1 = await crearCuenta(app, tokenAdmin, 'OPERADOR');
    op2 = await crearCuenta(app, tokenAdmin, 'OPERADOR');
    sup = await crearCuenta(app, tokenAdmin, 'SUPERVISOR');
  });

  afterAll(async () => {
    await limpiarCuentas(app, [op1, op2, sup].filter(Boolean));
    await app.close();
  });

  it('F2-01: cargar fotos sin token → 401', async () => {
    const r = await request(http).post(`${API}/drones/upload`).attach('fotos', fixture('foto_gps_quito.jpg'));
    expect(r.status).toBe(401);
  });

  it('F2-02: el Supervisor no puede cargar fotos → 403', async () => {
    const r = await request(http)
      .post(`${API}/drones/upload`)
      .set(bearer(sup))
      .attach('fotos', fixture('foto_gps_quito.jpg'));
    expect(r.status).toBe(403);
  });

  it('F2-03: el Operador carga un lote: 2 con GPS y 1 sin GPS', async () => {
    const r = await request(http)
      .post(`${API}/drones/upload`)
      .set(bearer(op1))
      .attach('fotos', fixture('foto_gps_quito.jpg'))
      .attach('fotos', fixture('foto_gps_latacunga.jpg'))
      .attach('fotos', fixture('foto_sin_gps.jpg'));

    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ total: 3, exitosos: 2, sinGps: 1, errores: 0 });
  });

  it('F2-04: las coordenadas EXIF se ubican en provincia y cantón con PostGIS', async () => {
    const r = await request(http).get(`${API}/drones`).set(bearer(op1));
    expect(r.status).toBe(200);
    for (const f of r.body as Foto[]) fotos[f.nombreArchivo] = f;

    expect(fotos['foto_gps_quito.jpg']).toMatchObject({ provincia: 'PICHINCHA', origenCoordenada: 'GPS_EXIF' });
    expect(fotos['foto_gps_quito.jpg'].latitud).toBeCloseTo(-0.2201, 4);
    expect(fotos['foto_gps_latacunga.jpg'].provincia).toBe('COTOPAXI');
    expect(fotos['foto_sin_gps.jpg']).toMatchObject({ latitud: null, provincia: null });
  });

  it('F2-05: un archivo que no es imagen JPG/PNG → 400', async () => {
    const r = await request(http)
      .post(`${API}/drones/upload`)
      .set(bearer(op1))
      .attach('fotos', fixture('archivo_texto.txt'), { contentType: 'text/plain' });
    expect(r.status).toBe(400);
  });

  it('F2-06: una carga sin archivos → 400 (no 500)', async () => {
    const r = await request(http).post(`${API}/drones/upload`).set(bearer(op1)).send();
    expect(r.status).toBe(400);
  });

  it('F2-07: cada Operador ve solo sus fotos; el Supervisor ve todas', async () => {
    const deOp2 = await request(http).get(`${API}/drones`).set(bearer(op2));
    const deSup = await request(http).get(`${API}/drones`).set(bearer(sup));

    expect(deOp2.status).toBe(200);
    expect((deOp2.body as Foto[]).some((f) => f.operadorId === op1.id)).toBe(false);
    const idsSup = (deSup.body as Foto[]).map((f) => f.id);
    expect(idsSup).toEqual(expect.arrayContaining([fotos['foto_gps_quito.jpg'].id]));
  });

  it('F2-08: otro Operador no puede asignar coordenadas a una foto ajena → 403', async () => {
    const r = await request(http)
      .patch(`${API}/drones/${fotos['foto_sin_gps.jpg'].id}/coordenadas`)
      .set(bearer(op2))
      .send({ latitud: -0.9352, longitud: -78.6155 });
    expect(r.status).toBe(403);
  });

  it('F2-09: coordenadas fuera de rango → 400 (validación del DTO)', async () => {
    const r = await request(http)
      .patch(`${API}/drones/${fotos['foto_sin_gps.jpg'].id}/coordenadas`)
      .set(bearer(op1))
      .send({ latitud: 200, longitud: -78.6 });
    expect(r.status).toBe(400);
  });

  it('F2-10: el dueño asigna coordenadas manuales y se resuelve la provincia', async () => {
    const r = await request(http)
      .patch(`${API}/drones/${fotos['foto_sin_gps.jpg'].id}/coordenadas`)
      .set(bearer(op1))
      .send({ latitud: -0.9352, longitud: -78.6155 });

    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ origenCoordenada: 'MANUAL', esCoordenadasManual: true, provincia: 'COTOPAXI' });
  });

  it('F2-11: no se sobrescriben coordenadas EXIF → 409', async () => {
    const r = await request(http)
      .patch(`${API}/drones/${fotos['foto_gps_quito.jpg'].id}/coordenadas`)
      .set(bearer(op1))
      .send({ latitud: -1, longitud: -79 });
    expect(r.status).toBe(409);
  });

  it('F2-12: mapa de calor: Supervisor 200 con puntos; Operador 403', async () => {
    const sup200 = await request(http).get(`${API}/drones/heatmap`).set(bearer(sup));
    const op403 = await request(http).get(`${API}/drones/heatmap`).set(bearer(op1));

    expect(sup200.status).toBe(200);
    expect(sup200.body.length).toBeGreaterThan(0);
    expect(sup200.body[0]).toEqual(
      expect.objectContaining({ latitud: expect.any(Number), longitud: expect.any(Number), peso: expect.any(Number) }),
    );
    expect(op403.status).toBe(403);
  });

  it('F2-13: los filtros de fotos exigen sesión (401 sin token, 200 con token)', async () => {
    const sinToken = await request(http).get(`${API}/drones/filtros`);
    const conToken = await request(http).get(`${API}/drones/filtros`).set(bearer(sup));

    expect(sinToken.status).toBe(401);
    expect(conToken.status).toBe(200);
    expect(conToken.body.provincias).toEqual(expect.arrayContaining(['COTOPAXI', 'PICHINCHA']));
  });

  it('F2-14: eliminar: ajena 403, id inválido 400, inexistente 404, propia 200', async () => {
    const id = fotos['foto_gps_latacunga.jpg'].id;

    const ajena = await request(http).delete(`${API}/drones/${id}`).set(bearer(op2));
    const invalido = await request(http).delete(`${API}/drones/no-es-uuid`).set(bearer(op1));
    const inexistente = await request(http).delete(`${API}/drones/${UUID_INEXISTENTE}`).set(bearer(op1));
    const propia = await request(http).delete(`${API}/drones/${id}`).set(bearer(op1));

    expect([ajena.status, invalido.status, inexistente.status, propia.status]).toEqual([403, 400, 404, 200]);
  });
});
