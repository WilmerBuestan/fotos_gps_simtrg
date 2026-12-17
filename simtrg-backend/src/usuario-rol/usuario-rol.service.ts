// ============================================================
// SERVICIO: UsuarioRolService
// Asigna y revoca roles respetando UNIQUE(id_usuario, id_rol).
// Reglas:
// - Asignar una pareja que ya existe revocada la reactiva; si ya
//   está activa responde 409.
// - El usuario y el rol deben existir y estar vigentes (404).
// - No se puede revocar el rol ADMINISTRADOR propio ni dejar al
//   sistema sin Administradores activos (409).
// - Las respuestas no incluyen datos sensibles del usuario
//   (password_hash): se arma un objeto plano.
// - Un cambio de roles se refleja en el próximo inicio de sesión
//   (los roles van dentro del JWT).
// ============================================================

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CreateUsuarioRolDto } from './dto/create-usuario-rol.dto';
import { UpdateUsuarioRolDto } from './dto/update-usuario-rol.dto';
import { FiltroUsuarioRolDto } from './dto/filtro-usuario-rol.dto';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { Rol } from '../rol/entities/rol.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';
import { RolUsuario } from '../core/domain/entities/usuario.entity';
import { uuidv7 } from '../shared/utils/uuid-v7';
import { traducirErrorDb } from '../shared/utils/errores-db';

export interface UsuarioRolRespuesta {
  id_usuario_rol: string;
  id_usuario: string;
  nombre_usuario: string;
  id_rol: string;
  rol: string;
  fecha_asignacion: Date;
  estado: string;
}

const MENSAJES_DB: Record<string, string> = {
  uq_usuario_rol: 'El usuario ya tiene asignado ese rol.',
};

@Injectable()
export class UsuarioRolService {
  constructor(
    @InjectRepository(UsuarioRol)
    private readonly usuarioRolRepository: Repository<UsuarioRol>,
    @InjectRepository(Rol)
    private readonly rolRepository: Repository<Rol>,
    @InjectRepository(UsuarioOrmEntity)
    private readonly usuarioRepository: Repository<UsuarioOrmEntity>,
  ) {}

  // ---- Mapeo a respuesta (sin password_hash) ----

  private aRespuesta(ur: UsuarioRol): UsuarioRolRespuesta {
    return {
      id_usuario_rol: ur.id_usuario_rol,
      id_usuario: ur.id_usuario,
      nombre_usuario: ur.usuario?.username,
      id_rol: ur.id_rol,
      rol: ur.rol?.nombre,
      fecha_asignacion: ur.fecha_asignacion,
      estado: ur.estado,
    };
  }

  private async buscar(id: string): Promise<UsuarioRol> {
    const ur = await this.usuarioRolRepository.findOne({
      where: { id_usuario_rol: id, fecha_eliminacion: IsNull() },
      relations: ['usuario', 'rol'],
    });
    if (!ur) {
      throw new NotFoundException(`No existe la asignación ${id}.`);
    }
    return ur;
  }

  // Impide quitar el rol ADMINISTRADOR propio o el del último
  // Administrador activo del sistema.
  private async validarRevocacion(ur: UsuarioRol, actorId: string): Promise<void> {
    if (ur.rol?.nombre !== RolUsuario.ADMINISTRADOR || ur.estado !== 'ACTIVO') return;

    if (ur.id_usuario === actorId) {
      throw new ForbiddenException(
        'No puedes quitarte el rol de Administrador. Pide a otro Administrador que lo haga.',
      );
    }

    const otrosAdmins = await this.usuarioRolRepository
      .createQueryBuilder('ur')
      .innerJoin('ur.rol', 'r')
      .innerJoin('ur.usuario', 'u')
      .where('r.nombre = :admin', { admin: RolUsuario.ADMINISTRADOR })
      .andWhere("ur.estado = 'ACTIVO'")
      .andWhere('ur.fecha_eliminacion IS NULL')
      .andWhere('u.fecha_eliminacion IS NULL')
      .andWhere("u.estado_cuenta = 'ACTIVA'")
      .andWhere('ur.id_usuario_rol <> :id', { id: ur.id_usuario_rol })
      .getCount();
    if (otrosAdmins === 0) {
      throw new ConflictException('Debe quedar al menos un Administrador activo en el sistema.');
    }
  }

  // ---- CRUD ----

  async create(dto: CreateUsuarioRolDto, actorId: string): Promise<UsuarioRolRespuesta> {
    const usuario = await this.usuarioRepository.findOne({
      where: { id: dto.id_usuario, fechaEliminacion: IsNull() },
    });
    if (!usuario) {
      throw new NotFoundException(`No existe el usuario ${dto.id_usuario}.`);
    }
    const rol = await this.rolRepository.findOne({
      where: { id_rol: dto.id_rol, fecha_eliminacion: IsNull() },
    });
    if (!rol) {
      throw new NotFoundException(`No existe el rol ${dto.id_rol}.`);
    }
    if (rol.estado !== 'ACTIVO') {
      throw new ConflictException(`El rol ${rol.nombre} está inactivo.`);
    }

    const existente = await this.usuarioRolRepository.findOne({
      where: { id_usuario: dto.id_usuario, id_rol: dto.id_rol },
    });
    const ahora = new Date();

    try {
      if (existente) {
        if (existente.estado === 'ACTIVO' && !existente.fecha_eliminacion) {
          throw new ConflictException(`El usuario ya tiene asignado el rol ${rol.nombre}.`);
        }
        // Reactivar la misma fila (UNIQUE id_usuario, id_rol).
        await this.usuarioRolRepository.update(existente.id_usuario_rol, {
          estado: 'ACTIVO',
          fecha_asignacion: ahora,
          fecha_eliminacion: null,
          id_usuario_eliminacion: null,
          motivo_eliminacion: null,
          fecha_modificacion: ahora,
          id_usuario_modificacion: actorId,
        });
        return this.aRespuesta(await this.buscar(existente.id_usuario_rol));
      }

      const nuevo = await this.usuarioRolRepository.save(
        this.usuarioRolRepository.create({
          id_usuario_rol: uuidv7(),
          id_usuario: dto.id_usuario,
          id_rol: dto.id_rol,
          fecha_asignacion: ahora,
          estado: 'ACTIVO',
          id_usuario_creacion: actorId,
        }),
      );
      return this.aRespuesta(await this.buscar(nuevo.id_usuario_rol));
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      traducirErrorDb(error, MENSAJES_DB);
    }
  }

  async findAll(filtro: FiltroUsuarioRolDto): Promise<UsuarioRolRespuesta[]> {
    const lista = await this.usuarioRolRepository.find({
      where: {
        fecha_eliminacion: IsNull(),
        ...(filtro.id_usuario && { id_usuario: filtro.id_usuario }),
        ...(filtro.id_rol && { id_rol: filtro.id_rol }),
      },
      relations: ['usuario', 'rol'],
      order: { fecha_asignacion: 'DESC' },
    });
    return lista.map((ur) => this.aRespuesta(ur));
  }

  async findOne(id: string): Promise<UsuarioRolRespuesta> {
    return this.aRespuesta(await this.buscar(id));
  }

  async update(id: string, dto: UpdateUsuarioRolDto, actorId: string): Promise<UsuarioRolRespuesta> {
    const ur = await this.buscar(id);
    if (dto.estado === 'INACTIVO') {
      await this.validarRevocacion(ur, actorId);
    }
    await this.usuarioRolRepository.update(id, {
      estado: dto.estado,
      ...(dto.estado === 'ACTIVO' && ur.estado !== 'ACTIVO' && { fecha_asignacion: new Date() }),
      fecha_modificacion: new Date(),
      id_usuario_modificacion: actorId,
    });
    return this.aRespuesta(await this.buscar(id));
  }

  async remove(id: string, actorId: string): Promise<void> {
    const ur = await this.buscar(id);
    await this.validarRevocacion(ur, actorId);
    await this.usuarioRolRepository.update(id, {
      estado: 'INACTIVO',
      fecha_eliminacion: new Date(),
      id_usuario_eliminacion: actorId,
      motivo_eliminacion: 'Rol revocado desde el CRUD de usuario-rol.',
    });
  }
}
