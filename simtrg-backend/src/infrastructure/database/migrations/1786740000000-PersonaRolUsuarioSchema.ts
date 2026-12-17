import { MigrationInterface, QueryRunner } from 'typeorm';

// ============================================================
// MIGRACIÓN: PersonaRolUsuarioSchema
// Reemplaza la tabla "usuarios" (con columna rol enum) por el
// modelo de los diagramas:
//
//   persona 1:1 usuario N:M rol   (usuario_rol)
//   rol     N:M permiso           (rol_permiso)
//   solicitud_cuenta
//
// Pasos de up():
//   1. Función uuid_generate_v7() (PK ordenadas por tiempo).
//   2. Crea las tablas nuevas (mismo DDL que database/00_diseno_objetivo.sql,
//      secciones 0, 1 y 2: si cambias uno, cambia el otro).
//   3. Carga los catálogos rol, permiso y rol_permiso.
//   4. Copia cada fila de usuarios a persona + usuario + usuario_rol
//      conservando el mismo id de usuario (las fotos, eventos y
//      préstamos siguen apuntando a la misma persona).
//   5. Re-apunta todas las FK que iban a usuarios(id) hacia
//      usuario(id_usuario) y borra usuarios.
// ============================================================

const SQL_FUNCION_UUID_V7 = `
CREATE OR REPLACE FUNCTION uuid_generate_v7()
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
AS $$
BEGIN
  RETURN encode(
    set_bit(
      set_bit(
        overlay(uuid_send(gen_random_uuid())
                PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
                FROM 1 FOR 6),
        52, 1),
      53, 1),
    'hex')::uuid;
END;
$$`;

const CAMPOS_CONTROL = `
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,`;

const SQL_TABLAS: string[] = [
  `CREATE TABLE rol (
  id_rol                   uuid          NOT NULL DEFAULT uuid_generate_v7(),
  nombre                   varchar(30)   NOT NULL,
  descripcion              varchar(200)  NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',${CAMPOS_CONTROL}
  CONSTRAINT pk_rol PRIMARY KEY (id_rol),
  CONSTRAINT uq_rol_nombre UNIQUE (nombre),
  CONSTRAINT ck_rol_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
)`,
  `CREATE TABLE permiso (
  id_permiso               uuid          NOT NULL DEFAULT uuid_generate_v7(),
  codigo                   varchar(50)   NOT NULL,
  nombre                   varchar(100)  NOT NULL,
  modulo                   varchar(30)   NOT NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',${CAMPOS_CONTROL}
  CONSTRAINT pk_permiso PRIMARY KEY (id_permiso),
  CONSTRAINT uq_permiso_codigo UNIQUE (codigo),
  CONSTRAINT ck_permiso_modulo CHECK (modulo IN ('CUENTAS', 'FOTOS', 'GEOESPACIAL', 'EVENTOS', 'AUDITORIA', 'DRONES')),
  CONSTRAINT ck_permiso_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
)`,
  `CREATE TABLE rol_permiso (
  id_rol_permiso           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_rol                   uuid          NOT NULL,
  id_permiso               uuid          NOT NULL,${CAMPOS_CONTROL}
  CONSTRAINT pk_rol_permiso PRIMARY KEY (id_rol_permiso),
  CONSTRAINT uq_rol_permiso UNIQUE (id_rol, id_permiso),
  CONSTRAINT fk_rol_permiso_id_rol FOREIGN KEY (id_rol)
    REFERENCES rol (id_rol) ON DELETE RESTRICT,
  CONSTRAINT fk_rol_permiso_id_permiso FOREIGN KEY (id_permiso)
    REFERENCES permiso (id_permiso) ON DELETE RESTRICT
)`,
  `CREATE INDEX ix_rol_permiso_id_permiso ON rol_permiso (id_permiso)`,
  `CREATE TABLE persona (
  id_persona               uuid          NOT NULL DEFAULT uuid_generate_v7(),
  grado                    varchar(15)   NULL,
  nombres                  varchar(80)   NOT NULL,
  apellidos                varchar(80)   NOT NULL,
  cedula                   char(10)      NULL,
  correo                   varchar(120)  NULL,
  telefono                 varchar(15)   NULL,
  seccion                  varchar(60)   NULL,
  fecha_nacimiento         date          NULL,
  chapa                    varchar(50)   NULL,
  foto                     varchar(500)  NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',${CAMPOS_CONTROL}
  CONSTRAINT pk_persona PRIMARY KEY (id_persona),
  CONSTRAINT ck_persona_cedula CHECK (cedula ~ '^[0-9]{10}$'),
  CONSTRAINT ck_persona_correo CHECK (correo ~* '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$'),
  CONSTRAINT ck_persona_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
)`,
  `CREATE UNIQUE INDEX uq_persona_cedula ON persona (cedula) WHERE fecha_eliminacion IS NULL`,
  `CREATE UNIQUE INDEX uq_persona_correo ON persona (correo) WHERE fecha_eliminacion IS NULL`,
  `CREATE TABLE usuario (
  id_usuario                  uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_persona                  uuid          NOT NULL,
  nombre_usuario              varchar(50)   NOT NULL,
  password_hash               varchar(255)  NOT NULL,
  estado_cuenta               varchar(15)   NOT NULL DEFAULT 'PENDIENTE',
  intentos_fallidos           smallint      NOT NULL DEFAULT 0,
  fecha_ultimo_acceso         timestamptz   NULL,
  fecha_cambio_clave          timestamptz   NULL,
  tag_rfid                    varchar(50)   NULL,
  ultima_ubicacion_lat        numeric(9,6)  NULL,
  ultima_ubicacion_lon        numeric(9,6)  NULL,
  ultima_ubicacion_provincia  varchar(60)   NULL,
  ultima_ubicacion_canton     varchar(60)   NULL,
  ultima_ubicacion_parroquia  varchar(80)   NULL,
  ultima_ubicacion_fecha      timestamptz   NULL,${CAMPOS_CONTROL}
  CONSTRAINT pk_usuario PRIMARY KEY (id_usuario),
  CONSTRAINT uq_usuario_id_persona UNIQUE (id_persona),
  CONSTRAINT fk_usuario_id_persona FOREIGN KEY (id_persona)
    REFERENCES persona (id_persona) ON DELETE RESTRICT,
  CONSTRAINT ck_usuario_estado_cuenta CHECK (estado_cuenta IN ('PENDIENTE', 'CAMBIO_CLAVE', 'ACTIVA', 'BLOQUEADA')),
  CONSTRAINT ck_usuario_intentos_fallidos CHECK (intentos_fallidos BETWEEN 0 AND 5),
  CONSTRAINT ck_usuario_ubicacion_lat CHECK (ultima_ubicacion_lat BETWEEN -90 AND 90),
  CONSTRAINT ck_usuario_ubicacion_lon CHECK (ultima_ubicacion_lon BETWEEN -180 AND 180)
)`,
  `CREATE UNIQUE INDEX uq_usuario_nombre_usuario ON usuario (nombre_usuario) WHERE fecha_eliminacion IS NULL`,
  `CREATE UNIQUE INDEX uq_usuario_tag_rfid ON usuario (tag_rfid) WHERE fecha_eliminacion IS NULL`,
  `CREATE TABLE usuario_rol (
  id_usuario_rol           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_usuario               uuid          NOT NULL,
  id_rol                   uuid          NOT NULL,
  fecha_asignacion         timestamptz   NOT NULL DEFAULT now(),
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',${CAMPOS_CONTROL}
  CONSTRAINT pk_usuario_rol PRIMARY KEY (id_usuario_rol),
  CONSTRAINT uq_usuario_rol UNIQUE (id_usuario, id_rol),
  CONSTRAINT fk_usuario_rol_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_usuario_rol_id_rol FOREIGN KEY (id_rol)
    REFERENCES rol (id_rol) ON DELETE RESTRICT,
  CONSTRAINT ck_usuario_rol_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
)`,
  `CREATE INDEX ix_usuario_rol_id_rol ON usuario_rol (id_rol)`,
  `CREATE TABLE solicitud_cuenta (
  id_solicitud_cuenta      uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_usuario               uuid          NOT NULL,
  numero_solicitud         varchar(20)   NOT NULL,
  jefe_seccion             varchar(120)  NOT NULL,
  fecha_solicitud          date          NOT NULL,
  identidad_verificada     boolean       NOT NULL DEFAULT false,
  resultado                varchar(10)   NOT NULL DEFAULT 'PENDIENTE',
  id_usuario_verificador   uuid          NULL,
  fecha_verificacion       timestamptz   NULL,
  observacion              varchar(250)  NULL,${CAMPOS_CONTROL}
  CONSTRAINT pk_solicitud_cuenta PRIMARY KEY (id_solicitud_cuenta),
  CONSTRAINT uq_solicitud_cuenta_numero UNIQUE (numero_solicitud),
  CONSTRAINT fk_solicitud_cuenta_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_solicitud_cuenta_id_usuario_verificador FOREIGN KEY (id_usuario_verificador)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_solicitud_cuenta_resultado CHECK (resultado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA'))
)`,
  `CREATE INDEX ix_solicitud_cuenta_id_usuario ON solicitud_cuenta (id_usuario)`,
];

const SQL_CATALOGOS: string[] = [
  `INSERT INTO rol (nombre, descripcion) VALUES
  ('OPERADOR',      'Carga lotes de fotos, asigna coordenadas manuales y registra eventos.'),
  ('SUPERVISOR',    'Verifica coordenadas manuales, valida o da de baja fotos y consulta mapas de calor.'),
  ('ADMINISTRADOR', 'Crea, verifica y habilita cuentas, asigna roles y consulta la auditoría.'),
  ('BODEGUERO',     'Administra el inventario de drones físicos y sus préstamos.')`,
  `INSERT INTO permiso (codigo, nombre, modulo) VALUES
  ('CUENTA_CREAR',            'Crear, verificar y habilitar cuentas',      'CUENTAS'),
  ('CUENTA_EDITAR',           'Editar, bloquear y eliminar cuentas',       'CUENTAS'),
  ('CUENTA_ASIGNAR_ROL',      'Asignar roles a usuarios',                  'CUENTAS'),
  ('CUENTA_LISTAR',           'Listar usuarios',                           'CUENTAS'),
  ('FOTO_CARGAR',             'Cargar lotes de fotos',                     'FOTOS'),
  ('FOTO_ELIMINAR_PROPIA',    'Eliminar foto propia no validada',          'FOTOS'),
  ('FOTO_VER',                'Ver fotos',                                 'FOTOS'),
  ('FOTO_DAR_BAJA',           'Dar de baja foto con motivo',               'FOTOS'),
  ('COORDENADA_ASIGNAR',      'Asignar coordenada manual',                 'GEOESPACIAL'),
  ('COORDENADA_VERIFICAR',    'Verificar coordenada manual',               'GEOESPACIAL'),
  ('MAPA_VER',                'Ver mapa y dashboard',                      'GEOESPACIAL'),
  ('MAPA_CALOR_VER',          'Ver mapas de calor',                        'GEOESPACIAL'),
  ('EVENTO_REGISTRAR',        'Registrar evento táctico',                  'EVENTOS'),
  ('EVENTO_VER',              'Ver eventos tácticos',                      'EVENTOS'),
  ('CATALOGO_ADMINISTRAR',    'Administrar tipos de actividad',            'EVENTOS'),
  ('AUDITORIA_CONSULTAR',     'Consultar auditoría',                       'AUDITORIA'),
  ('DRON_ADMINISTRAR',        'Administrar inventario de drones',          'DRONES'),
  ('DRON_PRESTAMO_REGISTRAR', 'Registrar préstamos y devoluciones',        'DRONES')`,
  `INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM (VALUES
  ('OPERADOR',      'FOTO_CARGAR'),
  ('OPERADOR',      'FOTO_ELIMINAR_PROPIA'),
  ('OPERADOR',      'FOTO_VER'),
  ('OPERADOR',      'COORDENADA_ASIGNAR'),
  ('OPERADOR',      'MAPA_VER'),
  ('OPERADOR',      'EVENTO_REGISTRAR'),
  ('OPERADOR',      'EVENTO_VER'),
  ('SUPERVISOR',    'FOTO_VER'),
  ('SUPERVISOR',    'FOTO_DAR_BAJA'),
  ('SUPERVISOR',    'COORDENADA_VERIFICAR'),
  ('SUPERVISOR',    'MAPA_VER'),
  ('SUPERVISOR',    'MAPA_CALOR_VER'),
  ('SUPERVISOR',    'EVENTO_VER'),
  ('SUPERVISOR',    'CUENTA_LISTAR'),
  ('ADMINISTRADOR', 'CUENTA_CREAR'),
  ('ADMINISTRADOR', 'CUENTA_EDITAR'),
  ('ADMINISTRADOR', 'CUENTA_ASIGNAR_ROL'),
  ('ADMINISTRADOR', 'CUENTA_LISTAR'),
  ('ADMINISTRADOR', 'FOTO_CARGAR'),
  ('ADMINISTRADOR', 'FOTO_VER'),
  ('ADMINISTRADOR', 'FOTO_DAR_BAJA'),
  ('ADMINISTRADOR', 'COORDENADA_ASIGNAR'),
  ('ADMINISTRADOR', 'COORDENADA_VERIFICAR'),
  ('ADMINISTRADOR', 'MAPA_VER'),
  ('ADMINISTRADOR', 'MAPA_CALOR_VER'),
  ('ADMINISTRADOR', 'EVENTO_REGISTRAR'),
  ('ADMINISTRADOR', 'EVENTO_VER'),
  ('ADMINISTRADOR', 'CATALOGO_ADMINISTRAR'),
  ('ADMINISTRADOR', 'AUDITORIA_CONSULTAR'),
  ('ADMINISTRADOR', 'DRON_ADMINISTRAR'),
  ('ADMINISTRADOR', 'DRON_PRESTAMO_REGISTRAR'),
  ('BODEGUERO',     'CUENTA_LISTAR'),
  ('BODEGUERO',     'DRON_ADMINISTRAR'),
  ('BODEGUERO',     'DRON_PRESTAMO_REGISTRAR')
) AS m (rol, permiso)
JOIN rol r     ON r.nombre = m.rol
JOIN permiso p ON p.codigo = m.permiso`,
];

// Re-apunta cada FK que referencia a la tabla "origen" hacia
// destino(columna_destino), conservando la columna local.
function sqlReapuntarFks(origen: string, destino: string, columnaDestino: string, prefijo: string): string {
  return `
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conname, cl.relname AS tabla, a.attname AS columna
    FROM pg_constraint c
    JOIN pg_class cl     ON cl.oid = c.conrelid
    JOIN pg_attribute a  ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.${origen}'::regclass
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.tabla, r.conname);
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES ${destino} (${columnaDestino}) ON DELETE RESTRICT',
      r.tabla, left('${prefijo}' || r.tabla || '_' || r.columna, 63), r.columna);
  END LOOP;
END $$`;
}

export class PersonaRolUsuarioSchema1786740000000 implements MigrationInterface {
  name = 'PersonaRolUsuarioSchema1786740000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1 y 2. Función UUID v7 y tablas nuevas
    await queryRunner.query(SQL_FUNCION_UUID_V7);
    for (const sql of SQL_TABLAS) {
      await queryRunner.query(sql);
    }

    // 3. Catálogos de seguridad
    for (const sql of SQL_CATALOGOS) {
      await queryRunner.query(sql);
    }

    // 4. Migrar datos desde la tabla vieja (si existe)
    const [{ existe }] = await queryRunner.query(
      `SELECT to_regclass('public.usuarios') IS NOT NULL AS existe`,
    );
    if (!existe) return;

    // Cédulas que no cumplen el formato (10 dígitos) o repetidas: se
    // dejan en NULL y se avisa en consola para corregirlas a mano.
    const cedulasDescartadas: { username: string; cedula: string }[] = await queryRunner.query(`
      SELECT u.username, u.cedula
      FROM usuarios u
      WHERE NULLIF(btrim(u.cedula), '') IS NOT NULL
        AND u.id NOT IN (
          SELECT id FROM (
            SELECT id, row_number() OVER (PARTITION BY btrim(cedula) ORDER BY created_at, id) AS rn
            FROM usuarios WHERE btrim(cedula) ~ '^[0-9]{10}$'
          ) v WHERE v.rn = 1
        )
    `);
    for (const c of cedulasDescartadas) {
      console.warn(
        `[PersonaRolUsuarioSchema] Cédula "${c.cedula}" de ${c.username} no es válida o está repetida; quedó vacía.`,
      );
    }

    // persona.grado es varchar(15): los grados más largos se recortan.
    const gradosLargos: { username: string; grado: string }[] = await queryRunner.query(`
      SELECT username, grado FROM usuarios WHERE char_length(btrim(grado)) > 15
    `);
    for (const g of gradosLargos) {
      console.warn(
        `[PersonaRolUsuarioSchema] Grado "${g.grado}" de ${g.username} tiene más de 15 caracteres; se recortó.`,
      );
    }

    await queryRunner.query(`
      CREATE TEMP TABLE _mapa_persona ON COMMIT DROP AS
      SELECT id AS id_usuario, uuid_generate_v7() AS id_persona FROM usuarios
    `);

    await queryRunner.query(`
      INSERT INTO persona (id_persona, grado, nombres, apellidos, cedula, fecha_nacimiento,
                           chapa, foto, estado, fecha_creacion, fecha_modificacion)
      SELECT m.id_persona,
             left(NULLIF(btrim(u.grado), ''), 15),
             left(u.nombre, 80),
             left(u.apellido, 80),
             c.cedula,
             u.fecha_nacimiento,
             left(NULLIF(btrim(u.chapa), ''), 50),
             left(u.foto, 500),
             'ACTIVO',
             u.created_at,
             u.updated_at
      FROM usuarios u
      JOIN _mapa_persona m ON m.id_usuario = u.id
      LEFT JOIN (
        SELECT id, btrim(cedula) AS cedula FROM (
          SELECT id, cedula, row_number() OVER (PARTITION BY btrim(cedula) ORDER BY created_at, id) AS rn
          FROM usuarios WHERE btrim(cedula) ~ '^[0-9]{10}$'
        ) v WHERE v.rn = 1
      ) c ON c.id = u.id
    `);

    await queryRunner.query(`
      INSERT INTO usuario (id_usuario, id_persona, nombre_usuario, password_hash, estado_cuenta,
                           intentos_fallidos, fecha_ultimo_acceso, tag_rfid,
                           ultima_ubicacion_lat, ultima_ubicacion_lon, ultima_ubicacion_provincia,
                           ultima_ubicacion_canton, ultima_ubicacion_parroquia, ultima_ubicacion_fecha,
                           fecha_creacion, fecha_modificacion)
      SELECT u.id,
             m.id_persona,
             u.username,
             u.password_hash,
             CASE WHEN u.activo THEN 'ACTIVA' ELSE 'BLOQUEADA' END,
             0,
             u.ultimo_acceso,
             left(NULLIF(btrim(u.tag_rfid), ''), 50),
             round(u.ultima_ubicacion_lat::numeric, 6),
             round(u.ultima_ubicacion_lon::numeric, 6),
             left(u.ultima_ubicacion_provincia, 60),
             left(u.ultima_ubicacion_canton, 60),
             left(u.ultima_ubicacion_parroquia, 80),
             u.ultima_ubicacion_fecha,
             u.created_at,
             u.updated_at
      FROM usuarios u
      JOIN _mapa_persona m ON m.id_usuario = u.id
    `);

    await queryRunner.query(`
      INSERT INTO usuario_rol (id_usuario, id_rol, fecha_asignacion, fecha_creacion)
      SELECT u.id, r.id_rol, u.created_at, u.created_at
      FROM usuarios u
      JOIN rol r ON r.nombre = u.rol::text
    `);

    // 5. FK de fotos, eventos, préstamos, etc. → usuario(id_usuario)
    await queryRunner.query(sqlReapuntarFks('usuarios', 'usuario', 'id_usuario', 'fk_'));

    await queryRunner.query(`DROP TABLE usuarios`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."usuarios_rol_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reconstruye "usuarios" con el rol de mayor jerarquía de cada
    // usuario. Se pierden: correo, teléfono, sección, roles extra y
    // los campos de control.
    await queryRunner.query(`
      CREATE TYPE "public"."usuarios_rol_enum"
      AS ENUM('OPERADOR', 'SUPERVISOR', 'ADMINISTRADOR', 'BODEGUERO')
    `);
    await queryRunner.query(`
      CREATE TABLE "usuarios" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "nombre" character varying(100) NOT NULL,
        "apellido" character varying(100) NOT NULL,
        "username" character varying(50) NOT NULL,
        "password_hash" character varying NOT NULL,
        "rol" "public"."usuarios_rol_enum" NOT NULL DEFAULT 'OPERADOR',
        "activo" boolean NOT NULL DEFAULT true,
        "ultimo_acceso" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "ultima_ubicacion_lat" double precision,
        "ultima_ubicacion_lon" double precision,
        "ultima_ubicacion_provincia" character varying,
        "ultima_ubicacion_canton" character varying,
        "ultima_ubicacion_parroquia" character varying,
        "ultima_ubicacion_fecha" TIMESTAMPTZ,
        "tag_rfid" character varying,
        "foto" character varying,
        "grado" character varying,
        "fecha_nacimiento" date,
        "cedula" character varying,
        "chapa" character varying,
        CONSTRAINT "PK_usuarios" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_username" UNIQUE ("username")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_usuarios_tag_rfid" ON "usuarios" ("tag_rfid") WHERE "tag_rfid" IS NOT NULL
    `);
    await queryRunner.query(`
      INSERT INTO usuarios (id, nombre, apellido, username, password_hash, rol, activo, ultimo_acceso,
                            created_at, updated_at, ultima_ubicacion_lat, ultima_ubicacion_lon,
                            ultima_ubicacion_provincia, ultima_ubicacion_canton, ultima_ubicacion_parroquia,
                            ultima_ubicacion_fecha, tag_rfid, foto, grado, fecha_nacimiento, cedula, chapa)
      SELECT u.id_usuario, p.nombres, p.apellidos, u.nombre_usuario, u.password_hash,
             COALESCE((
               SELECT r.nombre FROM usuario_rol ur JOIN rol r ON r.id_rol = ur.id_rol
               WHERE ur.id_usuario = u.id_usuario AND ur.estado = 'ACTIVO'
               ORDER BY array_position(ARRAY['ADMINISTRADOR','SUPERVISOR','BODEGUERO','OPERADOR'], r.nombre::text)
               LIMIT 1
             ), 'OPERADOR')::"public"."usuarios_rol_enum",
             u.estado_cuenta = 'ACTIVA' AND u.fecha_eliminacion IS NULL,
             u.fecha_ultimo_acceso, u.fecha_creacion, COALESCE(u.fecha_modificacion, u.fecha_creacion),
             u.ultima_ubicacion_lat, u.ultima_ubicacion_lon, u.ultima_ubicacion_provincia,
             u.ultima_ubicacion_canton, u.ultima_ubicacion_parroquia, u.ultima_ubicacion_fecha,
             u.tag_rfid, p.foto, p.grado, p.fecha_nacimiento, p.cedula, p.chapa
      FROM usuario u
      JOIN persona p ON p.id_persona = u.id_persona
    `);

    await queryRunner.query(`DROP TABLE solicitud_cuenta`);
    await queryRunner.query(`DROP TABLE usuario_rol`);
    await queryRunner.query(sqlReapuntarFks('usuario', 'usuarios', 'id', 'FK_'));
    await queryRunner.query(`DROP TABLE usuario`);
    await queryRunner.query(`DROP TABLE persona`);
    await queryRunner.query(`DROP TABLE rol_permiso`);
    await queryRunner.query(`DROP TABLE permiso`);
    await queryRunner.query(`DROP TABLE rol`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS uuid_generate_v7()`);
  }
}
