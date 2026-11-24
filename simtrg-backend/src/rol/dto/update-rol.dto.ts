// ============================================================
// DTO: UpdateRolDto
// Valida el cuerpo de PATCH /rol/:id: nombre y descripción
// opcionales, y estado ACTIVO / INACTIVO.
// ============================================================

import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CreateRolDto } from './create-rol.dto';

export class UpdateRolDto extends PartialType(CreateRolDto) {
  @ApiPropertyOptional({ enum: ['ACTIVO', 'INACTIVO'] })
  @IsOptional()
  @IsIn(['ACTIVO', 'INACTIVO'], { message: 'El estado debe ser ACTIVO o INACTIVO.' })
  estado?: string;
}
