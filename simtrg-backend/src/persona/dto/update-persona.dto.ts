// ============================================================
// DTO: UpdatePersonaDto
// Valida el cuerpo de PATCH /persona/:id. Reutiliza las reglas de
// CreatePersonaDto pero todos los campos son opcionales.
// ============================================================

import { PartialType } from '@nestjs/swagger';
import { CreatePersonaDto } from './create-persona.dto';

export class UpdatePersonaDto extends PartialType(CreatePersonaDto) {}
