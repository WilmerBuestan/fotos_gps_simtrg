// ============================================================
// MS1 · Identidad y Acceso — Pruebas unitarias de RolService
// Casos R01–R10. Repositorios simulados; patrón AAA.
// ============================================================

import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { RolService } from './rol.service';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from '../usuario-rol/entities/usuario-rol.entity';

// Simula repo.createQueryBuilder()...getCount() devolviendo `total`.
function queryBuilderQueCuenta(total: number) {
  const qb = {
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(total),
  };
  return qb;
}

describe('MS1 · RolService (unitarias con repositorio simulado)', () => {
  let service: RolService;
  const rolRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    merge: jest.fn(),
    update: jest.fn(),
  };
  const usuarioRolRepo = { createQueryBuilder: jest.fn() };

  const actor = '01938a6e-0000-7000-8000-000000000001';
  const rolPropio = { id_rol: 'r-analista', nombre: 'ANALISTA_GEO', estado: 'ACTIVO' } as Rol;
  const rolSistema = { id_rol: 'r-operador', nombre: 'OPERADOR', estado: 'ACTIVO' } as Rol;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RolService,
        { provide: getRepositoryToken(Rol), useValue: rolRepo },
        { provide: getRepositoryToken(UsuarioRol), useValue: usuarioRolRepo },
      ],
    }).compile();
    service = module.get(RolService);
    rolRepo.merge.mockImplementation((r, cambios, control) => Object.assign(r, cambios, control));
    rolRepo.save.mockImplementation(async (r) => r);
  });

  it('R01: crea un rol nuevo con UUID v7', async () => {
    rolRepo.create.mockImplementation((datos) => datos);

    const rol = await service.create({ nombre: 'ANALISTA_GEO' }, actor);

    expect(rol.nombre).toBe('ANALISTA_GEO');
    expect(rol.id_rol).toMatch(/^[0-9a-f-]{36}$/);
    expect(rol.id_usuario_creacion).toBe(actor);
  });

  it('R02: busca un rol inexistente → 404', async () => {
    rolRepo.findOne.mockResolvedValue(null);

    await expect(service.findOne('no-existe')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('R03: permite cambiar solo la descripción de un rol del sistema', async () => {
    rolRepo.findOne.mockResolvedValue({ ...rolSistema });

    const rol = await service.update(rolSistema.id_rol, { descripcion: 'Carga fotos' }, actor);

    expect(rol.descripcion).toBe('Carga fotos');
    expect(rolRepo.save).toHaveBeenCalled();
  });

  it('R04: impide renombrar un rol del sistema (409)', async () => {
    rolRepo.findOne.mockResolvedValue({ ...rolSistema });

    await expect(
      service.update(rolSistema.id_rol, { nombre: 'PILOTO' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(rolRepo.save).not.toHaveBeenCalled();
  });

  it('R05: impide desactivar un rol del sistema (409)', async () => {
    rolRepo.findOne.mockResolvedValue({ ...rolSistema });

    await expect(
      service.update(rolSistema.id_rol, { estado: 'INACTIVO' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('R06: impide eliminar un rol del sistema (409)', async () => {
    rolRepo.findOne.mockResolvedValue(rolSistema);

    await expect(service.remove(rolSistema.id_rol, actor)).rejects.toThrow(
      'OPERADOR es un rol del sistema y no se puede eliminar.',
    );
  });

  it('R07: impide eliminar un rol asignado a usuarios vigentes (409)', async () => {
    rolRepo.findOne.mockResolvedValue(rolPropio);
    usuarioRolRepo.createQueryBuilder.mockReturnValue(queryBuilderQueCuenta(2));

    await expect(service.remove(rolPropio.id_rol, actor)).rejects.toThrow(
      'El rol está asignado a 2 usuario(s). Revóquelo antes de eliminarlo.',
    );
    expect(rolRepo.update).not.toHaveBeenCalled();
  });

  it('R08: elimina lógicamente un rol propio sin asignaciones', async () => {
    rolRepo.findOne.mockResolvedValue(rolPropio);
    usuarioRolRepo.createQueryBuilder.mockReturnValue(queryBuilderQueCuenta(0));

    await service.remove(rolPropio.id_rol, actor);

    expect(rolRepo.update).toHaveBeenCalledWith(
      rolPropio.id_rol,
      expect.objectContaining({ estado: 'INACTIVO', id_usuario_eliminacion: actor }),
    );
  });

  it('R09: lista solo roles vigentes ordenados por nombre', async () => {
    rolRepo.find.mockResolvedValue([rolPropio, rolSistema]);

    const lista = await service.findAll();

    expect(lista).toHaveLength(2);
    expect(rolRepo.find.mock.calls[0][0].order).toEqual({ nombre: 'ASC' });
  });

  it('R10: nombre de rol repetido en la base → 409 con mensaje legible', async () => {
    rolRepo.create.mockImplementation((datos) => datos);
    const driverError = Object.assign(new Error('dup'), { code: '23505', constraint: 'uq_rol_nombre' });
    rolRepo.save.mockRejectedValue(new QueryFailedError('INSERT', [], driverError));

    await expect(service.create({ nombre: 'ANALISTA_GEO' }, actor)).rejects.toThrow(
      'Ya existe un rol con ese nombre (puede estar eliminado).',
    );
  });
});
