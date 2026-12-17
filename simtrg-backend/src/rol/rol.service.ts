// ============================================================
// SERVICIO: RolService
// Lógica CRUD de la tabla rol con TypeORM.
// Reglas:
// - Los roles del sistema (OPERADOR, SUPERVISOR, ADMINISTRADOR,
//   BODEGUERO) controlan el acceso a las rutas (@Roles): solo se
//   puede cambiar su descripción.
// - No se elimina un rol que está asignado a usuarios vigentes.
// - DELETE es eliminación lógica.
// ============================================================

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from '../usuario-rol/entities/usuario-rol.entity';
import { RolUsuario } from '../core/domain/entities/usuario.entity';
import { uuidv7 } from '../shared/utils/uuid-v7';
import { traducirErrorDb } from '../shared/utils/errores-db';

const MENSAJES_DB: Record<string, string> = {
  uq_rol_nombre: 'Ya existe un rol con ese nombre (puede estar eliminado).',
};

const ROLES_DEL_SISTEMA: string[] = Object.values(RolUsuario);

@Injectable()
export class RolService {
  constructor(
    @InjectRepository(Rol)
    private readonly rolRepository: Repository<Rol>,
    @InjectRepository(UsuarioRol)
    private readonly usuarioRolRepository: Repository<UsuarioRol>,
  ) {}

  async create(dto: CreateRolDto, actorId: string): Promise<Rol> {
    const rol = this.rolRepository.create({
      ...dto,
      id_rol: uuidv7(),
      id_usuario_creacion: actorId,
    });
    try {
      return await this.rolRepository.save(rol);
    } catch (error) {
      traducirErrorDb(error, MENSAJES_DB);
    }
  }

  findAll(): Promise<Rol[]> {
    return this.rolRepository.find({
      where: { fecha_eliminacion: IsNull() },
      order: { nombre: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Rol> {
    const rol = await this.rolRepository.findOne({
      where: { id_rol: id, fecha_eliminacion: IsNull() },
    });
    if (!rol) {
      throw new NotFoundException(`No existe el rol ${id}.`);
    }
    return rol;
  }

  async update(id: string, dto: UpdateRolDto, actorId: string): Promise<Rol> {
    const rol = await this.findOne(id);

    if (ROLES_DEL_SISTEMA.includes(rol.nombre)) {
      const cambiaNombre = dto.nombre !== undefined && dto.nombre !== rol.nombre;
      const cambiaEstado = dto.estado !== undefined && dto.estado !== rol.estado;
      if (cambiaNombre || cambiaEstado) {
        throw new ConflictException(
          `${rol.nombre} es un rol del sistema: solo se puede cambiar su descripción.`,
        );
      }
    }

    this.rolRepository.merge(rol, dto, {
      fecha_modificacion: new Date(),
      id_usuario_modificacion: actorId,
    });
    try {
      return await this.rolRepository.save(rol);
    } catch (error) {
      traducirErrorDb(error, MENSAJES_DB);
    }
  }

  async remove(id: string, actorId: string): Promise<void> {
    const rol = await this.findOne(id);

    if (ROLES_DEL_SISTEMA.includes(rol.nombre)) {
      throw new ConflictException(`${rol.nombre} es un rol del sistema y no se puede eliminar.`);
    }

    const asignaciones = await this.usuarioRolRepository
      .createQueryBuilder('ur')
      .innerJoin('ur.usuario', 'u')
      .where('ur.id_rol = :id', { id })
      .andWhere("ur.estado = 'ACTIVO'")
      .andWhere('ur.fecha_eliminacion IS NULL')
      .andWhere('u.fecha_eliminacion IS NULL')
      .getCount();
    if (asignaciones > 0) {
      throw new ConflictException(
        `El rol está asignado a ${asignaciones} usuario(s). Revóquelo antes de eliminarlo.`,
      );
    }

    await this.rolRepository.update(rol.id_rol, {
      estado: 'INACTIVO',
      fecha_eliminacion: new Date(),
      id_usuario_eliminacion: actorId,
      motivo_eliminacion: 'Eliminado desde el CRUD de roles.',
    });
  }
}
