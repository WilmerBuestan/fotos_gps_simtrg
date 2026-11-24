// ============================================================
// CONTROLADOR: UsuarioRolController  →  /api/v1/usuario-rol
// Asignar (POST), consultar (GET), revocar/reactivar (PATCH) y
// eliminar (DELETE) roles de usuarios. Requiere JWT:
//   GET               → ADMINISTRADOR, SUPERVISOR
//   POST/PATCH/DELETE → ADMINISTRADOR
// ============================================================

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UsuarioRolService } from './usuario-rol.service';
import { CreateUsuarioRolDto } from './dto/create-usuario-rol.dto';
import { UpdateUsuarioRolDto } from './dto/update-usuario-rol.dto';
import { FiltroUsuarioRolDto } from './dto/filtro-usuario-rol.dto';
import { JwtAuthGuard } from '../infrastructure/http/guards/jwt-auth.guard';
import { RolesGuard } from '../infrastructure/http/guards/roles.guard';
import { Roles } from '../infrastructure/http/decorators/roles.decorator';
import { UsuarioActual } from '../infrastructure/http/decorators/usuario-actual.decorator';
import { RolUsuario } from '../core/domain/entities/usuario.entity';
import { JwtPayload } from '../shared/types/jwt-payload.type';

@ApiTags('Usuario-Rol')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('usuario-rol')
export class UsuarioRolController {
  constructor(private readonly usuarioRolService: UsuarioRolService) {}

  @Post()
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Asignar un rol a un usuario' })
  @ApiResponse({ status: 201, description: 'Rol asignado (o reactivado).' })
  @ApiResponse({ status: 404, description: 'Usuario o rol inexistente.' })
  @ApiResponse({ status: 409, description: 'El usuario ya tiene ese rol.' })
  create(@Body() dto: CreateUsuarioRolDto, @UsuarioActual() user: JwtPayload) {
    return this.usuarioRolService.create(dto, user.sub);
  }

  @Get()
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Listar asignaciones (filtro opcional por id_usuario o id_rol)' })
  findAll(@Query() filtro: FiltroUsuarioRolDto) {
    return this.usuarioRolService.findAll(filtro);
  }

  @Get(':id')
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Obtener asignación por id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usuarioRolService.findOne(id);
  }

  @Patch(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Revocar (INACTIVO) o reactivar (ACTIVO) una asignación' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUsuarioRolDto,
    @UsuarioActual() user: JwtPayload,
  ) {
    return this.usuarioRolService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar asignación (eliminación lógica)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() user: JwtPayload) {
    return this.usuarioRolService.remove(id, user.sub);
  }
}
