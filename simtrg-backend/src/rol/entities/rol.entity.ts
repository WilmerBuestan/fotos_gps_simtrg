// ============================================================
// ENTIDAD: Rol  →  tabla "rol"
// Catálogo de roles. Se asignan a usuarios mediante usuario_rol
// (relación muchos a muchos rota con tabla intermedia).
// ============================================================

import { Entity, PrimaryColumn, Column } from 'typeorm';
import { CamposControl } from '../../shared/entities/campos-control.entity';

@Entity('rol')
export class Rol extends CamposControl {
  @PrimaryColumn('uuid')
  id_rol: string;

  @Column({ type: 'varchar', length: 30 })
  nombre: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  descripcion: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ACTIVO' })
  estado: string;
}
