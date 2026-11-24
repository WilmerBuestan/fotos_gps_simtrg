// ============================================================
// CONTROLADOR: RolController  →  /api/v1/rol
// Rutas HTTP del CRUD de rol. Requiere JWT:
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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RolService } from './rol.service';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { JwtAuthGuard } from '../infrastructure/http/guards/jwt-auth.guard';
import { RolesGuard } from '../infrastructure/http/guards/roles.guard';
import { Roles } from '../infrastructure/http/decorators/roles.decorator';
import { UsuarioActual } from '../infrastructure/http/decorators/usuario-actual.decorator';
import { RolUsuario } from '../core/domain/entities/usuario.entity';
import { JwtPayload } from '../shared/types/jwt-payload.type';

@ApiTags('Rol')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('rol')
export class RolController {
  constructor(private readonly rolService: RolService) {}

  @Post()
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Crear rol' })
  @ApiResponse({ status: 201, description: 'Rol creado.' })
  @ApiResponse({ status: 409, description: 'Ya existe un rol con ese nombre.' })
  create(@Body() dto: CreateRolDto, @UsuarioActual() user: JwtPayload) {
    return this.rolService.create(dto, user.sub);
  }

  @Get()
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Listar roles vigentes' })
  findAll() {
    return this.rolService.findAll();
  }

  @Get(':id')
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Obtener rol por id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolService.findOne(id);
  }

  @Patch(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar rol (los del sistema solo cambian la descripción)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRolDto,
    @UsuarioActual() user: JwtPayload,
  ) {
    return this.rolService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar rol (eliminación lógica)' })
  @ApiResponse({ status: 409, description: 'Rol del sistema o asignado a usuarios.' })
  remove(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() user: JwtPayload) {
    return this.rolService.remove(id, user.sub);
  }
}
