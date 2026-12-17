// ============================================================
// MÓDULO: PersonaModule
// Agrupa controlador, servicio y repositorios TypeORM del CRUD de
// persona. Se registra en AppModule.
// ============================================================

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PersonaService } from './persona.service';
import { PersonaController } from './persona.controller';
import { Persona } from './entities/persona.entity';
import { UsuarioOrmEntity } from '../infrastructure/database/entities/usuario.orm-entity';

@Module({
  imports: [TypeOrmModule.forFeature([Persona, UsuarioOrmEntity])],
  controllers: [PersonaController],
  providers: [PersonaService],
  exports: [PersonaService],
})
export class PersonaModule {}
