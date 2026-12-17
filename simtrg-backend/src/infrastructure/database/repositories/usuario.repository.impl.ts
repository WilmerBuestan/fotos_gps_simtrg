// ============================================================
// ADAPTADOR (Implementación del Puerto): UsuarioRepositoryImpl
// Capa: Infrastructure > Database
// Implementa IUsuarioRepository sobre las tablas:
//   persona  1:1  usuario  N:M  rol   (vía usuario_rol)
// Las escrituras que tocan varias tablas van en una transacción.
// El dominio nunca importa este archivo.
// ============================================================

import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, FindOptionsWhere, IsNull, QueryFailedError } from 'typeorm';
import {
  IUsuarioRepository,
  CreateUsuarioDto,
  UpdateUsuarioDto,
} from '../../../core/domain/repositories/usuario.repository';
import {
  UsuarioDomain,
  RolUsuario,
  EstadoCuenta,
} from '../../../core/domain/entities/usuario.entity';
import { DatoDuplicadoException, DatoInvalidoException } from '../../../core/domain/exceptions/domain.exceptions';
import { uuidv7 } from '../../../shared/utils/uuid-v7';
import { UsuarioOrmEntity } from '../entities/usuario.orm-entity';
import { Persona } from '../../../persona/entities/persona.entity';
import { Rol } from '../../../rol/entities/rol.entity';
import { UsuarioRol } from '../../../usuario-rol/entities/usuario-rol.entity';

const CODIGO_POSTGRES_UNIQUE_VIOLATION = '23505';
const CODIGO_POSTGRES_CHECK_VIOLATION = '23514';

// Restricción CHECK violada → mensaje legible (segunda barrera,
// después del ValidationPipe).
const MENSAJES_INVALIDO: Record<string, string> = {
  ck_persona_cedula: 'La cédula debe tener exactamente 10 dígitos.',
  ck_persona_correo: 'El correo no tiene un formato válido.',
  ck_usuario_ubicacion_lat: 'La latitud debe estar entre -90 y 90.',
  ck_usuario_ubicacion_lon: 'La longitud debe estar entre -180 y 180.',
};

// Restricción UNIQUE violada → mensaje legible para el usuario.
const MENSAJES_DUPLICADO: Record<string, string> = {
  uq_usuario_nombre_usuario: 'El nombre de usuario ya está en uso.',
  uq_usuario_tag_rfid: 'La tarjeta RFID ya está asignada a otro usuario.',
  uq_persona_cedula: 'La cédula ya está registrada para otra persona.',
  uq_persona_correo: 'El correo ya está registrado para otra persona.',
};

const RELACIONES = ['persona', 'usuarioRoles', 'usuarioRoles.rol'];

@Injectable()
export class UsuarioRepositoryImpl implements IUsuarioRepository {
  constructor(private readonly dataSource: DataSource) {}

  private get repo() {
    return this.dataSource.getRepository(UsuarioOrmEntity);
  }

  // ---- Mappers ----

  private toDomain(orm: UsuarioOrmEntity): UsuarioDomain {
    const p = orm.persona;
    const roles = (orm.usuarioRoles ?? [])
      .filter((ur) => ur.estado === 'ACTIVO' && !ur.fecha_eliminacion && ur.rol)
      .map((ur) => ur.rol.nombre as RolUsuario);

    return new UsuarioDomain(
      orm.id,
      p.nombres,
      p.apellidos,
      orm.username,
      orm.passwordHash,
      roles,
      orm.estadoCuenta as EstadoCuenta,
      orm.fechaCreacion,
      orm.fechaModificacion ?? orm.fechaCreacion,
      orm.ultimoAcceso ?? undefined,
      orm.ultimaUbicacionLat ?? undefined,
      orm.ultimaUbicacionLon ?? undefined,
      orm.ultimaUbicacionProvincia ?? undefined,
      orm.ultimaUbicacionCanton ?? undefined,
      orm.ultimaUbicacionParroquia ?? undefined,
      orm.ultimaUbicacionFecha ?? undefined,
      orm.tagRfid ?? undefined,
      p.foto ?? undefined,
      p.grado ?? undefined,
      p.fecha_nacimiento ?? undefined,
      p.cedula ?? undefined,
      p.chapa ?? undefined,
      p.correo ?? undefined,
      p.telefono ?? undefined,
      p.seccion ?? undefined,
      p.id_persona,
    );
  }

  private async buscarUno(where: Partial<Record<keyof UsuarioOrmEntity, unknown>>): Promise<UsuarioDomain | null> {
    const orm = await this.repo.findOne({
      where: { ...where, fechaEliminacion: IsNull() } as FindOptionsWhere<UsuarioOrmEntity>,
      relations: RELACIONES,
    });
    return orm ? this.toDomain(orm) : null;
  }

  // Convierte violaciones UNIQUE (cédula, correo, RFID, username) en
  // HTTP 409 y violaciones CHECK (formatos) en HTTP 400, en vez de 500.
  private async conDuplicadosControlados<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driver = (error as QueryFailedError & { driverError?: { code?: string; constraint?: string } }).driverError ?? error;
        if (driver?.code === CODIGO_POSTGRES_UNIQUE_VIOLATION) {
          throw new DatoDuplicadoException(
            MENSAJES_DUPLICADO[driver.constraint ?? ''] ?? 'Ya existe un registro con esos datos.',
          );
        }
        if (driver?.code === CODIGO_POSTGRES_CHECK_VIOLATION) {
          throw new DatoInvalidoException(
            MENSAJES_INVALIDO[driver.constraint ?? ''] ?? 'Algún dato no tiene un formato válido.',
          );
        }
        if (driver?.code === '22001') {
          throw new DatoInvalidoException('Algún dato excede la longitud permitida.');
        }
      }
      throw error;
    }
  }

  private async idRol(manager: EntityManager, rol: RolUsuario): Promise<string> {
    const encontrado = await manager.findOne(Rol, {
      where: { nombre: rol, estado: 'ACTIVO', fecha_eliminacion: IsNull() },
    });
    if (!encontrado) {
      throw new Error(`El rol ${rol} no existe en la tabla rol.`);
    }
    return encontrado.id_rol;
  }

  // Deja al usuario con un único rol activo (la UI asigna un rol a la
  // vez). Las demás asignaciones pasan a INACTIVO y, si el rol ya se
  // había asignado antes, se reactiva su fila (UNIQUE id_usuario,id_rol).
  private async reemplazarRol(
    manager: EntityManager,
    idUsuario: string,
    rol: RolUsuario,
    actorId: string | null,
  ): Promise<void> {
    const idRol = await this.idRol(manager, rol);
    const ahora = new Date();
    const asignaciones = await manager.find(UsuarioRol, { where: { id_usuario: idUsuario } });

    for (const ur of asignaciones) {
      if (ur.id_rol !== idRol && ur.estado === 'ACTIVO') {
        await manager.update(UsuarioRol, ur.id_usuario_rol, {
          estado: 'INACTIVO',
          fecha_modificacion: ahora,
          id_usuario_modificacion: actorId,
        });
      }
    }

    const existente = asignaciones.find((ur) => ur.id_rol === idRol);
    if (existente) {
      if (existente.estado !== 'ACTIVO' || existente.fecha_eliminacion) {
        await manager.update(UsuarioRol, existente.id_usuario_rol, {
          estado: 'ACTIVO',
          fecha_asignacion: ahora,
          fecha_eliminacion: null,
          id_usuario_eliminacion: null,
          motivo_eliminacion: null,
          fecha_modificacion: ahora,
          id_usuario_modificacion: actorId,
        });
      }
    } else {
      await manager.insert(UsuarioRol, {
        id_usuario_rol: uuidv7(),
        id_usuario: idUsuario,
        id_rol: idRol,
        fecha_asignacion: ahora,
        estado: 'ACTIVO',
        id_usuario_creacion: actorId,
      });
    }
  }

  // ---- Implementaciones ----

  async findById(id: string): Promise<UsuarioDomain | null> {
    return this.buscarUno({ id });
  }

  async findByUsername(username: string): Promise<UsuarioDomain | null> {
    return this.buscarUno({ username });
  }

  async findByTagRfid(tagRfid: string): Promise<UsuarioDomain | null> {
    return this.buscarUno({ tagRfid });
  }

  async findAll(): Promise<UsuarioDomain[]> {
    const orms = await this.repo.find({
      where: { fechaEliminacion: IsNull() },
      relations: RELACIONES,
      order: { fechaCreacion: 'DESC' },
    });
    return orms.map((o) => this.toDomain(o));
  }

  async create(data: CreateUsuarioDto): Promise<UsuarioDomain> {
    const idUsuario = uuidv7();
    const idPersona = uuidv7();
    const actorId = data.actorId ?? null;

    await this.conDuplicadosControlados(() =>
      this.dataSource.transaction(async (manager) => {
        await manager.insert(Persona, {
          id_persona: idPersona,
          nombres: data.nombre,
          apellidos: data.apellido,
          grado: data.grado ?? null,
          cedula: data.cedula ?? null,
          correo: data.correo ?? null,
          telefono: data.telefono ?? null,
          seccion: data.seccion ?? null,
          id_usuario_creacion: actorId,
        });
        await manager.insert(UsuarioOrmEntity, {
          id: idUsuario,
          idPersona,
          username: data.username,
          passwordHash: data.passwordHash,
          // Sin flujo de solicitud todavía: el Administrador crea la
          // cuenta ya habilitada (en la base el valor por defecto es
          // PENDIENTE, según el diagrama de estados).
          estadoCuenta: EstadoCuenta.ACTIVA,
          tagRfid: data.tagRfid ?? null,
          idUsuarioCreacion: actorId,
        });
        await this.reemplazarRol(manager, idUsuario, data.rol, actorId);
      }),
    );

    return (await this.findById(idUsuario))!;
  }

  async update(id: string, data: UpdateUsuarioDto): Promise<UsuarioDomain> {
    const actual = await this.repo.findOne({ where: { id } });
    if (!actual) {
      throw new Error(`Usuario ${id} no existe.`);
    }
    const actorId = data.actorId ?? null;
    const ahora = new Date();

    const cambiosPersona: Partial<Persona> = {
      ...(data.nombre && { nombres: data.nombre }),
      ...(data.apellido && { apellidos: data.apellido }),
      ...(data.grado !== undefined && { grado: data.grado }),
      ...(data.fechaNacimiento !== undefined && {
        fecha_nacimiento: data.fechaNacimiento ? data.fechaNacimiento.toISOString().slice(0, 10) : null,
      }),
      ...(data.cedula !== undefined && { cedula: data.cedula }),
      ...(data.chapa !== undefined && { chapa: data.chapa }),
      ...(data.correo !== undefined && { correo: data.correo }),
      ...(data.telefono !== undefined && { telefono: data.telefono }),
      ...(data.seccion !== undefined && { seccion: data.seccion }),
      ...(data.foto !== undefined && { foto: data.foto }),
    };

    const cambiosUsuario: Partial<UsuarioOrmEntity> = {
      ...(data.passwordHash && { passwordHash: data.passwordHash, fechaCambioClave: ahora }),
      ...(data.activo !== undefined && {
        estadoCuenta: data.activo ? EstadoCuenta.ACTIVA : EstadoCuenta.BLOQUEADA,
        ...(data.activo && { intentosFallidos: 0 }),
      }),
      ...(data.ultimoAcceso && { ultimoAcceso: data.ultimoAcceso }),
      ...(data.ultimaUbicacionLat !== undefined && { ultimaUbicacionLat: data.ultimaUbicacionLat }),
      ...(data.ultimaUbicacionLon !== undefined && { ultimaUbicacionLon: data.ultimaUbicacionLon }),
      ...(data.ultimaUbicacionProvincia !== undefined && { ultimaUbicacionProvincia: data.ultimaUbicacionProvincia }),
      ...(data.ultimaUbicacionCanton !== undefined && { ultimaUbicacionCanton: data.ultimaUbicacionCanton }),
      ...(data.ultimaUbicacionParroquia !== undefined && { ultimaUbicacionParroquia: data.ultimaUbicacionParroquia }),
      ...(data.ultimaUbicacionFecha && { ultimaUbicacionFecha: data.ultimaUbicacionFecha }),
      ...(data.tagRfid !== undefined && { tagRfid: data.tagRfid }),
    };

    await this.conDuplicadosControlados(() =>
      this.dataSource.transaction(async (manager) => {
        if (Object.keys(cambiosPersona).length > 0) {
          await manager.update(Persona, actual.idPersona, {
            ...cambiosPersona,
            fecha_modificacion: ahora,
            id_usuario_modificacion: actorId,
          });
        }
        if (Object.keys(cambiosUsuario).length > 0) {
          await manager.update(UsuarioOrmEntity, id, {
            ...cambiosUsuario,
            fechaModificacion: ahora,
            idUsuarioModificacion: actorId,
          });
        }
        if (data.rol) {
          await this.reemplazarRol(manager, id, data.rol, actorId);
        }
      }),
    );

    const orm = await this.repo.findOne({ where: { id }, relations: RELACIONES });
    return this.toDomain(orm!);
  }

  async delete(id: string, actorId?: string | null): Promise<void> {
    const actual = await this.repo.findOne({ where: { id } });
    if (!actual) return;
    const ahora = new Date();
    const motivo = 'Eliminado desde la gestión de usuarios.';

    await this.dataSource.transaction(async (manager) => {
      await manager.update(UsuarioOrmEntity, id, {
        fechaEliminacion: ahora,
        idUsuarioEliminacion: actorId ?? null,
        motivoEliminacion: motivo,
        estadoCuenta: EstadoCuenta.BLOQUEADA,
        // Libera la tarjeta para poder asignarla a otra persona.
        tagRfid: null,
      });
      await manager.update(Persona, actual.idPersona, {
        fecha_eliminacion: ahora,
        id_usuario_eliminacion: actorId ?? null,
        motivo_eliminacion: motivo,
        estado: 'INACTIVO',
      });
    });
  }

  async existsByUsername(username: string): Promise<boolean> {
    const count = await this.repo.count({ where: { username, fechaEliminacion: IsNull() } });
    return count > 0;
  }
}
