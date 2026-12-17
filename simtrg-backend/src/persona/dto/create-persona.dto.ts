// ============================================================
// DTO: CreatePersonaDto
// Valida el cuerpo de POST /persona. El ValidationPipe global
// responde HTTP 400 si un campo no cumple sus reglas y descarta
// propiedades no declaradas aquí.
// ============================================================

import {
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePersonaDto {
  @ApiProperty({ example: 'Ana' })
  @IsString()
  @IsNotEmpty({ message: 'Los nombres son obligatorios.' })
  @MaxLength(80)
  nombres: string;

  @ApiProperty({ example: 'Pérez' })
  @IsString()
  @IsNotEmpty({ message: 'Los apellidos son obligatorios.' })
  @MaxLength(80)
  apellidos: string;

  @ApiPropertyOptional({ example: 'Capt.', description: 'Grado militar abreviado' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  grado?: string;

  @ApiPropertyOptional({ example: '1712345678' })
  @IsOptional()
  @Matches(/^[0-9]{10}$/, { message: 'La cédula debe tener exactamente 10 dígitos.' })
  cedula?: string;

  @ApiPropertyOptional({ example: 'ana.perez@ejercito.mil.ec' })
  @IsOptional()
  @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
  @MaxLength(120)
  correo?: string;

  @ApiPropertyOptional({ example: '0991234567' })
  @IsOptional()
  @Matches(/^[0-9+ ]{7,15}$/, { message: 'El teléfono debe tener entre 7 y 15 dígitos.' })
  telefono?: string;

  @ApiPropertyOptional({ example: 'Sección de Operaciones' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  seccion?: string;

  @ApiPropertyOptional({ example: '1990-05-20' })
  @IsOptional()
  @IsDateString({}, { message: 'La fecha de nacimiento debe tener formato AAAA-MM-DD.' })
  fecha_nacimiento?: string;

  @ApiPropertyOptional({ example: 'Halcón' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  chapa?: string;
}
