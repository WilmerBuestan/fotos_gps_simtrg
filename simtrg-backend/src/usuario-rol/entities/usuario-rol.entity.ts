// ============================================================
// ENTIDAD: UsuarioRol  →  tabla "usuario_rol"
// Tabla intermedia que rompe la relación muchos a muchos entre
// usuario y rol. La pareja (id_usuario, id_rol) es única: revocar
// un rol deja la fila en estado INACTIVO y volver a asignarlo la
// reactiva, en vez de crear otra.
// ============================================================

import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { CamposControl } from '../../shared/entities/campos-control.entity';
import { Rol } from '../../rol/entities/rol.entity';
import { UsuarioOrmEntity } from '../../infrastructure/database/entities/usuario.orm-entity';

@Entity('usuario_rol')
export class UsuarioRol extends CamposControl {
  @PrimaryColumn('uuid')
  id_usuario_rol: string;

  @Column({ type: 'uuid' })
  id_usuario: string;

  @ManyToOne(() => UsuarioOrmEntity, (u) => u.usuarioRoles, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_usuario' })
  usuario: UsuarioOrmEntity;

  @Column({ type: 'uuid' })
  id_rol: string;

  @ManyToOne(() => Rol, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_rol' })
  rol: Rol;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  fecha_asignacion: Date;

  @Column({ type: 'varchar', length: 10, default: 'ACTIVO' })
  estado: string;
}
