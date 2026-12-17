// ============================================================
// MS1 · Identidad y Acceso — Pruebas unitarias de PersonaService
// Patrón AAA (Arrange, Act, Assert). Los repositorios TypeORM se
// sustituyen por objetos simulados (mocks): no se usa PostgreSQL.
// Matriz de casos: C01–C10 (ver informe).
// ============================================================

import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { PersonaService } from './persona.service';
import { Persona } from './entities/persona.entity';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';

// Error de PostgreSQL tal como lo entrega TypeORM (código + restricción).
function errorPostgres(code: string, constraint: string): QueryFailedError {
  const driverError = Object.assign(new Error(code), { code, constraint });
  return new QueryFailedError('INSERT ...', [], driverError);
}

describe('MS1 · PersonaService (unitarias con repositorio simulado)', () => {
  let service: PersonaService;
  const personaRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    merge: jest.fn(),
    update: jest.fn(),
  };
  const usuarioRepo = { count: jest.fn() };

  const actor = '01938a6e-0000-7000-8000-000000000001';
  const id = '01938a6e-1111-7000-8000-000000000002';
  const dto: CreatePersonaDto = {
    grado: 'Capt.',
    nombres: 'Ana',
    apellidos: 'Pérez',
    cedula: '1712345678',
    correo: 'ana.perez@ejercito.mil.ec',
    telefono: '0991234567',
  };
  const persona = { id_persona: id, estado: 'ACTIVO', ...dto } as Persona;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PersonaService,
        { provide: getRepositoryToken(Persona), useValue: personaRepo },
        { provide: getRepositoryToken(UsuarioOrmEntity), useValue: usuarioRepo },
      ],
    }).compile();
    service = module.get(PersonaService);
  });

  it('C01: crea una persona con UUID v7 y registra quién la creó', async () => {
    // ARRANGE
    personaRepo.create.mockImplementation((datos) => datos);
    personaRepo.save.mockImplementation(async (p) => p);

    // ACT
    const resultado = await service.create(dto, actor);

    // ASSERT
    const enviado = personaRepo.create.mock.calls[0][0];
    expect(enviado.id_persona).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(enviado.id_usuario_creacion).toBe(actor);
    expect(personaRepo.save).toHaveBeenCalledTimes(1);
    expect(resultado.cedula).toBe('1712345678');
  });

  it('C02: cédula duplicada → 409 con mensaje legible', async () => {
    // ARRANGE
    personaRepo.create.mockReturnValue(persona);
    personaRepo.save.mockRejectedValue(errorPostgres('23505', 'uq_persona_cedula'));

    // ACT + ASSERT
    await expect(service.create(dto, actor)).rejects.toThrow(
      new ConflictException('La cédula ya está registrada para otra persona.'),
    );
  });

  it('C03: lista solo personas vigentes ordenadas por apellidos y nombres', async () => {
    // ARRANGE
    personaRepo.find.mockResolvedValue([persona]);

    // ACT
    const lista = await service.findAll();

    // ASSERT
    expect(lista).toEqual([persona]);
    const opciones = personaRepo.find.mock.calls[0][0];
    expect(opciones.where).toHaveProperty('fecha_eliminacion');
    expect(opciones.order).toEqual({ apellidos: 'ASC', nombres: 'ASC' });
  });

  it('C04: devuelve una lista vacía si no hay personas', async () => {
    personaRepo.find.mockResolvedValue([]);

    const lista = await service.findAll();

    expect(lista).toEqual([]);
  });

  it('C05: encuentra una persona vigente por su UUID', async () => {
    personaRepo.findOne.mockResolvedValue(persona);

    const encontrada = await service.findOne(id);

    expect(encontrada).toBe(persona);
    expect(personaRepo.findOne.mock.calls[0][0].where.id_persona).toBe(id);
  });

  it('C06: rechaza un UUID que no existe (404)', async () => {
    personaRepo.findOne.mockResolvedValue(null);

    await expect(service.findOne(id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('C07: actualiza el teléfono y registra fecha y usuario de modificación', async () => {
    // ARRANGE
    personaRepo.findOne.mockResolvedValue({ ...persona });
    personaRepo.merge.mockImplementation((p, cambios, control) => Object.assign(p, cambios, control));
    personaRepo.save.mockImplementation(async (p) => p);

    // ACT
    const actualizada = await service.update(id, { telefono: '0987654321' }, actor);

    // ASSERT
    expect(actualizada.telefono).toBe('0987654321');
    expect(actualizada.id_usuario_modificacion).toBe(actor);
    expect(actualizada.fecha_modificacion).toBeInstanceOf(Date);
  });

  it('C08: no actualiza si la persona no existe', async () => {
    personaRepo.findOne.mockResolvedValue(null);

    await expect(service.update(id, { telefono: '0987654321' }, actor)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(personaRepo.save).not.toHaveBeenCalled();
  });

  it('C09: elimina lógicamente (no borra la fila) una persona sin cuenta', async () => {
    // ARRANGE
    personaRepo.findOne.mockResolvedValue(persona);
    usuarioRepo.count.mockResolvedValue(0);

    // ACT
    await service.remove(id, actor);

    // ASSERT
    expect(personaRepo.update).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        estado: 'INACTIVO',
        id_usuario_eliminacion: actor,
        fecha_eliminacion: expect.any(Date),
      }),
    );
  });

  it('C10: no elimina una persona con cuenta de usuario vigente (409)', async () => {
    personaRepo.findOne.mockResolvedValue(persona);
    usuarioRepo.count.mockResolvedValue(1);

    await expect(service.remove(id, actor)).rejects.toBeInstanceOf(ConflictException);
    expect(personaRepo.update).not.toHaveBeenCalled();
  });
});
