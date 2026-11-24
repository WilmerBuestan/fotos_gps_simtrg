// ============================================================
// ENTIDAD: Persona  →  tabla "persona"
// Datos personales del militar. Es distinta de usuario (cuenta de
// acceso): una persona puede existir sin cuenta, y cada usuario
// pertenece a una sola persona (relación 1 a 0..1).
// Los nombres de las propiedades son los de las columnas.
// ============================================================

import { Entity, PrimaryColumn, Column } from 'typeorm';
import { CamposControl } from '../../shared/entities/campos-control.entity';

@Entity('persona')
export class Persona extends CamposControl {
  @PrimaryColumn('uuid')
  id_persona: string;

  @Column({ type: 'varchar', length: 15, nullable: true })
  grado: string | null;

  @Column({ type: 'varchar', length: 80 })
  nombres: string;

  @Column({ type: 'varchar', length: 80 })
  apellidos: string;

  @Column({ type: 'char', length: 10, nullable: true })
  cedula: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  correo: string | null;

  @Column({ type: 'varchar', length: 15, nullable: true })
  telefono: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  seccion: string | null;

  // TypeORM devuelve las columnas date como texto 'AAAA-MM-DD'.
  @Column({ type: 'date', nullable: true })
  fecha_nacimiento: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  chapa: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  foto: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ACTIVO' })
  estado: string;
}
