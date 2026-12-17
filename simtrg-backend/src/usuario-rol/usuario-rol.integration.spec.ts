// ============================================================
// MS1 · Identidad y Acceso — Integración Rol + UsuarioRol + PostgreSQL
// Casos I05–I10 contra la base EXCLUSIVA de pruebas. Comprueba las
// consultas reales (JOIN, UNIQUE id_usuario/id_rol, catálogo de roles
// cargado por la migración). Requiere: npm run db:test:migrar
// ============================================================

import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RolService } from '../rol/rol.service';
import { UsuarioRolService } from './usuario-rol.service';
import { Rol } from '../rol/entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { Persona } from '../persona/entities/persona.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';
import { uuidv7 } from '../shared/utils/uuid-v7';
import { marcaUnica, opcionesTypeOrmPruebas } from '../../test/bd-pruebas';

describe('MS1 · Rol y UsuarioRol (integración con PostgreSQL de pruebas)', () => {
  let modulo: TestingModule;
  let roles: RolService;
  let asignaciones: UsuarioRolService;
  let db: DataSource;
  const actor = '01938a6e-0000-7000-8000-000000000001';
  const marca = marcaUnica().toUpperCase().replace(/[^A-Z]/g, 'X');
  const idPersona = uuidv7();
  const idUsuario = uuidv7();
  const rolesCreados: string[] = [];

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(opcionesTypeOrmPruebas()),
        TypeOrmModule.forFeature([Rol, UsuarioRol, UsuarioOrmEntity, Persona]),
      ],
      providers: [RolService, UsuarioRolService],
    }).compile();
    roles = modulo.get(RolService);
    asignaciones = modulo.get(UsuarioRolService);
    db = modulo.get(DataSource);

    // Datos de apoyo: una persona con su cuenta ACTIVA.
    await db.query('INSERT INTO persona (id_persona, nombres, apellidos) VALUES ($1, $2, $3)', [
      idPersona, 'Usuario', `Integración ${marca}`,
    ]);
    await db.query(
      `INSERT INTO usuario (id_usuario, id_persona, nombre_usuario, password_hash, estado_cuenta)
       VALUES ($1, $2, $3, 'hash-de-prueba', 'ACTIVA')`,
      [idUsuario, idPersona, `it.${marca.toLowerCase()}`],
    );
  });

  afterAll(async () => {
    await db.query('DELETE FROM usuario_rol WHERE id_usuario = $1', [idUsuario]);
    await db.query('DELETE FROM usuario WHERE id_usuario = $1', [idUsuario]);
    await db.query('DELETE FROM persona WHERE id_persona = $1', [idPersona]);
    if (rolesCreados.length) await db.query('DELETE FROM rol WHERE id_rol = ANY($1)', [rolesCreados]);
    await modulo.close();
  });

  it('I05: la migración cargó los cuatro roles del sistema', async () => {
    const nombres = (await roles.findAll()).map((r) => r.nombre);

    expect(nombres).toEqual(expect.arrayContaining(['ADMINISTRADOR', 'SUPERVISOR', 'OPERADOR', 'BODEGUERO']));
  });

  it('I06: crea un rol propio y la base rechaza un nombre repetido (409)', async () => {
    const rol = await roles.create({ nombre: `ANALISTA_${marca}` }, actor);
    rolesCreados.push(rol.id_rol);

    await expect(roles.create({ nombre: `ANALISTA_${marca}` }, actor)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('I07: asigna el rol al usuario y lo lista con nombre de usuario y de rol (JOIN)', async () => {
    const [rol] = rolesCreados;

    const r = await asignaciones.create({ id_usuario: idUsuario, id_rol: rol }, actor);
    const lista = await asignaciones.findAll({ id_usuario: idUsuario });

    expect(r).toMatchObject({ nombre_usuario: `it.${marca.toLowerCase()}`, rol: `ANALISTA_${marca}` });
    expect(lista).toHaveLength(1);
  });

  it('I08: no se elimina un rol asignado a un usuario vigente (409)', async () => {
    await expect(roles.remove(rolesCreados[0], actor)).rejects.toThrow(
      'El rol está asignado a 1 usuario(s). Revóquelo antes de eliminarlo.',
    );
  });

  it('I09: revocar y volver a asignar reutiliza la misma fila (UNIQUE id_usuario, id_rol)', async () => {
    const [rol] = rolesCreados;
    const [original] = await asignaciones.findAll({ id_usuario: idUsuario });

    await asignaciones.remove(original.id_usuario_rol, actor);
    const reactivada = await asignaciones.create({ id_usuario: idUsuario, id_rol: rol }, actor);

    expect(reactivada.id_usuario_rol).toBe(original.id_usuario_rol);
    const [{ total }] = await db.query(
      'SELECT count(*)::int AS total FROM usuario_rol WHERE id_usuario = $1 AND id_rol = $2',
      [idUsuario, rol],
    );
    expect(total).toBe(1);
  });

  it('I10: con el rol revocado, el rol propio ya se puede eliminar', async () => {
    const [original] = await asignaciones.findAll({ id_usuario: idUsuario });
    await asignaciones.remove(original.id_usuario_rol, actor);

    await roles.remove(rolesCreados[0], actor);

    const [fila] = await db.query('SELECT estado FROM rol WHERE id_rol = $1', [rolesCreados[0]]);
    expect(fila.estado).toBe('INACTIVO');
  });
});
