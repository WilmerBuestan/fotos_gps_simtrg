// ============================================================
// CASO DE USO: ActualizarUsuario
// Capa: Core > Use Cases > Users
// Solo puede ejecutarlo un ADMINISTRADOR.
// ============================================================

import { Injectable, Inject } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { IUsuarioRepository } from '../../domain/repositories/usuario.repository';
import { RolUsuario } from '../../domain/entities/usuario.entity';
import {
  UsuarioNoEncontradoException,
  NoPuedeModificarseASiMismoException,
  UltimoAdministradorException,
} from '../../domain/exceptions/domain.exceptions';

export interface ActualizarUsuarioInputDto {
  id: string;
  actorId: string;
  nombre?: string;
  apellido?: string;
  nuevaPassword?: string;
  rol?: RolUsuario;
  activo?: boolean;
  tagRfid?: string | null;
  foto?: string | null;
  grado?: string | null;
  fechaNacimiento?: Date | null;
  cedula?: string | null;
  chapa?: string | null;
  correo?: string | null;
  telefono?: string | null;
  seccion?: string | null;
}

export interface ActualizarUsuarioOutputDto {
  id: string;
  nombreCompleto: string;
  username: string;
  rol: string | null;
  roles: string[];
  activo: boolean;
  tagRfid?: string;
  foto?: string;
  grado?: string;
  fechaNacimiento?: string;
  cedula?: string;
  chapa?: string;
  correo?: string;
  telefono?: string;
  seccion?: string;
}

const SALT_ROUNDS = 12;

@Injectable()
export class ActualizarUsuarioUseCase {
  constructor(
    @Inject(IUsuarioRepository)
    private readonly usuarioRepository: IUsuarioRepository,
  ) {}

  async execute(
    input: ActualizarUsuarioInputDto,
  ): Promise<ActualizarUsuarioOutputDto> {
    const usuario = await this.usuarioRepository.findById(input.id);
    if (!usuario) {
      throw new UsuarioNoEncontradoException(input.id);
    }

    const esSobreSiMismo = input.id === input.actorId;

    // Asignar un rol reemplaza los roles activos del usuario: si era
    // ADMINISTRADOR y el nuevo rol es otro, pierde la administración.
    const bajaRol =
      input.rol !== undefined &&
      input.rol !== RolUsuario.ADMINISTRADOR &&
      usuario.esAdministrador();
    const desactiva = input.activo === false && usuario.activo;

    if (esSobreSiMismo && (bajaRol || desactiva)) {
      throw new NoPuedeModificarseASiMismoException(
        desactiva ? 'desactivar' : 'quitarle el rol de Administrador a',
      );
    }

    if (bajaRol || desactiva) {
      await this.asegurarQueQuedeOtroAdministrador(usuario.id);
    }

    const passwordHash = input.nuevaPassword
      ? await bcrypt.hash(input.nuevaPassword, SALT_ROUNDS)
      : undefined;

    const actualizado = await this.usuarioRepository.update(input.id, {
      nombre: input.nombre,
      apellido: input.apellido,
      passwordHash,
      rol: input.rol,
      activo: input.activo,
      tagRfid: input.tagRfid,
      foto: input.foto,
      grado: input.grado,
      fechaNacimiento: input.fechaNacimiento,
      cedula: input.cedula,
      chapa: input.chapa,
      correo: input.correo,
      telefono: input.telefono,
      seccion: input.seccion,
      actorId: input.actorId,
    });

    return {
      id: actualizado.id,
      nombreCompleto: actualizado.nombreCompleto,
      username: actualizado.username,
      rol: actualizado.rol,
      roles: actualizado.roles,
      activo: actualizado.activo,
      tagRfid: actualizado.tagRfid,
      foto: actualizado.foto,
      grado: actualizado.grado,
      fechaNacimiento: actualizado.fechaNacimiento,
      cedula: actualizado.cedula,
      chapa: actualizado.chapa,
      correo: actualizado.correo,
      telefono: actualizado.telefono,
      seccion: actualizado.seccion,
    };
  }

  private async asegurarQueQuedeOtroAdministrador(
    idExcluido: string,
  ): Promise<void> {
    const todos = await this.usuarioRepository.findAll();
    const otrosAdminsActivos = todos.filter(
      (u) =>
        u.id !== idExcluido &&
        u.esAdministrador() &&
        u.activo,
    );
    if (otrosAdminsActivos.length === 0) {
      throw new UltimoAdministradorException();
    }
  }
}
