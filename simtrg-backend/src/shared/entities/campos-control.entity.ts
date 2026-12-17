// ============================================================
// CLASE BASE: CamposControl
// Columnas de control que tienen todas las tablas excepto
// auditoria (ver database/00_diseno_objetivo.sql). Las entidades
// la extienden para no repetir las siete columnas.
//
// Eliminación lógica: un registro está eliminado cuando
// fecha_eliminacion no es nulo. Los id_usuario_* no son FK.
// ============================================================

import { Column } from 'typeorm';

export abstract class CamposControl {
  @Column({ type: 'timestamptz', default: () => 'now()' })
  fecha_creacion: Date;

  @Column({ type: 'uuid', nullable: true })
  id_usuario_creacion: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_modificacion: Date | null;

  @Column({ type: 'uuid', nullable: true })
  id_usuario_modificacion: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_eliminacion: Date | null;

  @Column({ type: 'uuid', nullable: true })
  id_usuario_eliminacion: string | null;

  @Column({ type: 'varchar', length: 250, nullable: true })
  motivo_eliminacion: string | null;
}
