// ============================================================
// MS3 · Eventos tácticos — casos de uso y entidades de dominio
// Casos E01–E25. Repositorios y servicios simulados (sin BD).
// ============================================================

import { NotFoundException } from '@nestjs/common';
import {
  GestionTiposActividadUseCase,
  RegistrarEventoUseCase,
  ActualizarEventoUseCase,
  ObtenerEventosUseCase,
  EliminarEventoUseCase,
  GenerarHeatmapUseCase,
  SubirFotosEventoUseCase,
  EliminarFotoEventoUseCase,
} from './eventos.use-cases';
import { TipoActividadDomain } from '../../domain/entities/tipo-actividad.entity';
import { EventoTacticoDomain } from '../../domain/entities/evento-tactico.entity';
import { EventoFotoDomain } from '../../domain/entities/evento-foto.entity';
import {
  EventoNoEncontradoException,
  SinPermisosParaEditarException,
  SinPermisosParaEliminarException,
  TipoActividadNoEncontradoException,
  TipoActividadYaExisteException,
} from '../../domain/exceptions/eventos.exceptions';
import {
  IEventoTacticoRepository,
  ITipoActividadRepository,
} from '../../domain/repositories/eventos.repository';
import { IEventoFotoRepository } from '../../domain/repositories/evento-foto.repository';
import { IGeografiaRepository } from '../../domain/repositories/geografia.repository';
import { ThumbnailService } from '../../../infrastructure/services/thumbnail.service';
import { RolUsuario } from '../../domain/entities/usuario.entity';
import { JwtPayload } from '../../../shared/types/jwt-payload.type';

const operador: JwtPayload = { sub: 'u-op', username: 'op', rol: RolUsuario.OPERADOR };
const otroOperador: JwtPayload = { sub: 'u-op2', username: 'op2', rol: RolUsuario.OPERADOR };
const admin: JwtPayload = { sub: 'u-adm', username: 'adm', rol: RolUsuario.ADMINISTRADOR };
const supervisor: JwtPayload = { sub: 'u-sup', username: 'sup', rol: RolUsuario.SUPERVISOR };

const tipo = (activo = true) =>
  new TipoActividadDomain('t-1', 'RECONOCIMIENTO', null, activo, new Date(), new Date());
const evento = (operadorId = 'u-op', fecha = new Date('2026-11-20T10:00:00Z')) =>
  new EventoTacticoDomain('e-1', fecha, -0.22, -78.51, 't-1', 'Patrulla en sector norte', operadorId, new Date(), new Date());

// Repositorios simulados compartidos
const tipoRepo = { findAll: jest.fn(), findById: jest.fn(), findByNombre: jest.fn(), create: jest.fn(), update: jest.fn() };
const eventoRepo = {
  create: jest.fn(), findAll: jest.fn(), findById: jest.fn(), findByOperador: jest.fn(),
  update: jest.fn(), delete: jest.fn(), generarHeatmap: jest.fn(),
};
const fotoRepo = { create: jest.fn(), findByEvento: jest.fn(), findById: jest.fn(), delete: jest.fn() };
const geo = { resolverUbicacion: jest.fn() };
const miniaturas = { generar: jest.fn() };

const T = tipoRepo as unknown as ITipoActividadRepository;
const E = eventoRepo as unknown as IEventoTacticoRepository;
const F = fotoRepo as unknown as IEventoFotoRepository;
const G = geo as unknown as IGeografiaRepository;

beforeEach(() => jest.resetAllMocks());

describe('MS3 · Entidades de dominio', () => {
  it('E01: un evento con fecha futura se reconoce como futuro', () => {
    const futuro = evento('u-op', new Date(Date.now() + 86_400_000));
    expect(futuro.esFuturo()).toBe(true);
    expect(evento().esFuturo()).toBe(false);
  });

  it('E02: un tipo de actividad no se desactiva dos veces', () => {
    const t = tipo(true);
    t.desactivar();
    expect(t.estaActivo()).toBe(false);
    expect(() => t.desactivar()).toThrow("El tipo 'RECONOCIMIENTO' ya está inactivo.");
  });
});

describe('MS3 · GestionTiposActividadUseCase', () => {
  const gestion = new GestionTiposActividadUseCase(T);

  it('E03: no permite crear un tipo con nombre repetido', async () => {
    tipoRepo.findByNombre.mockResolvedValue(tipo());
    await expect(gestion.crear('RECONOCIMIENTO')).rejects.toBeInstanceOf(TipoActividadYaExisteException);
    expect(tipoRepo.create).not.toHaveBeenCalled();
  });

  it('E04: alterna activo/inactivo de un tipo existente', async () => {
    tipoRepo.findById.mockResolvedValue(tipo(true));
    await gestion.toggleActivo('t-1');
    expect(tipoRepo.update).toHaveBeenCalledWith('t-1', { activo: false });
  });

  it('E05: alternar un tipo inexistente → TipoActividadNoEncontrado', async () => {
    tipoRepo.findById.mockResolvedValue(null);
    await expect(gestion.toggleActivo('x')).rejects.toBeInstanceOf(TipoActividadNoEncontradoException);
  });
});

describe('MS3 · Registrar y actualizar eventos', () => {
  const datos = {
    fechaHora: new Date('2026-11-20T10:00:00Z'), latitud: -0.22, longitud: -78.51,
    tipoActividadId: 't-1', descripcionDetallada: 'Patrulla', operadorId: 'u-op',
  };

  it('E06: registra el evento con la ubicación resuelta por PostGIS', async () => {
    tipoRepo.findById.mockResolvedValue(tipo());
    geo.resolverUbicacion.mockResolvedValue({ provincia: 'PICHINCHA', canton: 'QUITO', parroquia: 'IÑAQUITO' });

    await new RegistrarEventoUseCase(E, T, G).execute(datos);

    expect(eventoRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ operadorId: 'u-op', provincia: 'PICHINCHA', canton: 'QUITO' }),
    );
  });

  it('E07: no registra eventos con un tipo de actividad inactivo', async () => {
    tipoRepo.findById.mockResolvedValue(tipo(false));

    await expect(new RegistrarEventoUseCase(E, T, G).execute(datos)).rejects.toBeInstanceOf(
      TipoActividadNoEncontradoException,
    );
    expect(eventoRepo.create).not.toHaveBeenCalled();
  });

  it('E08: un Operador no edita eventos de otro Operador', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));

    await expect(
      new ActualizarEventoUseCase(E, T, G).execute('e-1', { descripcionDetallada: 'x' }, otroOperador),
    ).rejects.toBeInstanceOf(SinPermisosParaEditarException);
  });

  it('E09: al cambiar coordenadas se vuelve a resolver la ubicación', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    geo.resolverUbicacion.mockResolvedValue({ provincia: 'COTOPAXI', canton: 'LATACUNGA', parroquia: null });

    await new ActualizarEventoUseCase(E, T, G).execute('e-1', { latitud: -0.93, longitud: -78.61 }, operador);

    expect(eventoRepo.update).toHaveBeenCalledWith('e-1', expect.objectContaining({ provincia: 'COTOPAXI' }));
  });

  it('E10: el Administrador puede editar eventos de cualquier Operador', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));

    await new ActualizarEventoUseCase(E, T, G).execute('e-1', { descripcionDetallada: 'Revisado' }, admin);

    expect(eventoRepo.update).toHaveBeenCalled();
  });
});

describe('MS3 · Consultar, eliminar y mapa de calor', () => {
  it('E11: el Operador solo ve sus eventos; el Supervisor usa el filtro', async () => {
    const obtener = new ObtenerEventosUseCase(E, F);
    await obtener.findAll(operador);
    await obtener.findAll(supervisor, { provincia: 'PICHINCHA' });
    expect(eventoRepo.findByOperador).toHaveBeenCalledWith('u-op');
    expect(eventoRepo.findAll).toHaveBeenCalledWith({ provincia: 'PICHINCHA' });
  });

  it('E12: el detalle de un evento incluye sus fotos adjuntas', async () => {
    eventoRepo.findById.mockResolvedValue(evento());
    fotoRepo.findByEvento.mockResolvedValue([new EventoFotoDomain('ef-1', 'e-1', '/a', '/b', 'a.jpg', 10, new Date())]);

    const e = await new ObtenerEventosUseCase(E, F).findById('e-1');

    expect(e.fotos).toHaveLength(1);
  });

  it('E13: consultar un evento inexistente → EventoNoEncontrado', async () => {
    eventoRepo.findById.mockResolvedValue(null);
    await expect(new ObtenerEventosUseCase(E, F).findById('x')).rejects.toBeInstanceOf(
      EventoNoEncontradoException,
    );
  });

  it('E14: un Operador no elimina eventos ajenos', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));

    await expect(new EliminarEventoUseCase(E).execute('e-1', otroOperador)).rejects.toBeInstanceOf(
      SinPermisosParaEliminarException,
    );
    expect(eventoRepo.delete).not.toHaveBeenCalled();
  });

  it('E15: el mapa de calor de eventos delega el filtro al repositorio', async () => {
    eventoRepo.generarHeatmap.mockResolvedValue([{ latitud: -0.2, longitud: -78.5, peso: 2, tipoActividad: 'RECONOCIMIENTO' }]);

    const puntos = await new GenerarHeatmapUseCase(E).execute({ tipoActividadId: 't-1' });

    expect(eventoRepo.generarHeatmap).toHaveBeenCalledWith({ tipoActividadId: 't-1' });
    expect(puntos[0].tipoActividad).toBe('RECONOCIMIENTO');
  });
});

describe('MS3 · Fotos adjuntas a eventos', () => {
  it('E16: sube las fotos válidas aunque una falle al generar su miniatura', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    miniaturas.generar.mockResolvedValueOnce('/t/a.jpg').mockRejectedValueOnce(new Error('corrupta'));
    fotoRepo.create.mockImplementation(async (d) => ({ id: 'ef', ...d }));

    const subir = new SubirFotosEventoUseCase(E, F, miniaturas as unknown as ThumbnailService);
    const fotos = await subir.execute(
      'e-1',
      [{ originalname: 'a.jpg', path: '/u/a.jpg', size: 1 }, { originalname: 'b.jpg', path: '/u/b.jpg', size: 1 }],
      operador,
    );

    expect(fotos).toHaveLength(1);
  });

  it('E17: no elimina una foto que pertenece a otro evento (404)', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    fotoRepo.findById.mockResolvedValue(new EventoFotoDomain('ef-9', 'e-OTRO', '/a', '/b', 'a.jpg', 1, new Date()));

    await expect(new EliminarFotoEventoUseCase(E, F).execute('e-1', 'ef-9', operador)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(fotoRepo.delete).not.toHaveBeenCalled();
  });
});

// ---- Casos agregados tras revisar la cobertura inicial (ramas faltantes) ----

describe('MS3 · Caminos adicionales (cobertura de ramas)', () => {
  const gestion = new GestionTiposActividadUseCase(T);

  it('E18: lista tipos activos y crea uno nuevo cuando el nombre está libre', async () => {
    tipoRepo.findByNombre.mockResolvedValue(null);
    tipoRepo.create.mockImplementation(async (d) => ({ id: 't-2', ...d }));

    await gestion.listar();
    const nuevo = await gestion.crear('VIGILANCIA', 'Puesto fijo');

    expect(tipoRepo.findAll).toHaveBeenCalledWith(true);
    expect(nuevo).toMatchObject({ nombre: 'VIGILANCIA' });
  });

  it('E19: reactiva un tipo inactivo', async () => {
    tipoRepo.findById.mockResolvedValue(tipo(false));
    await gestion.toggleActivo('t-1');
    expect(tipoRepo.update).toHaveBeenCalledWith('t-1', { activo: true });
  });

  it('E20: renombrar un tipo: inexistente, nombre ocupado y nombre libre', async () => {
    tipoRepo.findById.mockResolvedValueOnce(null);
    await expect(gestion.actualizar('x', 'OTRO')).rejects.toBeInstanceOf(TipoActividadNoEncontradoException);

    tipoRepo.findById.mockResolvedValue(tipo());
    tipoRepo.findByNombre.mockResolvedValueOnce(tipo());
    await expect(gestion.actualizar('t-1', 'PATRULLA')).rejects.toBeInstanceOf(TipoActividadYaExisteException);

    tipoRepo.findByNombre.mockResolvedValueOnce(null);
    await gestion.actualizar('t-1', 'PATRULLA', 'Recorrido');
    expect(tipoRepo.update).toHaveBeenCalledWith('t-1', { nombre: 'PATRULLA', descripcion: 'Recorrido' });
  });

  it('E21: un tipo inactivo no se vuelve a activar dos veces', () => {
    expect(() => tipo(true).activar()).toThrow("El tipo 'RECONOCIMIENTO' ya está activo.");
  });

  it('E22: actualizar un evento inexistente o con un tipo inactivo se rechaza', async () => {
    const actualizar = new ActualizarEventoUseCase(E, T, G);
    eventoRepo.findById.mockResolvedValueOnce(null);
    await expect(actualizar.execute('x', {}, operador)).rejects.toBeInstanceOf(EventoNoEncontradoException);

    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    tipoRepo.findById.mockResolvedValue(tipo(false));
    await expect(actualizar.execute('e-1', { tipoActividadId: 't-1' }, operador)).rejects.toBeInstanceOf(
      TipoActividadNoEncontradoException,
    );
    expect(eventoRepo.update).not.toHaveBeenCalled();
  });

  it('E23: subir fotos a un evento inexistente o ajeno se rechaza', async () => {
    const subir = new SubirFotosEventoUseCase(E, F, miniaturas as unknown as ThumbnailService);
    eventoRepo.findById.mockResolvedValueOnce(null);
    await expect(subir.execute('x', [], operador)).rejects.toBeInstanceOf(EventoNoEncontradoException);

    eventoRepo.findById.mockResolvedValueOnce(evento('u-op'));
    await expect(subir.execute('e-1', [], otroOperador)).rejects.toBeInstanceOf(SinPermisosParaEditarException);
  });

  it('E24: elimina la foto del evento y sus archivos del disco', async () => {
    const fs = jest.requireActual<typeof import('fs')>('fs');
    const os = jest.requireActual<typeof import('os')>('os');
    const path = jest.requireActual<typeof import('path')>('path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simtrg-e24-'));
    const original = path.join(dir, 'a.jpg');
    const miniatura = path.join(dir, 'a_thumb.jpg');
    fs.writeFileSync(original, 'x');
    fs.writeFileSync(miniatura, 'x');
    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    fotoRepo.findById.mockResolvedValue(new EventoFotoDomain('ef-1', 'e-1', original, miniatura, 'a.jpg', 1, new Date()));

    await new EliminarFotoEventoUseCase(E, F).execute('e-1', 'ef-1', operador);

    expect(fotoRepo.delete).toHaveBeenCalledWith('ef-1');
    expect(fs.existsSync(original) || fs.existsSync(miniatura)).toBe(false);
  });

  it('E25: un evento eliminado por su dueño y la antigüedad en días', async () => {
    eventoRepo.findById.mockResolvedValue(evento('u-op'));
    await new EliminarEventoUseCase(E).execute('e-1', operador);
    expect(eventoRepo.delete).toHaveBeenCalledWith('e-1');

    const haceTresDias = evento('u-op', new Date(Date.now() - 3 * 86_400_000));
    expect(haceTresDias.antiguedadEnDias()).toBe(3);
    expect(haceTresDias.tieneCoordenadas()).toBe(true);
  });
});
