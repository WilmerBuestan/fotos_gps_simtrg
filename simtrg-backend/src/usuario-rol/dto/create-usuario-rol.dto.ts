// ============================================================
// DTO: CreateUsuarioRolDto
// Valida el cuerpo de POST /usuario-rol (asignar un rol).
// ============================================================

import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateUsuarioRolDto {
  @ApiProperty({ description: 'id_usuario de la cuenta' })
  @IsUUID('all', { message: 'id_usuario debe ser un UUID válido.' })
  id_usuario: string;

  @ApiProperty({ description: 'id_rol a asignar' })
  @IsUUID('all', { message: 'id_rol debe ser un UUID válido.' })
  id_rol: string;
}
