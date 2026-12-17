// ============================================================
// MS1 · Identidad y Acceso — Pruebas unitarias de LoginUseCase
// Casos L01–L07. El repositorio y la auditoría son simulados; el
// JWT se firma con un JwtService real para revisar su contenido.
// ============================================================

import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { LoginUseCase } from './login.use-case';
import { IUsuarioRepository } from '../../domain/repositories/usuario.repository';
import { IGeografiaRepository } from '../../domain/repositories/geografia.repository';
import { RegistrarLogUseCase } from '../auditoria/registrar-log.use-case';
import { EstadoCuenta, UsuarioDomain } from '../../domain/entities/usuario.entity';
import {
  CredencialesInvalidasException,
  UsuarioInactivoException,
  UsuarioSinRolException,
} from '../../domain/exceptions/domain.exceptions';

const CLAVE = randomBytes(12).toString('base64url'); // distinta en cada ejecución
const HASH = bcrypt.hashSync(CLAVE, 4); // costo bajo: solo para pruebas

function usuario(roles: string[], estado = EstadoCuenta.ACTIVA): UsuarioDomain {
  return new UsuarioDomain(
    'u-1', 'Ana', 'Pérez', 'ana.perez', HASH, roles, estado,
    new Date(), new Date(),
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, 'Capt.',
  );
}

describe('MS1 · LoginUseCase (unitarias)', () => {
  const jwt = new JwtService({ secret: 'secreto_solo_para_pruebas', signOptions: { expiresIn: '8h' } });
  const usuarioRepo = { findByUsername: jest.fn(), update: jest.fn() };
  const geografiaRepo = { resolverUbicacion: jest.fn() };
  const auditoria = { execute: jest.fn() };
  let login: LoginUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    login = new LoginUseCase(
      usuarioRepo as unknown as IUsuarioRepository,
      geografiaRepo as unknown as IGeografiaRepository,
      jwt,
      auditoria as unknown as RegistrarLogUseCase,
    );
  });

  it('L01: credenciales correctas → JWT con sub, rol principal y roles', async () => {
    // ARRANGE
    usuarioRepo.findByUsername.mockResolvedValue(usuario(['OPERADOR', 'SUPERVISOR']));

    // ACT
    const r = await login.execute({ username: 'ana.perez', password: CLAVE });

    // ASSERT
    const payload = jwt.verify(r.accessToken);
    expect(payload).toMatchObject({ sub: 'u-1', username: 'ana.perez', rol: 'SUPERVISOR' });
    expect(payload.roles).toEqual(['OPERADOR', 'SUPERVISOR']);
    expect(r.usuario.nombreCompleto).toBe('Capt. Pérez Ana');
  });

  it('L02: usuario inexistente → CredencialesInvalidas (no revela si existe)', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(null);

    await expect(login.execute({ username: 'nadie', password: CLAVE })).rejects.toBeInstanceOf(
      CredencialesInvalidasException,
    );
  });

  it('L03: contraseña incorrecta → CredencialesInvalidas y no registra acceso', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(usuario(['OPERADOR']));

    await expect(
      login.execute({ username: 'ana.perez', password: `${CLAVE}-incorrecta` }),
    ).rejects.toBeInstanceOf(CredencialesInvalidasException);
    expect(usuarioRepo.update).not.toHaveBeenCalled();
    expect(auditoria.execute).not.toHaveBeenCalled();
  });

  it('L04: cuenta bloqueada → UsuarioInactivo', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(usuario(['OPERADOR'], EstadoCuenta.BLOQUEADA));

    await expect(login.execute({ username: 'ana.perez', password: CLAVE })).rejects.toBeInstanceOf(
      UsuarioInactivoException,
    );
  });

  it('L05: cuenta sin roles activos → UsuarioSinRol', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(usuario([]));

    await expect(login.execute({ username: 'ana.perez', password: CLAVE })).rejects.toBeInstanceOf(
      UsuarioSinRolException,
    );
  });

  it('L06: registra el inicio de sesión en la auditoría', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(usuario(['OPERADOR']));

    await login.execute({ username: 'ana.perez', password: CLAVE, ip: '10.0.0.5' });

    expect(auditoria.execute).toHaveBeenCalledWith(
      expect.objectContaining({ tipoEvento: 'LOGIN', usuarioId: 'u-1', ip: '10.0.0.5', exitoso: true }),
    );
  });

  it('L07: con coordenadas guarda la última ubicación resuelta por PostGIS', async () => {
    usuarioRepo.findByUsername.mockResolvedValue(usuario(['OPERADOR']));
    geografiaRepo.resolverUbicacion.mockResolvedValue({
      provincia: 'PICHINCHA', canton: 'QUITO', parroquia: 'IÑAQUITO',
    });

    await login.execute({ username: 'ana.perez', password: CLAVE, latitud: -0.18, longitud: -78.48 });

    expect(usuarioRepo.update).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ ultimaUbicacionLat: -0.18, ultimaUbicacionProvincia: 'PICHINCHA' }),
    );
  });
});
