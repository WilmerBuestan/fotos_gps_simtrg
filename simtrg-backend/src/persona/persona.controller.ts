// ============================================================
// CONTROLADOR: PersonaController  →  /api/v1/persona
// Rutas HTTP del CRUD de persona. Requiere JWT:
//   GET            → ADMINISTRADOR, SUPERVISOR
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
import { PersonaService } from './persona.service';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { UpdatePersonaDto } from './dto/update-persona.dto';
import { JwtAuthGuard } from '../infrastructure/http/guards/jwt-auth.guard';
import { RolesGuard } from '../infrastructure/http/guards/roles.guard';
import { Roles } from '../infrastructure/http/decorators/roles.decorator';
import { UsuarioActual } from '../infrastructure/http/decorators/usuario-actual.decorator';
import { RolUsuario } from '../core/domain/entities/usuario.entity';
import { JwtPayload } from '../shared/types/jwt-payload.type';

@ApiTags('Persona')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('persona')
export class PersonaController {
  constructor(private readonly personaService: PersonaService) {}

  @Post()
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Crear persona' })
  @ApiResponse({ status: 201, description: 'Persona creada.' })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  @ApiResponse({ status: 409, description: 'Cédula o correo ya registrados.' })
  create(@Body() dto: CreatePersonaDto, @UsuarioActual() user: JwtPayload) {
    return this.personaService.create(dto, user.sub);
  }

  @Get()
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Listar personas vigentes' })
  findAll() {
    return this.personaService.findAll();
  }

  @Get(':id')
  @Roles(RolUsuario.ADMINISTRADOR, RolUsuario.SUPERVISOR)
  @ApiOperation({ summary: 'Obtener persona por id' })
  @ApiResponse({ status: 404, description: 'No existe o fue eliminada.' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.personaService.findOne(id);
  }

  @Patch(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualizar persona' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonaDto,
    @UsuarioActual() user: JwtPayload,
  ) {
    return this.personaService.update(id, dto, user.sub);
  }

  @Delete(':id')
  @Roles(RolUsuario.ADMINISTRADOR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar persona (eliminación lógica)' })
  @ApiResponse({ status: 204, description: 'Persona eliminada.' })
  @ApiResponse({ status: 409, description: 'Tiene una cuenta de usuario vigente.' })
  remove(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() user: JwtPayload) {
    return this.personaService.remove(id, user.sub);
  }
}
