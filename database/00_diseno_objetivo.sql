-- =====================================================================
-- SIMTRG - Sistema Integrado de Monitoreo Táctico y Reconocimiento
--          Geoespacial (GMREE 81)
-- Archivo : database/00_diseno_objetivo.sql
-- Motor   : PostgreSQL 15/16 + PostGIS 3
-- Versión : v2 (24/11/2026)
-- =====================================================================
--
-- QUÉ ES ESTE ARCHIVO
--   DISEÑO OBJETIVO de la base de datos del SIMTRG, escrito a mano y
--   comentado para que cualquier persona que llegue después entienda
--   cómo debe quedar la base. Coincide con los diagramas entregados
--   (DER, modelo físico y diccionario de datos, Anexo A) y agrega el
--   módulo de Gestión de Drones (sección 7), que aún no está en los
--   diagramas.
--
--   El esquema REAL (lo que hoy existe en la base) está en
--   database/01_schema.sql, generado con pg_dump por
--   database/exportar_schema.sh. Mientras haya módulos sin migrar,
--   los dos archivos difieren (ver ESTADO DE IMPLEMENTACIÓN).
--
-- CÓMO SE USA
--   Para revisar el diseño en una base VACÍA de pruebas (no producción):
--     createdb simtrg_diseno
--     psql -d simtrg_diseno -v ON_ERROR_STOP=1 -f database/00_diseno_objetivo.sql
--   Todo el script corre en una sola transacción: si algo falla no se
--   crea nada a medias.
--
--   En producción la base NO se crea con este archivo: la crea el
--   backend (NestJS + TypeORM) con sus migraciones al arrancar
--   (simtrg-backend/src/infrastructure/database/migrations). Si cambias
--   una tabla aquí, cambia también su migración, y al revés.
--
-- CONVENCIONES
--   * Claves primarias UUID v7 (ordenadas por tiempo) generadas con
--     uuid_generate_v7(). No se usan SERIAL ni columnas autoincrementales.
--   * Nombres en español, en snake_case. Las tablas van en singular.
--   * PK: id_<tabla>. FK: id_<tabla referida> (o id_usuario_<rol> cuando
--     una tabla apunta varias veces a usuario).
--   * Relaciones muchos a muchos rotas con tabla intermedia:
--       usuario  N:M rol      -> usuario_rol
--       rol      N:M permiso  -> rol_permiso
--       evento   N:M foto     -> evento_foto
--   * FK con ON DELETE RESTRICT: nada se borra en cascada.
--   * Eliminación lógica: no se hace DELETE. Todas las tablas, excepto
--     auditoria, tienen los campos de control:
--       fecha_creacion, id_usuario_creacion,
--       fecha_modificacion, id_usuario_modificacion,
--       fecha_eliminacion, id_usuario_eliminacion, motivo_eliminacion
--     Un registro está eliminado cuando fecha_eliminacion no es nulo.
--     Los id_usuario_* de control NO son FK (son rastro, no relación).
--   * Dominios con varchar + CHECK (no ENUM de PostgreSQL): agregar un
--     valor es cambiar el CHECK, sin tocar tipos.
--   * Coordenadas WGS 84: latitud/longitud numeric(9,6) y geometría
--     PostGIS geometry(Point|Polygon, 4326).
--   * auditoria es inmutable: un trigger bloquea UPDATE y DELETE.
--
-- ESTADO DE IMPLEMENTACIÓN EN EL BACKEND (qué parte ya usa la app)
--   [OK]  1. Seguridad .......... rol (CRUD /rol), permiso, rol_permiso
--   [OK]  2. Personas y cuentas . persona (CRUD /persona), usuario,
--                                 usuario_rol (CRUD /usuario-rol),
--                                 solicitud_cuenta (tabla creada; el
--                                 flujo de solicitud aún no tiene pantalla)
--   [..]  3. Ubicación .......... la app todavía usa limites_cantones y
--                                 limites_parroquias (con geometría INEC)
--   [..]  4. Fotos .............. la app todavía usa fotos_dron
--   [..]  5. Eventos ............ la app todavía usa tipos_actividad,
--                                 eventos_tacticos y evento_fotos
--   [..]  6. Auditoría .......... la app todavía usa auditoria_logs
--   [..]  7. Gestor de drones ... la app todavía usa dron_fisico,
--                                 prestamo_dron, movimiento_pendiente y
--                                 tarea_mantenimiento con el formato viejo
--   Las secciones [..] son el diseño objetivo; se irán migrando por
--   módulos. Las tablas viejas ya apuntan a usuario(id_usuario).
--
-- NOTA SOBRE persona
--   El diccionario marca grado, cedula, correo y seccion como NOT NULL.
--   Aquí quedan NULL porque el formulario actual de creación de usuarios
--   no los pide. Cuando el formulario los pida, se cambian a NOT NULL
--   (ver bloque comentado al final de la tabla persona).
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 0. EXTENSIONES Y FUNCIONES DE APOYO
-- ---------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS postgis;

-- UUID v7 (RFC 9562): 48 bits de tiempo Unix en milisegundos + bits
-- aleatorios. Se ordena por fecha de creación, a diferencia de v4.
-- PostgreSQL 18 ya trae uuidv7(); en 15/16 se define esta función.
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
$$;

COMMENT ON FUNCTION uuid_generate_v7() IS
  'Genera un UUID versión 7 (ordenado por tiempo). Valor por defecto de todas las PK.';


-- =====================================================================
-- 1. SEGURIDAD: ROLES Y PERMISOS
-- =====================================================================

-- ---------------------------------------------------------------------
-- rol: catálogo de roles del sistema
-- ---------------------------------------------------------------------
CREATE TABLE rol (
  id_rol                   uuid          NOT NULL DEFAULT uuid_generate_v7(),
  nombre                   varchar(30)   NOT NULL,
  descripcion              varchar(200)  NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_rol PRIMARY KEY (id_rol),
  CONSTRAINT uq_rol_nombre UNIQUE (nombre),
  CONSTRAINT ck_rol_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
COMMENT ON TABLE rol IS 'Roles del sistema (OPERADOR, SUPERVISOR, ADMINISTRADOR, BODEGUERO).';

-- ---------------------------------------------------------------------
-- permiso: catálogo de permisos (acciones) agrupados por módulo
-- ---------------------------------------------------------------------
CREATE TABLE permiso (
  id_permiso               uuid          NOT NULL DEFAULT uuid_generate_v7(),
  codigo                   varchar(50)   NOT NULL,
  nombre                   varchar(100)  NOT NULL,
  modulo                   varchar(30)   NOT NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_permiso PRIMARY KEY (id_permiso),
  CONSTRAINT uq_permiso_codigo UNIQUE (codigo),
  CONSTRAINT ck_permiso_modulo CHECK (modulo IN ('CUENTAS', 'FOTOS', 'GEOESPACIAL', 'EVENTOS', 'AUDITORIA', 'DRONES')),
  CONSTRAINT ck_permiso_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
COMMENT ON TABLE permiso IS 'Permisos del sistema. Se asignan a roles mediante rol_permiso.';

-- ---------------------------------------------------------------------
-- rol_permiso: ruptura de la relación N:M entre rol y permiso
-- ---------------------------------------------------------------------
CREATE TABLE rol_permiso (
  id_rol_permiso           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_rol                   uuid          NOT NULL,
  id_permiso               uuid          NOT NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_rol_permiso PRIMARY KEY (id_rol_permiso),
  CONSTRAINT uq_rol_permiso UNIQUE (id_rol, id_permiso),
  CONSTRAINT fk_rol_permiso_id_rol FOREIGN KEY (id_rol)
    REFERENCES rol (id_rol) ON DELETE RESTRICT,
  CONSTRAINT fk_rol_permiso_id_permiso FOREIGN KEY (id_permiso)
    REFERENCES permiso (id_permiso) ON DELETE RESTRICT
);
CREATE INDEX ix_rol_permiso_id_permiso ON rol_permiso (id_permiso);
COMMENT ON TABLE rol_permiso IS 'Tabla intermedia rol N:M permiso. Cambiar permisos no requiere tocar código.';


-- =====================================================================
-- 2. PERSONAS Y CUENTAS
-- =====================================================================

-- ---------------------------------------------------------------------
-- persona: datos de la persona (militar) dueña de una cuenta
-- ---------------------------------------------------------------------
CREATE TABLE persona (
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
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_persona PRIMARY KEY (id_persona),
  CONSTRAINT ck_persona_cedula CHECK (cedula ~ '^[0-9]{10}$'),
  CONSTRAINT ck_persona_correo CHECK (correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT ck_persona_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
-- Únicos solo entre registros vigentes (eliminación lógica): una persona
-- eliminada no bloquea que se vuelva a registrar con la misma cédula/correo.
CREATE UNIQUE INDEX uq_persona_cedula ON persona (cedula) WHERE fecha_eliminacion IS NULL;
CREATE UNIQUE INDEX uq_persona_correo ON persona (correo) WHERE fecha_eliminacion IS NULL;
COMMENT ON TABLE  persona IS 'Persona (militar) del GMREE 81. Relación 1:1 con usuario.';
COMMENT ON COLUMN persona.grado IS 'Grado militar abreviado (Capt., Sgos., Cbos., etc.).';
COMMENT ON COLUMN persona.chapa IS 'Chapa (alias) militar.';
COMMENT ON COLUMN persona.foto  IS 'Ruta de la foto de perfil en el almacenamiento del servidor.';
-- Pendiente (cuando el formulario de usuarios pida estos datos):
--   ALTER TABLE persona
--     ALTER COLUMN grado   SET NOT NULL,
--     ALTER COLUMN cedula  SET NOT NULL,
--     ALTER COLUMN correo  SET NOT NULL,
--     ALTER COLUMN seccion SET NOT NULL;

-- ---------------------------------------------------------------------
-- usuario: cuenta de acceso al sistema (1:1 con persona)
-- ---------------------------------------------------------------------
CREATE TABLE usuario (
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
  ultima_ubicacion_fecha      timestamptz   NULL,
  fecha_creacion              timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion         uuid          NULL,
  fecha_modificacion          timestamptz   NULL,
  id_usuario_modificacion     uuid          NULL,
  fecha_eliminacion           timestamptz   NULL,
  id_usuario_eliminacion      uuid          NULL,
  motivo_eliminacion          varchar(250)  NULL,
  CONSTRAINT pk_usuario PRIMARY KEY (id_usuario),
  CONSTRAINT uq_usuario_id_persona UNIQUE (id_persona),
  CONSTRAINT fk_usuario_id_persona FOREIGN KEY (id_persona)
    REFERENCES persona (id_persona) ON DELETE RESTRICT,
  CONSTRAINT ck_usuario_estado_cuenta CHECK (estado_cuenta IN ('PENDIENTE', 'CAMBIO_CLAVE', 'ACTIVA', 'BLOQUEADA')),
  CONSTRAINT ck_usuario_intentos_fallidos CHECK (intentos_fallidos BETWEEN 0 AND 5),
  CONSTRAINT ck_usuario_ubicacion_lat CHECK (ultima_ubicacion_lat BETWEEN -90 AND 90),
  CONSTRAINT ck_usuario_ubicacion_lon CHECK (ultima_ubicacion_lon BETWEEN -180 AND 180)
);
-- Únicos solo entre cuentas vigentes (eliminación lógica).
CREATE UNIQUE INDEX uq_usuario_nombre_usuario ON usuario (nombre_usuario) WHERE fecha_eliminacion IS NULL;
CREATE UNIQUE INDEX uq_usuario_tag_rfid ON usuario (tag_rfid) WHERE fecha_eliminacion IS NULL;
COMMENT ON TABLE  usuario IS 'Cuenta de acceso. Sin autorregistro: la crea y habilita el Administrador.';
COMMENT ON COLUMN usuario.password_hash IS 'Hash bcrypt (costo 12). Nunca texto plano (RNF-04).';
COMMENT ON COLUMN usuario.intentos_fallidos IS 'Intentos fallidos consecutivos (0 a 5); a los 5 se bloquea (RN-04).';
COMMENT ON COLUMN usuario.tag_rfid IS 'UID de la tarjeta RFID personal (Gestor de Drones).';
COMMENT ON COLUMN usuario.ultima_ubicacion_lat IS 'Última ubicación conocida (geolocalización del navegador al iniciar/cerrar sesión).';

-- ---------------------------------------------------------------------
-- usuario_rol: ruptura de la relación N:M entre usuario y rol
-- ---------------------------------------------------------------------
CREATE TABLE usuario_rol (
  id_usuario_rol           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_usuario               uuid          NOT NULL,
  id_rol                   uuid          NOT NULL,
  fecha_asignacion         timestamptz   NOT NULL DEFAULT now(),
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_usuario_rol PRIMARY KEY (id_usuario_rol),
  CONSTRAINT uq_usuario_rol UNIQUE (id_usuario, id_rol),
  CONSTRAINT fk_usuario_rol_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_usuario_rol_id_rol FOREIGN KEY (id_rol)
    REFERENCES rol (id_rol) ON DELETE RESTRICT,
  CONSTRAINT ck_usuario_rol_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
CREATE INDEX ix_usuario_rol_id_rol ON usuario_rol (id_rol);
COMMENT ON TABLE usuario_rol IS 'Tabla intermedia usuario N:M rol. Quitar un rol = estado INACTIVO (no se borra la fila).';

-- ---------------------------------------------------------------------
-- solicitud_cuenta: solicitud firmada por el jefe de sección
-- ---------------------------------------------------------------------
CREATE TABLE solicitud_cuenta (
  id_solicitud_cuenta      uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_usuario               uuid          NOT NULL,
  numero_solicitud         varchar(20)   NOT NULL,
  jefe_seccion             varchar(120)  NOT NULL,
  fecha_solicitud          date          NOT NULL,
  identidad_verificada     boolean       NOT NULL DEFAULT false,
  resultado                varchar(10)   NOT NULL DEFAULT 'PENDIENTE',
  id_usuario_verificador   uuid          NULL,
  fecha_verificacion       timestamptz   NULL,
  observacion              varchar(250)  NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_solicitud_cuenta PRIMARY KEY (id_solicitud_cuenta),
  CONSTRAINT uq_solicitud_cuenta_numero UNIQUE (numero_solicitud),
  CONSTRAINT fk_solicitud_cuenta_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_solicitud_cuenta_id_usuario_verificador FOREIGN KEY (id_usuario_verificador)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_solicitud_cuenta_resultado CHECK (resultado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA'))
);
CREATE INDEX ix_solicitud_cuenta_id_usuario ON solicitud_cuenta (id_usuario);
COMMENT ON TABLE solicitud_cuenta IS 'Respaldo de la creación de una cuenta; el Administrador la verifica antes de habilitarla.';


-- =====================================================================
-- 3. UBICACIÓN (división político-administrativa y geocercas)
-- =====================================================================

CREATE TABLE provincia (
  id_provincia             uuid          NOT NULL DEFAULT uuid_generate_v7(),
  codigo_dpa               char(2)       NOT NULL,
  nombre                   varchar(60)   NOT NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_provincia PRIMARY KEY (id_provincia),
  CONSTRAINT uq_provincia_codigo_dpa UNIQUE (codigo_dpa),
  CONSTRAINT ck_provincia_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);

CREATE TABLE canton (
  id_canton                uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_provincia             uuid          NOT NULL,
  codigo_dpa               char(4)       NOT NULL,
  nombre                   varchar(60)   NOT NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_canton PRIMARY KEY (id_canton),
  CONSTRAINT uq_canton_codigo_dpa UNIQUE (codigo_dpa),
  CONSTRAINT fk_canton_id_provincia FOREIGN KEY (id_provincia)
    REFERENCES provincia (id_provincia) ON DELETE RESTRICT,
  CONSTRAINT ck_canton_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
CREATE INDEX ix_canton_id_provincia ON canton (id_provincia);

CREATE TABLE parroquia (
  id_parroquia             uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_canton                uuid          NOT NULL,
  codigo_dpa               char(6)       NOT NULL,
  nombre                   varchar(80)   NOT NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_parroquia PRIMARY KEY (id_parroquia),
  CONSTRAINT uq_parroquia_codigo_dpa UNIQUE (codigo_dpa),
  CONSTRAINT fk_parroquia_id_canton FOREIGN KEY (id_canton)
    REFERENCES canton (id_canton) ON DELETE RESTRICT,
  CONSTRAINT ck_parroquia_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
CREATE INDEX ix_parroquia_id_canton ON parroquia (id_canton);

CREATE TABLE geocerca (
  id_geocerca              uuid                   NOT NULL DEFAULT uuid_generate_v7(),
  nombre                   varchar(80)            NOT NULL,
  descripcion              varchar(250)           NULL,
  area                     geometry(Polygon, 4326) NOT NULL,
  estado                   varchar(10)            NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz            NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid                   NULL,
  fecha_modificacion       timestamptz            NULL,
  id_usuario_modificacion  uuid                   NULL,
  fecha_eliminacion        timestamptz            NULL,
  id_usuario_eliminacion   uuid                   NULL,
  motivo_eliminacion       varchar(250)           NULL,
  CONSTRAINT pk_geocerca PRIMARY KEY (id_geocerca),
  CONSTRAINT uq_geocerca_nombre UNIQUE (nombre),
  CONSTRAINT ck_geocerca_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);
CREATE INDEX ix_geocerca_area ON geocerca USING gist (area);
COMMENT ON TABLE geocerca IS 'Polígono del área autorizada de operación. Las fotos se validan contra él.';


-- =====================================================================
-- 4. MISIONES, LOTES Y FOTOS
-- =====================================================================

CREATE TABLE mision (
  id_mision                uuid          NOT NULL DEFAULT uuid_generate_v7(),
  codigo_orden             varchar(30)   NOT NULL,
  descripcion              varchar(250)  NULL,
  sector                   varchar(80)   NULL,
  fecha_vuelo              date          NOT NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_mision PRIMARY KEY (id_mision),
  CONSTRAINT uq_mision_codigo_orden UNIQUE (codigo_orden)
);
COMMENT ON COLUMN mision.codigo_orden IS 'Código de la orden de misión (ej. OR-2026-118).';

CREATE TABLE lote_carga (
  id_lote_carga               uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_mision                   uuid          NOT NULL,
  id_usuario_operador         uuid          NOT NULL,
  estado_lote                 varchar(12)   NOT NULL DEFAULT 'EN_CURSO',
  total_fotos                 smallint      NOT NULL,
  fotos_procesadas            smallint      NOT NULL DEFAULT 0,
  fecha_inicio                timestamptz   NOT NULL DEFAULT now(),
  fecha_fin                   timestamptz   NULL,
  tiempo_procesamiento_seg    integer       NULL,
  fecha_creacion              timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion         uuid          NULL,
  fecha_modificacion          timestamptz   NULL,
  id_usuario_modificacion     uuid          NULL,
  fecha_eliminacion           timestamptz   NULL,
  id_usuario_eliminacion      uuid          NULL,
  motivo_eliminacion          varchar(250)  NULL,
  CONSTRAINT pk_lote_carga PRIMARY KEY (id_lote_carga),
  CONSTRAINT fk_lote_carga_id_mision FOREIGN KEY (id_mision)
    REFERENCES mision (id_mision) ON DELETE RESTRICT,
  CONSTRAINT fk_lote_carga_id_usuario_operador FOREIGN KEY (id_usuario_operador)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_lote_carga_estado CHECK (estado_lote IN ('EN_CURSO', 'INTERRUMPIDO', 'COMPLETO')),
  CONSTRAINT ck_lote_carga_total_fotos CHECK (total_fotos BETWEEN 1 AND 50),
  CONSTRAINT ck_lote_carga_fotos_procesadas CHECK (fotos_procesadas BETWEEN 0 AND total_fotos),
  CONSTRAINT ck_lote_carga_tiempo CHECK (tiempo_procesamiento_seg >= 0),
  CONSTRAINT ck_lote_carga_fechas CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);
CREATE INDEX ix_lote_carga_id_mision ON lote_carga (id_mision);
CREATE INDEX ix_lote_carga_id_usuario_operador ON lote_carga (id_usuario_operador);
COMMENT ON COLUMN lote_carga.tiempo_procesamiento_seg IS 'Segundos desde la carga hasta el mapa; indicador KPI-01 (RF-13).';

CREATE TABLE foto (
  id_foto                  uuid                 NOT NULL DEFAULT uuid_generate_v7(),
  id_lote_carga            uuid                 NOT NULL,
  id_parroquia             uuid                 NULL,
  id_geocerca              uuid                 NULL,
  nombre_archivo           varchar(255)         NOT NULL,
  hash_sha256              char(64)             NOT NULL,
  ruta_archivo             varchar(500)         NOT NULL,
  ruta_miniatura           varchar(500)         NULL,
  tipo_mime                varchar(20)          NOT NULL,
  tamano_bytes             integer              NOT NULL,
  fecha_captura            timestamptz          NULL,
  latitud                  numeric(9,6)         NULL,
  longitud                 numeric(9,6)         NULL,
  altitud_m                numeric(7,2)         NULL,
  ubicacion                geometry(Point, 4326) NULL,
  origen_coordenada        varchar(8)           NOT NULL DEFAULT 'NINGUNO',
  estado_foto              varchar(20)          NOT NULL,
  dentro_geocerca          boolean              NULL,
  id_usuario_validador     uuid                 NULL,
  fecha_validacion         timestamptz          NULL,
  fecha_creacion           timestamptz          NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid                 NULL,
  fecha_modificacion       timestamptz          NULL,
  id_usuario_modificacion  uuid                 NULL,
  fecha_eliminacion        timestamptz          NULL,
  id_usuario_eliminacion   uuid                 NULL,
  motivo_eliminacion       varchar(250)         NULL,
  CONSTRAINT pk_foto PRIMARY KEY (id_foto),
  CONSTRAINT uq_foto_hash_sha256 UNIQUE (hash_sha256),
  CONSTRAINT fk_foto_id_lote_carga FOREIGN KEY (id_lote_carga)
    REFERENCES lote_carga (id_lote_carga) ON DELETE RESTRICT,
  CONSTRAINT fk_foto_id_parroquia FOREIGN KEY (id_parroquia)
    REFERENCES parroquia (id_parroquia) ON DELETE RESTRICT,
  CONSTRAINT fk_foto_id_geocerca FOREIGN KEY (id_geocerca)
    REFERENCES geocerca (id_geocerca) ON DELETE RESTRICT,
  CONSTRAINT fk_foto_id_usuario_validador FOREIGN KEY (id_usuario_validador)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_foto_hash_sha256 CHECK (hash_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_foto_tipo_mime CHECK (tipo_mime IN ('image/jpeg', 'image/png')),
  CONSTRAINT ck_foto_tamano_bytes CHECK (tamano_bytes > 0 AND tamano_bytes <= 15728640),
  CONSTRAINT ck_foto_latitud CHECK (latitud BETWEEN -90 AND 90),
  CONSTRAINT ck_foto_longitud CHECK (longitud BETWEEN -180 AND 180),
  CONSTRAINT ck_foto_origen_coordenada CHECK (origen_coordenada IN ('EXIF', 'MANUAL', 'NINGUNO')),
  CONSTRAINT ck_foto_estado CHECK (estado_foto IN
    ('SIN_COORDENADAS', 'POR_VERIFICAR', 'FUERA_GEOCERCA', 'PENDIENTE_REVISION', 'VALIDADA')),
  CONSTRAINT ck_foto_coordenada_completa CHECK ((latitud IS NULL) = (longitud IS NULL))
);
CREATE INDEX ix_foto_id_lote_carga ON foto (id_lote_carga);
CREATE INDEX ix_foto_id_parroquia ON foto (id_parroquia);
CREATE INDEX ix_foto_id_geocerca ON foto (id_geocerca);
CREATE INDEX ix_foto_estado_foto ON foto (estado_foto);
CREATE INDEX ix_foto_ubicacion ON foto USING gist (ubicacion);
COMMENT ON COLUMN foto.hash_sha256 IS 'Huella SHA-256 del archivo; evita duplicados al reanudar un lote (RN-05).';
COMMENT ON COLUMN foto.tamano_bytes IS 'Tamaño del archivo en bytes; máximo 15 MB.';

CREATE TABLE coordenada_manual (
  id_coordenada_manual     uuid                  NOT NULL DEFAULT uuid_generate_v7(),
  id_foto                  uuid                  NOT NULL,
  latitud                  numeric(9,6)          NOT NULL,
  longitud                 numeric(9,6)          NOT NULL,
  ubicacion                geometry(Point, 4326) NOT NULL,
  fuente                   varchar(15)           NOT NULL,
  justificacion            varchar(500)          NOT NULL,
  id_usuario_asigna        uuid                  NOT NULL,
  fecha_asignacion         timestamptz           NOT NULL DEFAULT now(),
  estado_verificacion      varchar(13)           NOT NULL DEFAULT 'POR_VERIFICAR',
  distancia_plan_m         numeric(8,2)          NULL,
  id_usuario_verifica      uuid                  NULL,
  fecha_verificacion       timestamptz           NULL,
  motivo_rechazo           varchar(250)          NULL,
  fecha_creacion           timestamptz           NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid                  NULL,
  fecha_modificacion       timestamptz           NULL,
  id_usuario_modificacion  uuid                  NULL,
  fecha_eliminacion        timestamptz           NULL,
  id_usuario_eliminacion   uuid                  NULL,
  motivo_eliminacion       varchar(250)          NULL,
  CONSTRAINT pk_coordenada_manual PRIMARY KEY (id_coordenada_manual),
  CONSTRAINT fk_coordenada_manual_id_foto FOREIGN KEY (id_foto)
    REFERENCES foto (id_foto) ON DELETE RESTRICT,
  CONSTRAINT fk_coordenada_manual_id_usuario_asigna FOREIGN KEY (id_usuario_asigna)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_coordenada_manual_id_usuario_verifica FOREIGN KEY (id_usuario_verifica)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_coordenada_manual_latitud CHECK (latitud BETWEEN -90 AND 90),
  CONSTRAINT ck_coordenada_manual_longitud CHECK (longitud BETWEEN -180 AND 180),
  CONSTRAINT ck_coordenada_manual_fuente CHECK (fuente IN ('PLAN_VUELO', 'LOG_DRON', 'PUNTO_DESPEGUE')),
  CONSTRAINT ck_coordenada_manual_justificacion CHECK (char_length(btrim(justificacion)) >= 15),
  CONSTRAINT ck_coordenada_manual_estado CHECK (estado_verificacion IN ('POR_VERIFICAR', 'APROBADA', 'RECHAZADA')),
  CONSTRAINT ck_coordenada_manual_distancia CHECK (distancia_plan_m >= 0)
);
CREATE INDEX ix_coordenada_manual_id_foto ON coordenada_manual (id_foto);
CREATE INDEX ix_coordenada_manual_ubicacion ON coordenada_manual USING gist (ubicacion);
COMMENT ON COLUMN coordenada_manual.distancia_plan_m IS 'Distancia al punto más cercano del plan de vuelo; se aprueba si <= 500 m.';


-- =====================================================================
-- 5. EVENTOS TÁCTICOS
-- =====================================================================

CREATE TABLE tipo_actividad (
  id_tipo_actividad        uuid          NOT NULL DEFAULT uuid_generate_v7(),
  nombre                   varchar(60)   NOT NULL,
  descripcion              varchar(250)  NULL,
  estado                   varchar(10)   NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_tipo_actividad PRIMARY KEY (id_tipo_actividad),
  CONSTRAINT uq_tipo_actividad_nombre UNIQUE (nombre),
  CONSTRAINT ck_tipo_actividad_estado CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);

CREATE TABLE evento_tactico (
  id_evento_tactico        uuid                  NOT NULL DEFAULT uuid_generate_v7(),
  id_tipo_actividad        uuid                  NOT NULL,
  id_usuario_registra      uuid                  NOT NULL,
  id_parroquia             uuid                  NULL,
  fecha_evento             timestamptz           NOT NULL,
  descripcion              varchar(500)          NOT NULL,
  latitud                  numeric(9,6)          NOT NULL,
  longitud                 numeric(9,6)          NOT NULL,
  ubicacion                geometry(Point, 4326) NOT NULL,
  fecha_creacion           timestamptz           NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid                  NULL,
  fecha_modificacion       timestamptz           NULL,
  id_usuario_modificacion  uuid                  NULL,
  fecha_eliminacion        timestamptz           NULL,
  id_usuario_eliminacion   uuid                  NULL,
  motivo_eliminacion       varchar(250)          NULL,
  CONSTRAINT pk_evento_tactico PRIMARY KEY (id_evento_tactico),
  CONSTRAINT fk_evento_tactico_id_tipo_actividad FOREIGN KEY (id_tipo_actividad)
    REFERENCES tipo_actividad (id_tipo_actividad) ON DELETE RESTRICT,
  CONSTRAINT fk_evento_tactico_id_usuario_registra FOREIGN KEY (id_usuario_registra)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_evento_tactico_id_parroquia FOREIGN KEY (id_parroquia)
    REFERENCES parroquia (id_parroquia) ON DELETE RESTRICT,
  CONSTRAINT ck_evento_tactico_latitud CHECK (latitud BETWEEN -90 AND 90),
  CONSTRAINT ck_evento_tactico_longitud CHECK (longitud BETWEEN -180 AND 180)
);
CREATE INDEX ix_evento_tactico_id_tipo_actividad ON evento_tactico (id_tipo_actividad);
CREATE INDEX ix_evento_tactico_id_usuario_registra ON evento_tactico (id_usuario_registra);
CREATE INDEX ix_evento_tactico_id_parroquia ON evento_tactico (id_parroquia);
CREATE INDEX ix_evento_tactico_fecha_evento ON evento_tactico (fecha_evento);
CREATE INDEX ix_evento_tactico_ubicacion ON evento_tactico USING gist (ubicacion);

-- evento_foto: ruptura de la relación N:M entre evento_tactico y foto
CREATE TABLE evento_foto (
  id_evento_foto           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_evento_tactico        uuid          NOT NULL,
  id_foto                  uuid          NOT NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_evento_foto PRIMARY KEY (id_evento_foto),
  CONSTRAINT uq_evento_foto UNIQUE (id_evento_tactico, id_foto),
  CONSTRAINT fk_evento_foto_id_evento_tactico FOREIGN KEY (id_evento_tactico)
    REFERENCES evento_tactico (id_evento_tactico) ON DELETE RESTRICT,
  CONSTRAINT fk_evento_foto_id_foto FOREIGN KEY (id_foto)
    REFERENCES foto (id_foto) ON DELETE RESTRICT
);
CREATE INDEX ix_evento_foto_id_foto ON evento_foto (id_foto);


-- =====================================================================
-- 6. AUDITORÍA (inmutable, sin campos de control)
-- =====================================================================

CREATE TABLE auditoria (
  id_auditoria             uuid           NOT NULL DEFAULT uuid_generate_v7(),
  id_usuario               uuid           NULL,
  fecha_hora               timestamptz    NOT NULL DEFAULT now(),
  accion                   varchar(60)    NOT NULL,
  entidad                  varchar(40)    NULL,
  id_entidad               uuid           NULL,
  resultado                varchar(8)     NOT NULL,
  ip_origen                varchar(45)    NOT NULL,
  detalle                  varchar(1000)  NULL,
  CONSTRAINT pk_auditoria PRIMARY KEY (id_auditoria),
  CONSTRAINT fk_auditoria_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_auditoria_resultado CHECK (resultado IN ('EXITO', 'FALLO', 'DENEGADO'))
);
CREATE INDEX ix_auditoria_id_usuario ON auditoria (id_usuario);
CREATE INDEX ix_auditoria_fecha_hora ON auditoria (fecha_hora);
CREATE INDEX ix_auditoria_accion ON auditoria (accion);
COMMENT ON TABLE  auditoria IS 'Bitácora inmutable de acciones (solo INSERT).';
COMMENT ON COLUMN auditoria.id_usuario IS 'Nulo si el usuario no existe (p. ej. intento con usuario inválido).';

CREATE OR REPLACE FUNCTION fn_auditoria_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'La tabla auditoria es inmutable: no se permite %.', TG_OP;
END;
$$;

CREATE TRIGGER tg_auditoria_inmutable
  BEFORE UPDATE OR DELETE ON auditoria
  FOR EACH ROW EXECUTE FUNCTION fn_auditoria_inmutable();


-- =====================================================================
-- 7. GESTOR DE DRONES (inventario físico, préstamos con RFID/ESP32)
--    No está en los diagramas v1: agregar al DER en la siguiente versión.
-- =====================================================================

CREATE TABLE dron_fisico (
  id_dron_fisico           uuid          NOT NULL DEFAULT uuid_generate_v7(),
  codigo_interno           varchar(30)   NOT NULL,
  modelo                   varchar(80)   NOT NULL,
  marca                    varchar(60)   NULL,
  version                  varchar(30)   NULL,
  anio_compra              smallint      NULL,
  tag_rfid                 varchar(50)   NULL,
  estado_dron              varchar(15)   NOT NULL DEFAULT 'DISPONIBLE',
  horas_vuelo              numeric(8,2)  NOT NULL DEFAULT 0,
  bateria_porcentaje       smallint      NULL,
  fecha_bateria            timestamptz   NULL,
  ubicacion_bodega         varchar(80)   NULL,
  foto                     varchar(500)  NULL,
  observaciones            varchar(500)  NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_dron_fisico PRIMARY KEY (id_dron_fisico),
  CONSTRAINT uq_dron_fisico_codigo_interno UNIQUE (codigo_interno),
  CONSTRAINT uq_dron_fisico_tag_rfid UNIQUE (tag_rfid),
  CONSTRAINT ck_dron_fisico_estado CHECK (estado_dron IN ('DISPONIBLE', 'PRESTADO', 'MANTENIMIENTO', 'BAJA')),
  CONSTRAINT ck_dron_fisico_anio_compra CHECK (anio_compra BETWEEN 2000 AND 2100),
  CONSTRAINT ck_dron_fisico_horas_vuelo CHECK (horas_vuelo >= 0),
  CONSTRAINT ck_dron_fisico_bateria CHECK (bateria_porcentaje BETWEEN 0 AND 100)
);
COMMENT ON TABLE dron_fisico IS 'Inventario de drones físicos de la unidad.';

CREATE TABLE prestamo_dron (
  id_prestamo_dron         uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_dron_fisico           uuid          NOT NULL,
  id_usuario_salida        uuid          NOT NULL,
  fecha_salida             timestamptz   NOT NULL DEFAULT now(),
  id_usuario_entrada       uuid          NULL,
  fecha_entrada            timestamptz   NULL,
  origen                   varchar(6)    NOT NULL DEFAULT 'ESP32',
  observaciones            varchar(500)  NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_prestamo_dron PRIMARY KEY (id_prestamo_dron),
  CONSTRAINT fk_prestamo_dron_id_dron_fisico FOREIGN KEY (id_dron_fisico)
    REFERENCES dron_fisico (id_dron_fisico) ON DELETE RESTRICT,
  CONSTRAINT fk_prestamo_dron_id_usuario_salida FOREIGN KEY (id_usuario_salida)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_prestamo_dron_id_usuario_entrada FOREIGN KEY (id_usuario_entrada)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_prestamo_dron_origen CHECK (origen IN ('ESP32', 'MANUAL')),
  CONSTRAINT ck_prestamo_dron_fechas CHECK (fecha_entrada IS NULL OR fecha_entrada >= fecha_salida),
  CONSTRAINT ck_prestamo_dron_entrada_completa CHECK ((id_usuario_entrada IS NULL) = (fecha_entrada IS NULL))
);
CREATE INDEX ix_prestamo_dron_id_dron_fisico ON prestamo_dron (id_dron_fisico);
CREATE INDEX ix_prestamo_dron_id_usuario_salida ON prestamo_dron (id_usuario_salida);
CREATE INDEX ix_prestamo_dron_id_usuario_entrada ON prestamo_dron (id_usuario_entrada);
-- Un dron solo puede tener un préstamo abierto a la vez.
CREATE UNIQUE INDEX uq_prestamo_dron_en_curso ON prestamo_dron (id_dron_fisico)
  WHERE fecha_entrada IS NULL AND fecha_eliminacion IS NULL;
COMMENT ON TABLE prestamo_dron IS 'Salida (préstamo) y entrada (devolución) de un dron. Abierto mientras fecha_entrada es nula.';

CREATE TABLE movimiento_pendiente (
  id_movimiento_pendiente  uuid          NOT NULL DEFAULT uuid_generate_v7(),
  tipo                     varchar(15)   NOT NULL,
  id_dron_fisico           uuid          NULL,
  id_usuario               uuid          NULL,
  tag_conocido             varchar(50)   NOT NULL,
  resuelto                 boolean       NOT NULL DEFAULT false,
  id_usuario_resuelve      uuid          NULL,
  id_prestamo_dron         uuid          NULL,
  fecha_resolucion         timestamptz   NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_movimiento_pendiente PRIMARY KEY (id_movimiento_pendiente),
  CONSTRAINT fk_movimiento_pendiente_id_dron_fisico FOREIGN KEY (id_dron_fisico)
    REFERENCES dron_fisico (id_dron_fisico) ON DELETE RESTRICT,
  CONSTRAINT fk_movimiento_pendiente_id_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_movimiento_pendiente_id_usuario_resuelve FOREIGN KEY (id_usuario_resuelve)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_movimiento_pendiente_id_prestamo_dron FOREIGN KEY (id_prestamo_dron)
    REFERENCES prestamo_dron (id_prestamo_dron) ON DELETE RESTRICT,
  CONSTRAINT ck_movimiento_pendiente_tipo CHECK (tipo IN ('FALTA_USUARIO', 'FALTA_DRON'))
);
CREATE INDEX ix_movimiento_pendiente_id_dron_fisico ON movimiento_pendiente (id_dron_fisico);
CREATE INDEX ix_movimiento_pendiente_id_usuario ON movimiento_pendiente (id_usuario);
CREATE INDEX ix_movimiento_pendiente_pendientes ON movimiento_pendiente (fecha_creacion) WHERE resuelto = false;
COMMENT ON TABLE movimiento_pendiente IS 'Lectura RFID incompleta (solo dron o solo usuario) que se completa desde la web.';

CREATE TABLE tarea_mantenimiento (
  id_tarea_mantenimiento   uuid          NOT NULL DEFAULT uuid_generate_v7(),
  id_dron_fisico           uuid          NOT NULL,
  id_usuario_registra      uuid          NOT NULL,
  descripcion              varchar(500)  NOT NULL,
  prioridad                varchar(5)    NOT NULL DEFAULT 'MEDIA',
  tecnico_asignado         varchar(120)  NULL,
  estado_tarea             varchar(10)   NOT NULL DEFAULT 'PENDIENTE',
  fecha_completada         timestamptz   NULL,
  fecha_creacion           timestamptz   NOT NULL DEFAULT now(),
  id_usuario_creacion      uuid          NULL,
  fecha_modificacion       timestamptz   NULL,
  id_usuario_modificacion  uuid          NULL,
  fecha_eliminacion        timestamptz   NULL,
  id_usuario_eliminacion   uuid          NULL,
  motivo_eliminacion       varchar(250)  NULL,
  CONSTRAINT pk_tarea_mantenimiento PRIMARY KEY (id_tarea_mantenimiento),
  CONSTRAINT fk_tarea_mantenimiento_id_dron_fisico FOREIGN KEY (id_dron_fisico)
    REFERENCES dron_fisico (id_dron_fisico) ON DELETE RESTRICT,
  CONSTRAINT fk_tarea_mantenimiento_id_usuario_registra FOREIGN KEY (id_usuario_registra)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_tarea_mantenimiento_prioridad CHECK (prioridad IN ('ALTA', 'MEDIA', 'BAJA')),
  CONSTRAINT ck_tarea_mantenimiento_estado CHECK (estado_tarea IN ('PENDIENTE', 'COMPLETADA')),
  CONSTRAINT ck_tarea_mantenimiento_completada CHECK ((estado_tarea = 'COMPLETADA') = (fecha_completada IS NOT NULL))
);
CREATE INDEX ix_tarea_mantenimiento_id_dron_fisico ON tarea_mantenimiento (id_dron_fisico);
CREATE INDEX ix_tarea_mantenimiento_pendientes ON tarea_mantenimiento (id_dron_fisico) WHERE estado_tarea = 'PENDIENTE';


-- =====================================================================
-- 8. DATOS INICIALES (catálogos de seguridad)
--    El usuario admin.simtrg lo crea el backend al arrancar (AdminSeeder),
--    para no dejar un hash de contraseña fijo en este archivo.
-- =====================================================================

INSERT INTO rol (nombre, descripcion) VALUES
  ('OPERADOR',      'Carga lotes de fotos, asigna coordenadas manuales y registra eventos.'),
  ('SUPERVISOR',    'Verifica coordenadas manuales, valida o da de baja fotos y consulta mapas de calor.'),
  ('ADMINISTRADOR', 'Crea, verifica y habilita cuentas, asigna roles y consulta la auditoría.'),
  ('BODEGUERO',     'Administra el inventario de drones físicos y sus préstamos.');

INSERT INTO permiso (codigo, nombre, modulo) VALUES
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
  ('DRON_PRESTAMO_REGISTRAR', 'Registrar préstamos y devoluciones',        'DRONES');

INSERT INTO rol_permiso (id_rol, id_permiso)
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
JOIN permiso p ON p.codigo = m.permiso;

COMMIT;
