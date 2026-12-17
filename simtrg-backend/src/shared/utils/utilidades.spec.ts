// ============================================================
// MS1 · Utilidades compartidas — uuidv7 y traducirErrorDb
// Casos S01–S06.
// ============================================================

import { BadRequestException, ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { uuidv7 } from './uuid-v7';
import { traducirErrorDb } from './errores-db';

function errorPostgres(code: string, constraint?: string): QueryFailedError {
  return new QueryFailedError('SQL', [], Object.assign(new Error(code), { code, constraint }));
}

describe('MS1 · Utilidades (unitarias)', () => {
  it('S01: uuidv7 genera la versión 7 y la variante RFC 4122', () => {
    const id = uuidv7();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('S02: uuidv7 queda ordenado por tiempo de creación', async () => {
    const primero = uuidv7();
    await new Promise((r) => setTimeout(r, 2));
    const segundo = uuidv7();
    expect(primero < segundo).toBe(true);
  });

  it('S03: UNIQUE (23505) → 409 con el mensaje de la restricción', () => {
    expect(() =>
      traducirErrorDb(errorPostgres('23505', 'uq_x'), { uq_x: 'Ya existe.' }),
    ).toThrow(new ConflictException('Ya existe.'));
  });

  it('S04: CHECK (23514) y longitud (22001) → 400', () => {
    expect(() => traducirErrorDb(errorPostgres('23514'))).toThrow(BadRequestException);
    expect(() => traducirErrorDb(errorPostgres('22001'))).toThrow(
      'Algún dato excede la longitud permitida.',
    );
  });

  it('S05: un error que no es de PostgreSQL se propaga sin cambios', () => {
    const original = new Error('fallo de red');
    expect(() => traducirErrorDb(original)).toThrow(original);
  });

  it('S06: FK (23503) → 409 y CHECK sin mensaje propio → texto genérico', () => {
    expect(() => traducirErrorDb(errorPostgres('23503'))).toThrow(
      new ConflictException('El registro está relacionado con otros datos.'),
    );
    expect(() => traducirErrorDb(errorPostgres('23514', 'ck_otro'), {})).toThrow(
      'Algún dato no tiene un formato válido.',
    );
  });
});
