import { RolUsuario } from '../../core/domain/entities/usuario.entity';

export interface JwtPayload {
  sub: string;          // ID del usuario (usuario.id_usuario)
  username: string;
  rol: RolUsuario;      // Rol principal (el de mayor jerarquía)
  roles?: RolUsuario[]; // Todos los roles activos (usuario_rol). Opcional
                        // para aceptar tokens emitidos antes del cambio.
  iat?: number;         // Issued at (auto-generado por JWT)
  exp?: number;         // Expiration (auto-generado por JWT)
}
