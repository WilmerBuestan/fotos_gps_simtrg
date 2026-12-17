// ============================================================
// FILTRO GLOBAL: DomainExceptionFilter
// Convierte excepciones de dominio en respuestas HTTP apropiadas.
// Mantiene el dominio desacoplado de HTTP.
// ============================================================

import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import {
  DomainException,
  UsuarioNoEncontradoException,
  UsernameYaExisteException,
  CredencialesInvalidasException,
  UsuarioInactivoException,
  AccesoNoAutorizadoException,
  NoPuedeModificarseASiMismoException,
  UltimoAdministradorException,
  UsuarioConRegistrosAsociadosException,
  DatoDuplicadoException,
  UsuarioSinRolException,
} from '../../../core/domain/exceptions/domain.exceptions';
import {
  EventoNoEncontradoException,
  TipoActividadNoEncontradoException,
  TipoActividadYaExisteException,
  SinPermisosParaEditarException,
  SinPermisosParaEliminarException,
} from '../../../core/domain/exceptions/eventos.exceptions';
import { CoordenadasYaAsignadasException } from '../../../core/domain/exceptions/foto-dron.exceptions';

// MS2 (fotos) y MS3 (eventos): excepción de dominio → estado HTTP.
// Sin esta tabla caían todas en 400 (hallazgo de las pruebas e2e).
const ESTADOS_FOTOS_EVENTOS: Array<[new (...args: never[]) => DomainException, HttpStatus]> = [
  [EventoNoEncontradoException, HttpStatus.NOT_FOUND],
  [TipoActividadNoEncontradoException, HttpStatus.NOT_FOUND],
  [TipoActividadYaExisteException, HttpStatus.CONFLICT],
  [SinPermisosParaEditarException, HttpStatus.FORBIDDEN],
  [SinPermisosParaEliminarException, HttpStatus.FORBIDDEN],
  [CoordenadasYaAsignadasException, HttpStatus.CONFLICT],
];

@Catch(DomainException)
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: DomainException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest();

    const status = this.getHttpStatus(exception);

    this.logger.warn(
      `[${exception.name}] ${exception.message} | ${request.method} ${request.url}`,
    );

    response.status(status).json({
      statusCode: status,
      error: exception.name,
      message: exception.message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private getHttpStatus(exception: DomainException): number {
    if (exception instanceof UsuarioNoEncontradoException) {
      return HttpStatus.NOT_FOUND;
    }
    if (exception instanceof UsernameYaExisteException) {
      return HttpStatus.CONFLICT;
    }
    if (exception instanceof CredencialesInvalidasException) {
      return HttpStatus.UNAUTHORIZED;
    }
    if (exception instanceof UsuarioInactivoException) {
      return HttpStatus.FORBIDDEN;
    }
    if (exception instanceof AccesoNoAutorizadoException) {
      return HttpStatus.FORBIDDEN;
    }
    if (exception instanceof NoPuedeModificarseASiMismoException) {
      return HttpStatus.FORBIDDEN;
    }
    if (exception instanceof UltimoAdministradorException) {
      return HttpStatus.CONFLICT;
    }
    if (exception instanceof UsuarioConRegistrosAsociadosException) {
      return HttpStatus.CONFLICT;
    }
    if (exception instanceof DatoDuplicadoException) {
      return HttpStatus.CONFLICT;
    }
    if (exception instanceof UsuarioSinRolException) {
      return HttpStatus.FORBIDDEN;
    }
    const mapeo = ESTADOS_FOTOS_EVENTOS.find(([clase]) => exception instanceof clase);
    if (mapeo) {
      return mapeo[1];
    }
    return HttpStatus.BAD_REQUEST;
  }
}
