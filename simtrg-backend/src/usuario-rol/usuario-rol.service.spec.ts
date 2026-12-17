// ============================================================
// MS1 · Identidad y Acceso — Pruebas unitarias de UsuarioRolService
// Casos UR01–UR14: asignar, reactivar y revocar roles respetando
// las reglas del último Administrador. Repositorios simulados.
// ============================================================

import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { UsuarioRolService } from './usuario-rol.service';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { Rol } from '../rol/entities/rol.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';

function queryBuilderQueCuenta(total: number) {
  return {
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(total),
  };
}

describe('MS1 · UsuarioRolService (unitarias con repositorio simulado)', () => {
  let service: UsuarioRolService;
  const urRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const rolRepo = { findOne: jest.fn() };
  const usuarioRepo = { findOne: jest.fn() };

  const admin = 'u-admin';
  const usuario = { id: 'u-ana', username: 'ana.perez' } as UsuarioOrmEntity;
  const rolOperador = { id_rol: 'r-op', nombre: 'OPERADOR', estado: 'ACTIVO' } as Rol;
  const rolAdmin = { id_rol: 'r-adm', nombre: 'ADMINISTRADOR', estado: 'ACTIVO' } as Rol;

  const asignacion = (rol: Rol, idUsuario = usuario.id, estado = 'ACTIVO') =>
    ({
      id_usuario_rol: `ur-${rol.nombre}`,
      id_usuario: idUsuario,
      id_rol: rol.id_rol,
      estado,
      fecha_eliminacion: null,
      fecha_asignacion: new Date('2026-12-01'),
      usuario: { ...usuario, id: idUsuario },
      rol,
    }) as unknown as UsuarioRol;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        UsuarioRolService,
        { provide: getRepositoryToken(UsuarioRol), useValue: urRepo },
        { provide: getRepositoryToken(Rol), useValue: rolRepo },
        { provide: getRepositoryToken(UsuarioOrmEntity), useValue: usuarioRepo },
      ],
    }).compile();
    service = module.get(UsuarioRolService);
  });

  it('UR01: asigna un rol nuevo y la respuesta no expone password_hash', async () => {
    // ARRANGE
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue(rolOperador);
    urRepo.findOne
      .mockResolvedValueOnce(null) // no existe la pareja (usuario, rol)
      .mockResolvedValueOnce(asignacion(rolOperador)); // recarga con relaciones
    urRepo.create.mockImplementation((d) => d);
    urRepo.save.mockImplementation(async (d) => d);

    // ACT
    const r = await service.create({ id_usuario: usuario.id, id_rol: rolOperador.id_rol }, admin);

    // ASSERT
    expect(r).toMatchObject({ nombre_usuario: 'ana.perez', rol: 'OPERADOR', estado: 'ACTIVO' });
    expect(r).not.toHaveProperty('password_hash');
    expect(urRepo.save).toHaveBeenCalledTimes(1);
  });

  it('UR02: usuario inexistente → 404', async () => {
    usuarioRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create({ id_usuario: 'x', id_rol: rolOperador.id_rol }, admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('UR03: rol inactivo → 409', async () => {
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue({ ...rolOperador, estado: 'INACTIVO' });

    await expect(
      service.create({ id_usuario: usuario.id, id_rol: rolOperador.id_rol }, admin),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('UR04: el rol ya está asignado y activo → 409', async () => {
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue(rolOperador);
    urRepo.findOne.mockResolvedValue(asignacion(rolOperador));

    await expect(
      service.create({ id_usuario: usuario.id, id_rol: rolOperador.id_rol }, admin),
    ).rejects.toThrow('El usuario ya tiene asignado el rol OPERADOR.');
  });

  it('UR05: reactiva una asignación revocada en la misma fila (UNIQUE)', async () => {
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue(rolOperador);
    urRepo.findOne
      .mockResolvedValueOnce(asignacion(rolOperador, usuario.id, 'INACTIVO'))
      .mockResolvedValueOnce(asignacion(rolOperador));

    const r = await service.create({ id_usuario: usuario.id, id_rol: rolOperador.id_rol }, admin);

    expect(urRepo.save).not.toHaveBeenCalled();
    expect(urRepo.update).toHaveBeenCalledWith(
      'ur-OPERADOR',
      expect.objectContaining({ estado: 'ACTIVO', fecha_eliminacion: null }),
    );
    expect(r.estado).toBe('ACTIVO');
  });

  it('UR06: un Administrador no puede quitarse su propio rol (403)', async () => {
    urRepo.findOne.mockResolvedValue(asignacion(rolAdmin, admin));

    await expect(service.remove('ur-ADMINISTRADOR', admin)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('UR07: no se puede revocar al último Administrador activo (409)', async () => {
    urRepo.findOne.mockResolvedValue(asignacion(rolAdmin, 'u-otro-admin'));
    urRepo.createQueryBuilder.mockReturnValue(queryBuilderQueCuenta(0));

    await expect(service.remove('ur-ADMINISTRADOR', admin)).rejects.toThrow(
      'Debe quedar al menos un Administrador activo en el sistema.',
    );
    expect(urRepo.update).not.toHaveBeenCalled();
  });

  it('UR08: revoca un rol de Operador con eliminación lógica', async () => {
    urRepo.findOne.mockResolvedValue(asignacion(rolOperador));

    await service.remove('ur-OPERADOR', admin);

    expect(urRepo.update).toHaveBeenCalledWith(
      'ur-OPERADOR',
      expect.objectContaining({ estado: 'INACTIVO', id_usuario_eliminacion: admin }),
    );
  });

  it('UR09: rol inexistente → 404', async () => {
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create({ id_usuario: usuario.id, id_rol: 'r-x' }, admin),
    ).rejects.toThrow('No existe el rol r-x.');
  });

  it('UR10: un error UNIQUE de la base al guardar se traduce a 409', async () => {
    usuarioRepo.findOne.mockResolvedValue(usuario);
    rolRepo.findOne.mockResolvedValue(rolOperador);
    urRepo.findOne.mockResolvedValue(null);
    urRepo.create.mockImplementation((d) => d);
    const driverError = Object.assign(new Error('dup'), { code: '23505', constraint: 'uq_usuario_rol' });
    urRepo.save.mockRejectedValue(new QueryFailedError('INSERT', [], driverError));

    await expect(
      service.create({ id_usuario: usuario.id, id_rol: rolOperador.id_rol }, admin),
    ).rejects.toThrow('El usuario ya tiene asignado ese rol.');
  });

  it('UR11: lista y busca asignaciones (filtro por usuario) sin datos sensibles', async () => {
    urRepo.find.mockResolvedValue([asignacion(rolOperador)]);
    urRepo.findOne.mockResolvedValue(asignacion(rolOperador));

    const lista = await service.findAll({ id_usuario: usuario.id });
    const una = await service.findOne('ur-OPERADOR');

    expect(urRepo.find.mock.calls[0][0].where).toMatchObject({ id_usuario: usuario.id });
    expect(lista[0].rol).toBe('OPERADOR');
    expect(una.nombre_usuario).toBe('ana.perez');
  });

  it('UR12: una asignación inexistente → 404', async () => {
    urRepo.findOne.mockResolvedValue(null);

    await expect(service.findOne('ur-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('UR13: desactivar el rol de otro Administrador es válido si quedan más Administradores', async () => {
    urRepo.findOne.mockResolvedValue(asignacion(rolAdmin, 'u-otro-admin'));
    urRepo.createQueryBuilder.mockReturnValue(queryBuilderQueCuenta(1));

    await service.update('ur-ADMINISTRADOR', { estado: 'INACTIVO' }, admin);

    expect(urRepo.update).toHaveBeenCalledWith(
      'ur-ADMINISTRADOR',
      expect.objectContaining({ estado: 'INACTIVO', id_usuario_modificacion: admin }),
    );
  });

  it('UR14: reactivar una asignación renueva la fecha de asignación', async () => {
    urRepo.findOne.mockResolvedValue(asignacion(rolOperador, usuario.id, 'INACTIVO'));

    await service.update('ur-OPERADOR', { estado: 'ACTIVO' }, admin);

    expect(urRepo.update).toHaveBeenCalledWith(
      'ur-OPERADOR',
      expect.objectContaining({ estado: 'ACTIVO', fecha_asignacion: expect.any(Date) }),
    );
  });
});
