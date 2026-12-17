// ============================================================
// SEEDER: AdminSeeder
// Crea el usuario ADMINISTRADOR inicial si no existe:
//   persona + usuario (ACTIVA) + usuario_rol (ADMINISTRADOR)
// Se ejecuta automáticamente al arrancar la aplicación, después
// de las migraciones (que ya cargaron el catálogo de roles).
// ============================================================

import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcryptjs from 'bcryptjs';

import { UsuarioOrmEntity } from '../entities/usuario.orm-entity';
import { Persona } from '../../../persona/entities/persona.entity';
import { Rol } from '../../../rol/entities/rol.entity';
import { UsuarioRol } from '../../../usuario-rol/entities/usuario-rol.entity';
import { EstadoCuenta, RolUsuario } from '../../../core/domain/entities/usuario.entity';
import { uuidv7 } from '../../../shared/utils/uuid-v7';

const ADMIN_USERNAME = 'admin.simtrg';

@Injectable()
export class AdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger('AdminSeeder');

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    const existe = await this.dataSource
      .getRepository(UsuarioOrmEntity)
      .count({ where: { username: ADMIN_USERNAME } });

    if (existe > 0) {
      this.logger.log('✅ Usuario admin ya existe, seeder omitido.');
      return;
    }

    const passwordHash = await bcryptjs.hash('Admin@Simtrg2024', 12);

    await this.dataSource.transaction(async (manager) => {
      const rolAdmin = await manager.findOneOrFail(Rol, {
        where: { nombre: RolUsuario.ADMINISTRADOR },
      });
      const idPersona = uuidv7();
      const idUsuario = uuidv7();

      await manager.insert(Persona, {
        id_persona: idPersona,
        nombres: 'Administrador',
        apellidos: 'SIMTRG',
      });
      await manager.insert(UsuarioOrmEntity, {
        id: idUsuario,
        idPersona,
        username: ADMIN_USERNAME,
        passwordHash,
        estadoCuenta: EstadoCuenta.ACTIVA,
      });
      await manager.insert(UsuarioRol, {
        id_usuario_rol: uuidv7(),
        id_usuario: idUsuario,
        id_rol: rolAdmin.id_rol,
      });
    });

    this.logger.log('🌱 Usuario admin.simtrg creado por seeder.');
    this.logger.warn('⚠️  Cambia la contraseña del admin inmediatamente.');
  }
}
