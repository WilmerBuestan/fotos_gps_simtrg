// ============================================================
// MÓDULO: UsuarioRolModule
// Agrupa controlador, servicio y repositorios TypeORM de la tabla
// intermedia usuario_rol. Se registra en AppModule.
// ============================================================

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsuarioRolService } from './usuario-rol.service';
import { UsuarioRolController } from './usuario-rol.controller';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { Rol } from '../rol/entities/rol.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';

@Module({
  imports: [TypeOrmModule.forFeature([UsuarioRol, Rol, UsuarioOrmEntity])],
  controllers: [UsuarioRolController],
  providers: [UsuarioRolService],
  exports: [UsuarioRolService],
})
export class UsuarioRolModule {}
