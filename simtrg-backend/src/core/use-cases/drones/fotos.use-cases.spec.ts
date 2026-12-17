// ============================================================
// MS2 · Fotos georreferenciadas — casos de uso y entidad de dominio
// Casos F01–F17. Repositorios y servicios simulados (sin BD ni disco).
// ============================================================

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { BulkUploadFotosUseCase, ArchivoSubido } from './bulk-upload-fotos.use-case';
import { AsignarCoordenadasManualesUseCase } from './asignar-coordenadas.use-case';
import { ObtenerFotosUseCase } from './obtener-fotos.use-case';
import { GetFiltrosUseCase } from './get-filtros.use-case';
import { GenerarHeatmapFotosUseCase } from './generar-heatmap-fotos.use-case';
import { FotoDronDomain, OrigenCoordenada } from '../../domain/entities/foto-dron.entity';
import {
  CargaMasivaVaciaException,
  CoordenadasYaAsignadasException,
} from '../../domain/exceptions/foto-dron.exceptions';
import { IFotoDronRepository } from '../../domain/repositories/foto-dron.repository';
import { IGeografiaRepository } from '../../domain/repositories/geografia.repository';
import { ExifService } from '../../../infrastructure/services/exif.service';
import { ThumbnailService } from '../../../infrastructure/services/thumbnail.service';
import { RolUsuario } from '../../domain/entities/usuario.entity';
import { JwtPayload } from '../../../shared/types/jwt-payload.type';

const operador: JwtPayload = { sub: 'u-op', username: 'op', rol: RolUsuario.OPERADOR };
const otroOperador: JwtPayload = { sub: 'u-op2', username: 'op2', rol: RolUsuario.OPERADOR };
const supervisor: JwtPayload = { sub: 'u-sup', username: 'sup', rol: RolUsuario.SUPERVISOR };

function foto(lat: number | null, lon: number | null, operadorId = 'u-op', provincia: string | null = null) {
  return new FotoDronDomain(
    'f-1', '/up/f.jpg', '/up/thumbs/f.jpg', lat, lon, null, false,
    lat !== null ? OrigenCoordenada.GPS_EXIF : null, operadorId,
    new Date('2026-11-20T10:00:00Z'), 'f.jpg', 1000, provincia,
  );
}

const archivo = (nombre: string): ArchivoSubido => ({
  originalname: nombre, filename: nombre, path: `/up/${nombre}`, size: 2048, mimetype: 'image/jpeg',
});

describe('MS2 · FotoDronDomain (reglas de negocio)', () => {
  it('F01: una foto con GPS no requiere coordenadas manuales', () => {
    expect(foto(-0.22, -78.51).requiereCoordenadasManuales()).toBe(false);
  });

  it('F02: asignar coordenadas manuales a una foto sin GPS marca el origen MANUAL', () => {
    const f = foto(null, null);
    f.asignarCoordenadasManuales(-0.93, -78.61);
    expect(f).toMatchObject({ latitud: -0.93, longitud: -78.61, esCoordenadasManual: true });
    expect(f.origenCoordenada).toBe(OrigenCoordenada.MANUAL);
  });

  it('F03: no se sobrescriben las coordenadas EXIF', () => {
    expect(() => foto(-0.22, -78.51).asignarCoordenadasManuales(0, 0)).toThrow(
      CoordenadasYaAsignadasException,
    );
  });
});

describe('MS2 · BulkUploadFotosUseCase', () => {
  const fotoRepo = { create: jest.fn() };
  const geo = { resolverUbicacion: jest.fn() };
  const exif = { extraer: jest.fn() };
  const miniaturas = { generar: jest.fn() };
  const carga = new BulkUploadFotosUseCase(
    fotoRepo as unknown as IFotoDronRepository,
    geo as unknown as IGeografiaRepository,
    exif as unknown as ExifService,
    miniaturas as unknown as ThumbnailService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    miniaturas.generar.mockImplementation(async (p: string) => p.replace('/up/', '/up/thumbs/'));
    fotoRepo.create.mockImplementation(async (d) => ({ id: `id-${d.nombreArchivo}`, ...d }));
  });

  it('F04: una carga sin archivos se rechaza', async () => {
    await expect(carga.execute([], 'u-op')).rejects.toBeInstanceOf(CargaMasivaVaciaException);
  });

  it('F05: clasifica el lote en exitosas, sin GPS y con error', async () => {
    // ARRANGE: 1 con GPS, 1 sin GPS, 1 que falla al generar la miniatura
    exif.extraer.mockImplementation(async (p: string) =>
      p.includes('gps')
        ? { latitud: -0.2201, longitud: -78.5123, fechaCaptura: new Date('2026-11-20') }
        : { latitud: null, longitud: null, fechaCaptura: null },
    );
    geo.resolverUbicacion.mockResolvedValue({ provincia: 'PICHINCHA', canton: 'QUITO', parroquia: 'IÑAQUITO' });
    miniaturas.generar
      .mockResolvedValueOnce('/up/thumbs/con_gps.jpg')
      .mockResolvedValueOnce('/up/thumbs/sin.jpg')
      .mockRejectedValueOnce(new Error('imagen corrupta'));

    // ACT
    const r = await carga.execute(
      [archivo('con_gps.jpg'), archivo('sin.jpg'), archivo('rota_gps.jpg')],
      'u-op',
    );

    // ASSERT
    expect(r).toMatchObject({ total: 3, exitosos: 1, sinGps: 1, errores: 1 });
    expect(r.resultados[2]).toMatchObject({ estado: 'error', mensaje: 'imagen corrupta' });
  });

  it('F06: guarda provincia/cantón/parroquia resueltos y el origen GPS_EXIF', async () => {
    exif.extraer.mockResolvedValue({ latitud: -0.2201, longitud: -78.5123, fechaCaptura: null });
    geo.resolverUbicacion.mockResolvedValue({ provincia: 'PICHINCHA', canton: 'QUITO', parroquia: 'IÑAQUITO' });

    await carga.execute([archivo('a.jpg')], 'u-op');

    expect(fotoRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        origenCoordenada: OrigenCoordenada.GPS_EXIF,
        operadorId: 'u-op',
        provincia: 'PICHINCHA',
        canton: 'QUITO',
      }),
    );
  });

  it('F07: sin GPS no consulta la geografía y pide asignación manual', async () => {
    exif.extraer.mockResolvedValue({ latitud: null, longitud: null, fechaCaptura: null });

    const r = await carga.execute([archivo('b.jpg')], 'u-op');

    expect(geo.resolverUbicacion).not.toHaveBeenCalled();
    expect(r.resultados[0].mensaje).toContain('asignación manual');
  });
});

describe('MS2 · AsignarCoordenadasManualesUseCase', () => {
  const fotoRepo = { findById: jest.fn(), update: jest.fn() };
  const geo = { resolverUbicacion: jest.fn() };
  const asignar = new AsignarCoordenadasManualesUseCase(
    fotoRepo as unknown as IFotoDronRepository,
    geo as unknown as IGeografiaRepository,
  );

  beforeEach(() => jest.resetAllMocks());

  it('F08: foto inexistente → 404', async () => {
    fotoRepo.findById.mockResolvedValue(null);
    await expect(asignar.execute('x', -0.9, -78.6, operador)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('F09: un Operador no edita fotos de otro Operador (403)', async () => {
    fotoRepo.findById.mockResolvedValue(foto(null, null, 'u-op'));
    await expect(asignar.execute('f-1', -0.9, -78.6, otroOperador)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('F10: asigna coordenadas y guarda la ubicación resuelta', async () => {
    fotoRepo.findById.mockResolvedValue(foto(null, null, 'u-op'));
    geo.resolverUbicacion.mockResolvedValue({ provincia: 'COTOPAXI', canton: 'LATACUNGA', parroquia: 'ELOY ALFARO' });

    await asignar.execute('f-1', -0.9352, -78.6155, operador);

    expect(fotoRepo.update).toHaveBeenCalledWith('f-1', expect.objectContaining({
      latitud: -0.9352, origenCoordenada: OrigenCoordenada.MANUAL, provincia: 'COTOPAXI',
    }));
  });
});

describe('MS2 · ObtenerFotos, filtros y mapa de calor', () => {
  const fotoRepo = {
    findAll: jest.fn(), findByOperador: jest.fn(), findById: jest.fn(),
    delete: jest.fn(), generarHeatmap: jest.fn(),
  };
  const repo = fotoRepo as unknown as IFotoDronRepository;

  beforeEach(() => jest.resetAllMocks());

  it('F11: el Operador solo ve sus fotos; el Supervisor ve todas', async () => {
    const obtener = new ObtenerFotosUseCase(repo);
    await obtener.findAll(operador);
    await obtener.findAll(supervisor);
    expect(fotoRepo.findByOperador).toHaveBeenCalledWith('u-op');
    expect(fotoRepo.findAll).toHaveBeenCalledTimes(1);
  });

  it('F12: un Operador no elimina fotos ajenas (403) y no se borra nada', async () => {
    fotoRepo.findById.mockResolvedValue(foto(-0.2, -78.5, 'u-op'));
    await expect(new ObtenerFotosUseCase(repo).deleteById('f-1', otroOperador)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(fotoRepo.delete).not.toHaveBeenCalled();
  });

  it('F13: los filtros devuelven provincias, operadores y fechas únicos y ordenados', async () => {
    const otroDia = foto(-0.9, -78.6, 'u-a', 'COTOPAXI');
    otroDia.fechaCaptura = new Date('2026-11-25T15:00:00Z');
    fotoRepo.findAll.mockResolvedValue([
      foto(-0.2, -78.5, 'u-b', 'PICHINCHA'),
      otroDia,
      foto(-0.2, -78.5, 'u-b', 'PICHINCHA'),
    ]);

    const f = await new GetFiltrosUseCase(repo).execute();

    expect(f.provincias).toEqual(['COTOPAXI', 'PICHINCHA']);
    expect(f.operadores).toEqual(['u-a', 'u-b']);
    expect(f.fechas).toEqual(['25/11/2026', '20/11/2026']); // la más reciente primero
  });

  it('F14: el mapa de calor delega el filtro al repositorio', async () => {
    fotoRepo.generarHeatmap.mockResolvedValue([{ latitud: -0.2, longitud: -78.5, peso: 3 }]);
    const filtro = { provincia: 'PICHINCHA' };

    const puntos = await new GenerarHeatmapFotosUseCase(repo).execute(filtro);

    expect(fotoRepo.generarHeatmap).toHaveBeenCalledWith(filtro);
    expect(puntos[0].peso).toBe(3);
  });
});

// ---- Casos agregados tras revisar la cobertura inicial (ramas faltantes) ----

describe('MS2 · Caminos adicionales (cobertura de ramas)', () => {
  const fotoRepo = { findById: jest.fn(), update: jest.fn(), delete: jest.fn(), findAll: jest.fn() };
  const geo = { resolverUbicacion: jest.fn() };
  const repo = fotoRepo as unknown as IFotoDronRepository;

  beforeEach(() => jest.resetAllMocks());

  it('F15: coordenadas manuales fuera del Ecuador: se guardan sin provincia', async () => {
    fotoRepo.findById.mockResolvedValue(foto(null, null, 'u-op'));
    geo.resolverUbicacion.mockResolvedValue(null);

    await new AsignarCoordenadasManualesUseCase(repo, geo as unknown as IGeografiaRepository).execute(
      'f-1', 40.4, -3.7, operador,
    );

    expect(fotoRepo.update).toHaveBeenCalledWith('f-1', expect.objectContaining({
      provincia: null, canton: null, parroquia: null,
    }));
  });

  it('F16: eliminar: foto inexistente → 404; el dueño la elimina', async () => {
    const obtener = new ObtenerFotosUseCase(repo);
    fotoRepo.findById.mockResolvedValueOnce(null);
    await expect(obtener.deleteById('x', operador)).rejects.toBeInstanceOf(NotFoundException);

    fotoRepo.findById.mockResolvedValueOnce(foto(-0.2, -78.5, 'u-op'));
    await expect(obtener.deleteById('f-1', operador)).resolves.toEqual({ message: 'Foto eliminada correctamente' });
    expect(fotoRepo.delete).toHaveBeenCalledWith('f-1');
  });

  it('F17: el Supervisor puede eliminar cualquier foto', async () => {
    fotoRepo.findById.mockResolvedValue(foto(-0.2, -78.5, 'u-op'));
    await new ObtenerFotosUseCase(repo).deleteById('f-1', supervisor);
    expect(fotoRepo.delete).toHaveBeenCalled();
  });
});
