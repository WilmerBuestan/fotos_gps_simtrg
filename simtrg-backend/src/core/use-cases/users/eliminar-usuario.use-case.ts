// ============================================================
// CASO DE USO: EliminarUsuario
// Capa: Core > Use Cases > Users
// Solo puede ejecutarlo un ADMINISTRADOR.
// Eliminación LÓGICA (regla del modelo de datos): se marcan
// fecha_eliminacion, id_usuario_eliminacion y motivo_eliminacion en
// usuario y persona, la cuenta queda BLOQUEADA y se libera su
// tarjeta RFID. Las fotos, eventos y préstamos que registró siguen
// apuntando a él, así que no se pierde el historial.
// El nombre de usuario, la cédula y el correo quedan libres para
// un nuevo registro (los índices únicos excluyen a los eliminados).
// ============================================================

import { Injectable, Inject } from '@nestjs/common';
import { IUsuarioRepository } from '../../domain/repositories/usuario.repository';
import {
  UsuarioNoEncontradoException,
  NoPuedeModificarseASiMismoException,
  UltimoAdministradorException,
} from '../../domain/exceptions/domain.exceptions';

@Injectable()
export class EliminarUsuarioUseCase {
  constructor(
    @Inject(IUsuarioRepository)
    private readonly usuarioRepository: IUsuarioRepository,
  ) {}

  async execute(id: string, actorId: string): Promise<void> {
    const usuario = await this.usuarioRepository.findById(id);
    if (!usuario) {
      throw new UsuarioNoEncontradoException(id);
    }

    if (id === actorId) {
      throw new NoPuedeModificarseASiMismoException('eliminar');
    }

    if (usuario.esAdministrador() && usuario.activo) {
      const todos = await this.usuarioRepository.findAll();
      const otrosAdminsActivos = todos.filter(
        (u) => u.id !== id && u.esAdministrador() && u.activo,
      );
      if (otrosAdminsActivos.length === 0) {
        throw new UltimoAdministradorException();
      }
    }

    await this.usuarioRepository.delete(id, actorId);
  }
}
