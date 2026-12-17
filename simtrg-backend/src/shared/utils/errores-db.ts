// ============================================================
// UTILIDAD: traducirErrorDb
// Convierte errores de PostgreSQL en respuestas HTTP claras para
// los servicios CRUD (persona, rol, usuario-rol):
//   23505 unique_violation        → 409 Conflict
//   23514 check_violation         → 400 Bad Request
//   22001 string_data_right_trunc → 400 Bad Request
//   23503 foreign_key_violation   → 409 Conflict
// El nombre de la restricción violada se busca en `mensajes` para
// responder con un texto legible.
// ============================================================

import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

export function traducirErrorDb(
  error: unknown,
  mensajes: Record<string, string> = {},
): never {
  if (error instanceof QueryFailedError) {
    const driver = (error as QueryFailedError & { driverError?: { code?: string; constraint?: string } }).driverError ?? error;
    const mensaje = mensajes[driver?.constraint ?? ''];
    switch (driver?.code) {
      case '23505':
        throw new ConflictException(mensaje ?? 'Ya existe un registro con esos datos.');
      case '23514':
        throw new BadRequestException(mensaje ?? 'Algún dato no tiene un formato válido.');
      case '22001':
        throw new BadRequestException('Algún dato excede la longitud permitida.');
      case '23503':
        throw new ConflictException(mensaje ?? 'El registro está relacionado con otros datos.');
    }
  }
  throw error;
}
