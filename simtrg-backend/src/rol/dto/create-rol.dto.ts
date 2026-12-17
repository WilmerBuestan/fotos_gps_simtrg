// ============================================================
// DTO: CreateRolDto
// Valida el cuerpo de POST /rol. El nombre se guarda en
// MAYÚSCULAS y sin espacios a los lados (ej. "ANALISTA").
// ============================================================

import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRolDto {
  @ApiProperty({ example: 'ANALISTA' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: 'El nombre del rol es obligatorio.' })
  @MaxLength(30)
  @Matches(/^[A-ZÁÉÍÓÚÑ_]+$/, {
    message: 'El nombre del rol solo admite letras y guion bajo (ej. ANALISTA_GEO).',
  })
  nombre: string;

  @ApiPropertyOptional({ example: 'Analiza imágenes y genera reportes.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  descripcion?: string;
}
