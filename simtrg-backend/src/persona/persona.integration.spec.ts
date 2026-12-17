// ============================================================
// MS1 · Identidad y Acceso — Integración PersonaService + PostgreSQL
// Casos I01–I04 contra la base EXCLUSIVA de pruebas (simtrg_test_db),
// con el esquema real creado por las migraciones (UNIQUE, CHECK,
// eliminación lógica). Requiere: npm run db:test:migrar
// ============================================================

import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PersonaService } from './persona.service';
import { Persona } from './entities/persona.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';
import { cedulaUnica, marcaUnica, opcionesTypeOrmPruebas } from '../../test/bd-pruebas';

describe('MS1 · PersonaService (integración con PostgreSQL de pruebas)', () => {
  let modulo: TestingModule;
  let service: PersonaService;
  let db: DataSource;
  const actor = '01938a6e-0000-7000-8000-000000000001';
  const marca = marcaUnica();
  const creadas: string[] = [];

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(opcionesTypeOrmPruebas()),
        TypeOrmModule.forFeature([Persona, UsuarioOrmEntity]),
      ],
      providers: [PersonaService],
    }).compile();
    service = modulo.get(PersonaService);
    db = modulo.get(DataSource);
  });

  afterAll(async () => {
    if (creadas.length) {
      await db.query('DELETE FROM persona WHERE id_persona = ANY($1)', [creadas]);
    }
    await modulo.close();
  });

  it('I01: guarda una persona y la recupera desde PostgreSQL', async () => {
    // ARRANGE
    const cedula = cedulaUnica();

    // ACT
    const creada = await service.create(
      { nombres: 'Ana', apellidos: `Integración ${marca}`, cedula, correo: `ana.${marca}@ejercito.mil.ec` },
      actor,
    );
    creadas.push(creada.id_persona);
    const leida = await service.findOne(creada.id_persona);

    // ASSERT
    expect(leida).toMatchObject({ cedula, estado: 'ACTIVO', id_usuario_creacion: actor });
    expect(leida.fecha_creacion).toBeInstanceOf(Date); // DEFAULT now() de la tabla
  });

  it('I02: la restricción UNIQUE de la cédula responde 409', async () => {
    const cedula = cedulaUnica();
    const p = await service.create({ nombres: 'Luis', apellidos: `Uno ${marca}`, cedula }, actor);
    creadas.push(p.id_persona);

    await expect(
      service.create({ nombres: 'Otro', apellidos: `Dos ${marca}`, cedula }, actor),
    ).rejects.toThrow(new ConflictException('La cédula ya está registrada para otra persona.'));
  });

  it('I03: la restricción CHECK de la base rechaza una cédula inválida (400)', async () => {
    // El DTO ya valida el formato; aquí se comprueba la segunda barrera: la base.
    await expect(
      service.create({ nombres: 'Mal', apellidos: `Cédula ${marca}`, cedula: '12AB' }, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('I04: la eliminación lógica oculta la persona pero conserva la fila', async () => {
    const p = await service.create({ nombres: 'Eva', apellidos: `Baja ${marca}`, cedula: cedulaUnica() }, actor);
    creadas.push(p.id_persona);

    await service.remove(p.id_persona, actor);

    await expect(service.findOne(p.id_persona)).rejects.toBeInstanceOf(NotFoundException);
    const [fila] = await db.query(
      'SELECT estado, motivo_eliminacion, id_usuario_eliminacion FROM persona WHERE id_persona = $1',
      [p.id_persona],
    );
    expect(fila).toMatchObject({ estado: 'INACTIVO', id_usuario_eliminacion: actor });
    expect(fila.motivo_eliminacion).toContain('Eliminada');
  });
});
