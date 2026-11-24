// ============================================================
// SERVICIO: PersonaService
// Lógica CRUD de la tabla persona con TypeORM.
// - Las búsquedas ignoran registros eliminados lógicamente.
// - DELETE no borra la fila: llena los campos de eliminación.
// - No se puede eliminar una persona que tiene cuenta de usuario
//   vigente (primero se elimina la cuenta en /usuarios).
// ============================================================

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { UpdatePersonaDto } from './dto/update-persona.dto';
import { Persona } from './entities/persona.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';
import { uuidv7 } from '../shared/utils/uuid-v7';
import { traducirErrorDb } from '../shared/utils/errores-db';

const MENSAJES_DB: Record<string, string> = {
  uq_persona_cedula: 'La cédula ya está registrada para otra persona.',
  uq_persona_correo: 'El correo ya está registrado para otra persona.',
  ck_persona_cedula: 'La cédula debe tener exactamente 10 dígitos.',
  ck_persona_correo: 'El correo no tiene un formato válido.',
};

@Injectable()
export class PersonaService {
  constructor(
    @InjectRepository(Persona)
    private readonly personaRepository: Repository<Persona>,
    @InjectRepository(UsuarioOrmEntity)
    private readonly usuarioRepository: Repository<UsuarioOrmEntity>,
  ) {}

  async create(dto: CreatePersonaDto, actorId: string): Promise<Persona> {
    const persona = this.personaRepository.create({
      ...dto,
      id_persona: uuidv7(),
      id_usuario_creacion: actorId,
    });
    try {
      return await this.personaRepository.save(persona);
    } catch (error) {
      traducirErrorDb(error, MENSAJES_DB);
    }
  }

  findAll(): Promise<Persona[]> {
    return this.personaRepository.find({
      where: { fecha_eliminacion: IsNull() },
      order: { apellidos: 'ASC', nombres: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Persona> {
    const persona = await this.personaRepository.findOne({
      where: { id_persona: id, fecha_eliminacion: IsNull() },
    });
    if (!persona) {
      throw new NotFoundException(`No existe la persona ${id}.`);
    }
    return persona;
  }

  async update(id: string, dto: UpdatePersonaDto, actorId: string): Promise<Persona> {
    const persona = await this.findOne(id);
    this.personaRepository.merge(persona, dto, {
      fecha_modificacion: new Date(),
      id_usuario_modificacion: actorId,
    });
    try {
      return await this.personaRepository.save(persona);
    } catch (error) {
      traducirErrorDb(error, MENSAJES_DB);
    }
  }

  async remove(id: string, actorId: string): Promise<void> {
    const persona = await this.findOne(id);

    const tieneCuenta = await this.usuarioRepository.count({
      where: { idPersona: id, fechaEliminacion: IsNull() },
    });
    if (tieneCuenta > 0) {
      throw new ConflictException(
        'La persona tiene una cuenta de usuario vigente. Elimine primero la cuenta.',
      );
    }

    await this.personaRepository.update(persona.id_persona, {
      estado: 'INACTIVO',
      fecha_eliminacion: new Date(),
      id_usuario_eliminacion: actorId,
      motivo_eliminacion: 'Eliminada desde el CRUD de personas.',
    });
  }
}
