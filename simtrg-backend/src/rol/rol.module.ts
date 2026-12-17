// ============================================================
// MÓDULO: RolModule
// Agrupa controlador, servicio y repositorios TypeORM del CRUD de
// rol. Se registra en AppModule.
// ============================================================

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolService } from './rol.service';
import { RolController } from './rol.controller';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from '../usuario-rol/entities/usuario-rol.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Rol, UsuarioRol])],
  controllers: [RolController],
  providers: [RolService],
  exports: [RolService],
})
export class RolModule {}
