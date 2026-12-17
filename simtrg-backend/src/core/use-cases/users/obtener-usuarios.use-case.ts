// ============================================================
// CASO DE USO: ObtenerUsuarios
// Capa: Core > Use Cases > Users
// ============================================================

import { Injectable, Inject } from '@nestjs/common';
import { IUsuarioRepository } from '../../domain/repositories/usuario.repository';
import { UsuarioDomain } from '../../domain/entities/usuario.entity';
import { UsuarioNoEncontradoException } from '../../domain/exceptions/domain.exceptions';

export interface UsuarioResponseDto {
  id: string;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  username: string;
  rol: string | null;
  roles: string[];
  estadoCuenta: string;
  activo: boolean;
  ultimoAcceso: Date | undefined;
  createdAt: Date;
  ultimaUbicacionLat: number | undefined;
  ultimaUbicacionLon: number | undefined;
  ultimaUbicacionProvincia: string | undefined;
  ultimaUbicacionCanton: string | undefined;
  ultimaUbicacionParroquia: string | undefined;
  ultimaUbicacionFecha: Date | undefined;
  tagRfid: string | undefined;
  foto: string | undefined;
  grado: string | undefined;
  fechaNacimiento: string | undefined;
  cedula: string | undefined;
  chapa: string | undefined;
  correo: string | undefined;
  telefono: string | undefined;
  seccion: string | undefined;
}

@Injectable()
export class ObtenerUsuariosUseCase {
  constructor(
    @Inject(IUsuarioRepository)
    private readonly usuarioRepository: IUsuarioRepository,
  ) {}

  async findAll(): Promise<UsuarioResponseDto[]> {
    const usuarios = await this.usuarioRepository.findAll();
    return usuarios.map(this.toResponse);
  }

  async findById(id: string): Promise<UsuarioResponseDto> {
    const usuario = await this.usuarioRepository.findById(id);
    if (!usuario) {
      throw new UsuarioNoEncontradoException(id);
    }
    return this.toResponse(usuario);
  }

  private toResponse(usuario: UsuarioDomain): UsuarioResponseDto {
    return {
      id: usuario.id,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      nombreCompleto: usuario.nombreCompleto,
      username: usuario.username,
      rol: usuario.rol,
      roles: usuario.roles,
      estadoCuenta: usuario.estadoCuenta,
      activo: usuario.activo,
      ultimoAcceso: usuario.ultimoAcceso,
      createdAt: usuario.createdAt,
      ultimaUbicacionLat: usuario.ultimaUbicacionLat,
      ultimaUbicacionLon: usuario.ultimaUbicacionLon,
      ultimaUbicacionProvincia: usuario.ultimaUbicacionProvincia,
      ultimaUbicacionCanton: usuario.ultimaUbicacionCanton,
      ultimaUbicacionParroquia: usuario.ultimaUbicacionParroquia,
      ultimaUbicacionFecha: usuario.ultimaUbicacionFecha,
      tagRfid: usuario.tagRfid,
      foto: usuario.foto,
      grado: usuario.grado,
      fechaNacimiento: usuario.fechaNacimiento,
      cedula: usuario.cedula,
      chapa: usuario.chapa,
      correo: usuario.correo,
      telefono: usuario.telefono,
      seccion: usuario.seccion,
    };
  }
}
