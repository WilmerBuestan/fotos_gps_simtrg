// ============================================================
// DTO: UpdateUsuarioRolDto
// Valida el cuerpo de PATCH /usuario-rol/:id. Solo se cambia el
// estado (revocar = INACTIVO, reactivar = ACTIVO); para asignar
// otro rol se crea otra asignación.
// ============================================================

import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUsuarioRolDto {
  @ApiProperty({ enum: ['ACTIVO', 'INACTIVO'] })
  @IsIn(['ACTIVO', 'INACTIVO'], { message: 'El estado debe ser ACTIVO o INACTIVO.' })
  estado: string;
}
