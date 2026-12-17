// ============================================================
// PUERTO (Interfaz de Repositorio): IUsuarioRepository
// Capa: Core > Domain
// Define el contrato que la infraestructura DEBE implementar.
// El dominio nunca sabe cómo se persisten los datos (aquí: tablas
// persona + usuario + usuario_rol).
// ============================================================

import { UsuarioDomain, RolUsuario } from '../entities/usuario.entity';

export interface CreateUsuarioDto {
  nombre: string;
  apellido: string;
  username: string;
  passwordHash: string;
  rol: RolUsuario;
  tagRfid?: string | null;
  grado?: string | null;
  cedula?: string | null;
  correo?: string | null;
  telefono?: string | null;
  seccion?: string | null;
  actorId?: string | null; // queda en id_usuario_creacion
}

export interface UpdateUsuarioDto {
  // ---- persona ----
  nombre?: string;
  apellido?: string;
  grado?: string | null;
  fechaNacimiento?: Date | null;
  cedula?: string | null;
  chapa?: string | null;
  correo?: string | null;
  telefono?: string | null;
  seccion?: string | null;
  foto?: string | null;
  // ---- usuario ----
  passwordHash?: string;
  activo?: boolean;
  ultimoAcceso?: Date;
  ultimaUbicacionLat?: number;
  ultimaUbicacionLon?: number;
  ultimaUbicacionProvincia?: string;
  ultimaUbicacionCanton?: string;
  ultimaUbicacionParroquia?: string;
  ultimaUbicacionFecha?: Date;
  tagRfid?: string | null;
  // ---- usuario_rol: reemplaza los roles activos por este único rol ----
  rol?: RolUsuario;
  actorId?: string | null; // queda en id_usuario_modificacion
}

export abstract class IUsuarioRepository {
  // Las búsquedas excluyen a los usuarios eliminados lógicamente.
  abstract findById(id: string): Promise<UsuarioDomain | null>;
  abstract findByUsername(username: string): Promise<UsuarioDomain | null>;
  abstract findByTagRfid(tagRfid: string): Promise<UsuarioDomain | null>;
  abstract findAll(): Promise<UsuarioDomain[]>;
  abstract create(data: CreateUsuarioDto): Promise<UsuarioDomain>;
  abstract update(id: string, data: UpdateUsuarioDto): Promise<UsuarioDomain>;
  // Eliminación lógica (fecha_eliminacion), no DELETE físico.
  abstract delete(id: string, actorId?: string | null): Promise<void>;
  // Solo cuentas vigentes: nombre_usuario es único entre no eliminados.
  abstract existsByUsername(username: string): Promise<boolean>;
}
