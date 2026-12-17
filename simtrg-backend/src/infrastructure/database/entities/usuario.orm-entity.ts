// ============================================================
// ENTIDAD ORM: UsuarioOrmEntity
// Capa: Infrastructure > Database
// Tabla "usuario" (ver database/00_diseno_objetivo.sql): la cuenta de
// acceso. Los datos personales están en "persona" (1:1) y los
// roles en "usuario_rol" (N:M con "rol").
// ============================================================

import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  OneToMany,
  JoinColumn,
  ValueTransformer,
} from 'typeorm';
import { formatearNombreCompleto } from '../../../core/domain/entities/usuario.entity';
import { Persona } from '../../../persona/entities/persona.entity';
import { UsuarioRol } from '../../../usuario-rol/entities/usuario-rol.entity';

// El driver pg devuelve numeric como string; se convierte a number.
const numericANumber: ValueTransformer = {
  to: (valor: number | null | undefined) => valor,
  from: (valor: string | null) => (valor == null ? null : Number.parseFloat(valor)),
};

@Entity('usuario')
export class UsuarioOrmEntity {
  @PrimaryColumn('uuid', { name: 'id_usuario' })
  id: string;

  @Column({ name: 'id_persona', type: 'uuid', unique: true })
  idPersona: string;

  @OneToOne(() => Persona, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_persona' })
  persona: Persona;

  @OneToMany(() => UsuarioRol, (ur) => ur.usuario)
  usuarioRoles: UsuarioRol[];

  @Column({ name: 'nombre_usuario', type: 'varchar', length: 50 })
  username: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'estado_cuenta', type: 'varchar', length: 15, default: 'PENDIENTE' })
  estadoCuenta: string;

  @Column({ name: 'intentos_fallidos', type: 'smallint', default: 0 })
  intentosFallidos: number;

  @Column({ name: 'fecha_ultimo_acceso', type: 'timestamptz', nullable: true })
  ultimoAcceso: Date | null;

  @Column({ name: 'fecha_cambio_clave', type: 'timestamptz', nullable: true })
  fechaCambioClave: Date | null;

  @Column({ name: 'tag_rfid', type: 'varchar', length: 50, nullable: true })
  tagRfid: string | null;

  @Column({ name: 'ultima_ubicacion_lat', type: 'numeric', precision: 9, scale: 6, nullable: true, transformer: numericANumber })
  ultimaUbicacionLat: number | null;

  @Column({ name: 'ultima_ubicacion_lon', type: 'numeric', precision: 9, scale: 6, nullable: true, transformer: numericANumber })
  ultimaUbicacionLon: number | null;

  @Column({ name: 'ultima_ubicacion_provincia', type: 'varchar', length: 60, nullable: true })
  ultimaUbicacionProvincia: string | null;

  @Column({ name: 'ultima_ubicacion_canton', type: 'varchar', length: 60, nullable: true })
  ultimaUbicacionCanton: string | null;

  @Column({ name: 'ultima_ubicacion_parroquia', type: 'varchar', length: 80, nullable: true })
  ultimaUbicacionParroquia: string | null;

  @Column({ name: 'ultima_ubicacion_fecha', type: 'timestamptz', nullable: true })
  ultimaUbicacionFecha: Date | null;

  // ---- Campos de control ----
  @Column({ name: 'fecha_creacion', type: 'timestamptz', default: () => 'now()' })
  fechaCreacion: Date;

  @Column({ name: 'id_usuario_creacion', type: 'uuid', nullable: true })
  idUsuarioCreacion: string | null;

  @Column({ name: 'fecha_modificacion', type: 'timestamptz', nullable: true })
  fechaModificacion: Date | null;

  @Column({ name: 'id_usuario_modificacion', type: 'uuid', nullable: true })
  idUsuarioModificacion: string | null;

  @Column({ name: 'fecha_eliminacion', type: 'timestamptz', nullable: true })
  fechaEliminacion: Date | null;

  @Column({ name: 'id_usuario_eliminacion', type: 'uuid', nullable: true })
  idUsuarioEliminacion: string | null;

  @Column({ name: 'motivo_eliminacion', type: 'varchar', length: 250, nullable: true })
  motivoEliminacion: string | null;
}

// "Grado Apellidos Nombres" de un usuario cargado con su relación
// persona (otros repositorios hacen join a usuario.persona para
// mostrar quién registró una foto, un evento o un préstamo).
export function nombreCompletoUsuarioOrm(
  usuario: UsuarioOrmEntity | null | undefined,
): string | undefined {
  if (!usuario?.persona) return undefined;
  const p = usuario.persona;
  return formatearNombreCompleto(p.grado, p.apellidos, p.nombres);
}
