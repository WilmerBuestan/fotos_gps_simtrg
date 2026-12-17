// ============================================================
// MS1 · Identidad y Acceso — Pruebas unitarias de RolesGuard (RBAC)
// Casos G01–G05: mínimo privilegio por rol.
// ============================================================

import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { RolUsuario } from '../../../core/domain/entities/usuario.entity';
import { JwtPayload } from '../../../shared/types/jwt-payload.type';

function contexto(user?: Partial<JwtPayload>): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('MS1 · RolesGuard (unitarias)', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);

  beforeEach(() => jest.resetAllMocks());

  it('G01: una ruta sin @Roles es accesible para cualquier usuario autenticado', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(contexto({ rol: RolUsuario.OPERADOR }))).toBe(true);
  });

  it('G02: permite el acceso si el usuario tiene uno de los roles requeridos', () => {
    reflector.getAllAndOverride.mockReturnValue([RolUsuario.SUPERVISOR, RolUsuario.ADMINISTRADOR]);

    expect(guard.canActivate(contexto({ rol: RolUsuario.SUPERVISOR }))).toBe(true);
  });

  it('G03: deniega (403) a un Operador en una ruta de Supervisor', () => {
    reflector.getAllAndOverride.mockReturnValue([RolUsuario.SUPERVISOR]);

    expect(() => guard.canActivate(contexto({ rol: RolUsuario.OPERADOR }))).toThrow(
      ForbiddenException,
    );
  });

  it('G04: considera todos los roles del usuario, no solo el principal', () => {
    reflector.getAllAndOverride.mockReturnValue([RolUsuario.OPERADOR]);

    const user = { rol: RolUsuario.SUPERVISOR, roles: [RolUsuario.SUPERVISOR, RolUsuario.OPERADOR] };
    expect(guard.canActivate(contexto(user))).toBe(true);
  });

  it('G05: sin usuario en la petición → 403', () => {
    reflector.getAllAndOverride.mockReturnValue([RolUsuario.ADMINISTRADOR]);

    expect(() => guard.canActivate(contexto(undefined))).toThrow('No autenticado.');
  });
});
