// ============================================================
// DTO: FiltroUsuarioRolDto
// Filtros opcionales de GET /usuario-rol?id_usuario=&id_rol=
// ============================================================

import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class FiltroUsuarioRolDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id_usuario?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id_rol?: string;
}
