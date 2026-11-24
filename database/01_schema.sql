-- =====================================================================
-- SIMTRG - Esquema REAL de la base de datos (generado, NO editar a mano)
-- Generado : 2026-11-24 08:54 con database/exportar_schema.sh
-- Origen   : base simtrg_db creada desde cero con todas las migraciones
-- Comando  : pg_dump --schema-only --no-owner --no-privileges
--
-- La base la crean las migraciones de TypeORM del backend
-- (simtrg-backend/src/infrastructure/database/migrations).
-- El diseño completo y comentado está en database/00_diseno_objetivo.sql.
-- =====================================================================

--
-- PostgreSQL database dump
--

-- Dumped from database version 15.8
-- Dumped by pg_dump version 15.8

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: tiger; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA tiger;


--
-- Name: tiger_data; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA tiger_data;


--
-- Name: topology; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA topology;


--
-- Name: SCHEMA topology; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA topology IS 'PostGIS Topology schema';


--
-- Name: fuzzystrmatch; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS fuzzystrmatch WITH SCHEMA public;


--
-- Name: EXTENSION fuzzystrmatch; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION fuzzystrmatch IS 'determine similarities and distance between strings';


--
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


--
-- Name: postgis_tiger_geocoder; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis_tiger_geocoder WITH SCHEMA tiger;


--
-- Name: EXTENSION postgis_tiger_geocoder; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION postgis_tiger_geocoder IS 'PostGIS tiger geocoder and reverse geocoder';


--
-- Name: postgis_topology; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis_topology WITH SCHEMA topology;


--
-- Name: EXTENSION postgis_topology; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION postgis_topology IS 'PostGIS topology spatial types and functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: auditoria_logs_tipo_evento_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.auditoria_logs_tipo_evento_enum AS ENUM (
    'LOGIN',
    'LOGOUT',
    'CREATE',
    'UPDATE',
    'DELETE'
);


--
-- Name: dron_fisico_estado_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.dron_fisico_estado_enum AS ENUM (
    'DISPONIBLE',
    'PRESTADO',
    'MANTENIMIENTO',
    'BAJA'
);


--
-- Name: fotos_dron_origen_coordenada_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fotos_dron_origen_coordenada_enum AS ENUM (
    'GPS_EXIF',
    'MANUAL'
);


--
-- Name: movimiento_pendiente_tipo_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.movimiento_pendiente_tipo_enum AS ENUM (
    'FALTA_USUARIO',
    'FALTA_DRON'
);


--
-- Name: prestamo_dron_origen_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prestamo_dron_origen_enum AS ENUM (
    'ESP32',
    'MANUAL'
);


--
-- Name: tarea_mantenimiento_estado_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tarea_mantenimiento_estado_enum AS ENUM (
    'PENDIENTE',
    'COMPLETADA'
);


--
-- Name: tarea_mantenimiento_prioridad_enum; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tarea_mantenimiento_prioridad_enum AS ENUM (
    'ALTA',
    'MEDIA',
    'BAJA'
);


--
-- Name: uuid_generate_v7(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.uuid_generate_v7() RETURNS uuid
    LANGUAGE plpgsql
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: auditoria_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auditoria_logs (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "timestamp" timestamp with time zone DEFAULT now() NOT NULL,
    tipo_evento public.auditoria_logs_tipo_evento_enum NOT NULL,
    metodo_http character varying(10) NOT NULL,
    url character varying(500) NOT NULL,
    usuario_id uuid,
    username character varying(50),
    rol character varying(30),
    ip character varying(45),
    latitud double precision,
    longitud double precision,
    provincia character varying,
    canton character varying,
    parroquia character varying,
    detalle jsonb,
    exitoso boolean DEFAULT true NOT NULL,
    mensaje_error text
);


--
-- Name: dron_fisico; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dron_fisico (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    codigo_interno character varying NOT NULL,
    modelo character varying NOT NULL,
    marca character varying,
    tag_rfid character varying,
    estado public.dron_fisico_estado_enum DEFAULT 'DISPONIBLE'::public.dron_fisico_estado_enum NOT NULL,
    observaciones text,
    activo boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    foto character varying,
    version character varying,
    anio_compra integer,
    horas_vuelo numeric DEFAULT 0 NOT NULL,
    bateria_porcentaje integer,
    bateria_actualizada timestamp with time zone,
    ubicacion_bodega character varying
);


--
-- Name: evento_fotos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evento_fotos (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    evento_tactico_id uuid NOT NULL,
    ruta_archivo character varying NOT NULL,
    ruta_miniatura character varying NOT NULL,
    nombre_archivo character varying NOT NULL,
    tamano_bytes bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: eventos_tacticos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.eventos_tacticos (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    fecha_hora timestamp with time zone NOT NULL,
    latitud double precision NOT NULL,
    longitud double precision NOT NULL,
    tipo_actividad_id uuid NOT NULL,
    descripcion_detallada text NOT NULL,
    operador_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    provincia character varying,
    canton character varying,
    parroquia character varying
);


--
-- Name: fotos_dron; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fotos_dron (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    ruta_archivo character varying NOT NULL,
    ruta_miniatura character varying NOT NULL,
    latitud double precision,
    longitud double precision,
    fecha_captura timestamp with time zone,
    es_coordenada_manual boolean DEFAULT false NOT NULL,
    origen_coordenada public.fotos_dron_origen_coordenada_enum,
    dentro_de_geocerca boolean DEFAULT false NOT NULL,
    nombre_archivo character varying NOT NULL,
    tamano_bytes bigint NOT NULL,
    operador_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    provincia character varying,
    canton character varying,
    parroquia character varying
);


--
-- Name: limites_cantones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.limites_cantones (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    provincia character varying NOT NULL,
    canton character varying NOT NULL,
    geom public.geometry(MultiPolygon,4326) NOT NULL
);


--
-- Name: limites_parroquias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.limites_parroquias (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    provincia character varying NOT NULL,
    canton character varying NOT NULL,
    parroquia character varying NOT NULL,
    codigo_inec character varying NOT NULL,
    geom public.geometry(MultiPolygon,4326) NOT NULL
);


--
-- Name: migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.migrations (
    id integer NOT NULL,
    "timestamp" bigint NOT NULL,
    name character varying NOT NULL
);


--
-- Name: migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.migrations_id_seq OWNED BY public.migrations.id;


--
-- Name: movimiento_pendiente; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.movimiento_pendiente (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tipo public.movimiento_pendiente_tipo_enum NOT NULL,
    dron_id uuid,
    usuario_id uuid,
    tag_conocido character varying NOT NULL,
    resuelto boolean DEFAULT false NOT NULL,
    resuelto_por_id uuid,
    prestamo_id uuid,
    fecha_resolucion timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: permiso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permiso (
    id_permiso uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(100) NOT NULL,
    modulo character varying(30) NOT NULL,
    estado character varying(10) DEFAULT 'ACTIVO'::character varying NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_permiso_estado CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'INACTIVO'::character varying])::text[]))),
    CONSTRAINT ck_permiso_modulo CHECK (((modulo)::text = ANY ((ARRAY['CUENTAS'::character varying, 'FOTOS'::character varying, 'GEOESPACIAL'::character varying, 'EVENTOS'::character varying, 'AUDITORIA'::character varying, 'DRONES'::character varying])::text[])))
);


--
-- Name: persona; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.persona (
    id_persona uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    grado character varying(15),
    nombres character varying(80) NOT NULL,
    apellidos character varying(80) NOT NULL,
    cedula character(10),
    correo character varying(120),
    telefono character varying(15),
    seccion character varying(60),
    fecha_nacimiento date,
    chapa character varying(50),
    foto character varying(500),
    estado character varying(10) DEFAULT 'ACTIVO'::character varying NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_persona_cedula CHECK ((cedula ~ '^[0-9]{10}$'::text)),
    CONSTRAINT ck_persona_correo CHECK (((correo)::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)),
    CONSTRAINT ck_persona_estado CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'INACTIVO'::character varying])::text[])))
);


--
-- Name: prestamo_dron; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prestamo_dron (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    dron_id uuid NOT NULL,
    usuario_salida_id uuid NOT NULL,
    fecha_salida timestamp with time zone DEFAULT now() NOT NULL,
    usuario_entrada_id uuid,
    fecha_entrada timestamp with time zone,
    origen public.prestamo_dron_origen_enum DEFAULT 'ESP32'::public.prestamo_dron_origen_enum NOT NULL,
    observaciones text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: rol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rol (
    id_rol uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    nombre character varying(30) NOT NULL,
    descripcion character varying(200),
    estado character varying(10) DEFAULT 'ACTIVO'::character varying NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_rol_estado CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'INACTIVO'::character varying])::text[])))
);


--
-- Name: rol_permiso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rol_permiso (
    id_rol_permiso uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    id_rol uuid NOT NULL,
    id_permiso uuid NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250)
);


--
-- Name: solicitud_cuenta; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solicitud_cuenta (
    id_solicitud_cuenta uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    id_usuario uuid NOT NULL,
    numero_solicitud character varying(20) NOT NULL,
    jefe_seccion character varying(120) NOT NULL,
    fecha_solicitud date NOT NULL,
    identidad_verificada boolean DEFAULT false NOT NULL,
    resultado character varying(10) DEFAULT 'PENDIENTE'::character varying NOT NULL,
    id_usuario_verificador uuid,
    fecha_verificacion timestamp with time zone,
    observacion character varying(250),
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_solicitud_cuenta_resultado CHECK (((resultado)::text = ANY ((ARRAY['PENDIENTE'::character varying, 'APROBADA'::character varying, 'RECHAZADA'::character varying])::text[])))
);


--
-- Name: tarea_mantenimiento; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tarea_mantenimiento (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    dron_id uuid NOT NULL,
    descripcion text NOT NULL,
    prioridad public.tarea_mantenimiento_prioridad_enum DEFAULT 'MEDIA'::public.tarea_mantenimiento_prioridad_enum NOT NULL,
    tecnico_asignado character varying,
    estado public.tarea_mantenimiento_estado_enum DEFAULT 'PENDIENTE'::public.tarea_mantenimiento_estado_enum NOT NULL,
    creado_por_id uuid NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_completada timestamp with time zone
);


--
-- Name: tipos_actividad; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tipos_actividad (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    nombre character varying(100) NOT NULL,
    descripcion text,
    activo boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: usuario; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario (
    id_usuario uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    id_persona uuid NOT NULL,
    nombre_usuario character varying(50) NOT NULL,
    password_hash character varying(255) NOT NULL,
    estado_cuenta character varying(15) DEFAULT 'PENDIENTE'::character varying NOT NULL,
    intentos_fallidos smallint DEFAULT 0 NOT NULL,
    fecha_ultimo_acceso timestamp with time zone,
    fecha_cambio_clave timestamp with time zone,
    tag_rfid character varying(50),
    ultima_ubicacion_lat numeric(9,6),
    ultima_ubicacion_lon numeric(9,6),
    ultima_ubicacion_provincia character varying(60),
    ultima_ubicacion_canton character varying(60),
    ultima_ubicacion_parroquia character varying(80),
    ultima_ubicacion_fecha timestamp with time zone,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_usuario_estado_cuenta CHECK (((estado_cuenta)::text = ANY ((ARRAY['PENDIENTE'::character varying, 'CAMBIO_CLAVE'::character varying, 'ACTIVA'::character varying, 'BLOQUEADA'::character varying])::text[]))),
    CONSTRAINT ck_usuario_intentos_fallidos CHECK (((intentos_fallidos >= 0) AND (intentos_fallidos <= 5))),
    CONSTRAINT ck_usuario_ubicacion_lat CHECK (((ultima_ubicacion_lat >= ('-90'::integer)::numeric) AND (ultima_ubicacion_lat <= (90)::numeric))),
    CONSTRAINT ck_usuario_ubicacion_lon CHECK (((ultima_ubicacion_lon >= ('-180'::integer)::numeric) AND (ultima_ubicacion_lon <= (180)::numeric)))
);


--
-- Name: usuario_rol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario_rol (
    id_usuario_rol uuid DEFAULT public.uuid_generate_v7() NOT NULL,
    id_usuario uuid NOT NULL,
    id_rol uuid NOT NULL,
    fecha_asignacion timestamp with time zone DEFAULT now() NOT NULL,
    estado character varying(10) DEFAULT 'ACTIVO'::character varying NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_creacion uuid,
    fecha_modificacion timestamp with time zone,
    id_usuario_modificacion uuid,
    fecha_eliminacion timestamp with time zone,
    id_usuario_eliminacion uuid,
    motivo_eliminacion character varying(250),
    CONSTRAINT ck_usuario_rol_estado CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'INACTIVO'::character varying])::text[])))
);


--
-- Name: migrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations ALTER COLUMN id SET DEFAULT nextval('public.migrations_id_seq'::regclass);


--
-- Name: migrations PK_8c82d7f526340ab734260ea46be; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations
    ADD CONSTRAINT "PK_8c82d7f526340ab734260ea46be" PRIMARY KEY (id);


--
-- Name: auditoria_logs PK_auditoria_logs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria_logs
    ADD CONSTRAINT "PK_auditoria_logs" PRIMARY KEY (id);


--
-- Name: dron_fisico PK_dron_fisico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dron_fisico
    ADD CONSTRAINT "PK_dron_fisico" PRIMARY KEY (id);


--
-- Name: evento_fotos PK_evento_fotos; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evento_fotos
    ADD CONSTRAINT "PK_evento_fotos" PRIMARY KEY (id);


--
-- Name: eventos_tacticos PK_eventos_tacticos; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_tacticos
    ADD CONSTRAINT "PK_eventos_tacticos" PRIMARY KEY (id);


--
-- Name: fotos_dron PK_fotos_dron; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fotos_dron
    ADD CONSTRAINT "PK_fotos_dron" PRIMARY KEY (id);


--
-- Name: limites_cantones PK_limites_cantones; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.limites_cantones
    ADD CONSTRAINT "PK_limites_cantones" PRIMARY KEY (id);


--
-- Name: limites_parroquias PK_limites_parroquias; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.limites_parroquias
    ADD CONSTRAINT "PK_limites_parroquias" PRIMARY KEY (id);


--
-- Name: movimiento_pendiente PK_movimiento_pendiente; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimiento_pendiente
    ADD CONSTRAINT "PK_movimiento_pendiente" PRIMARY KEY (id);


--
-- Name: prestamo_dron PK_prestamo_dron; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prestamo_dron
    ADD CONSTRAINT "PK_prestamo_dron" PRIMARY KEY (id);


--
-- Name: tarea_mantenimiento PK_tarea_mantenimiento; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tarea_mantenimiento
    ADD CONSTRAINT "PK_tarea_mantenimiento" PRIMARY KEY (id);


--
-- Name: tipos_actividad PK_tipos_actividad; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_actividad
    ADD CONSTRAINT "PK_tipos_actividad" PRIMARY KEY (id);


--
-- Name: dron_fisico UQ_dron_fisico_codigo_interno; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dron_fisico
    ADD CONSTRAINT "UQ_dron_fisico_codigo_interno" UNIQUE (codigo_interno);


--
-- Name: tipos_actividad UQ_tipos_actividad_nombre; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipos_actividad
    ADD CONSTRAINT "UQ_tipos_actividad_nombre" UNIQUE (nombre);


--
-- Name: permiso pk_permiso; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permiso
    ADD CONSTRAINT pk_permiso PRIMARY KEY (id_permiso);


--
-- Name: persona pk_persona; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.persona
    ADD CONSTRAINT pk_persona PRIMARY KEY (id_persona);


--
-- Name: rol pk_rol; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT pk_rol PRIMARY KEY (id_rol);


--
-- Name: rol_permiso pk_rol_permiso; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT pk_rol_permiso PRIMARY KEY (id_rol_permiso);


--
-- Name: solicitud_cuenta pk_solicitud_cuenta; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitud_cuenta
    ADD CONSTRAINT pk_solicitud_cuenta PRIMARY KEY (id_solicitud_cuenta);


--
-- Name: usuario pk_usuario; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT pk_usuario PRIMARY KEY (id_usuario);


--
-- Name: usuario_rol pk_usuario_rol; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT pk_usuario_rol PRIMARY KEY (id_usuario_rol);


--
-- Name: permiso uq_permiso_codigo; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permiso
    ADD CONSTRAINT uq_permiso_codigo UNIQUE (codigo);


--
-- Name: rol uq_rol_nombre; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT uq_rol_nombre UNIQUE (nombre);


--
-- Name: rol_permiso uq_rol_permiso; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT uq_rol_permiso UNIQUE (id_rol, id_permiso);


--
-- Name: solicitud_cuenta uq_solicitud_cuenta_numero; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitud_cuenta
    ADD CONSTRAINT uq_solicitud_cuenta_numero UNIQUE (numero_solicitud);


--
-- Name: usuario uq_usuario_id_persona; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT uq_usuario_id_persona UNIQUE (id_persona);


--
-- Name: usuario_rol uq_usuario_rol; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT uq_usuario_rol UNIQUE (id_usuario, id_rol);


--
-- Name: IDX_auditoria_logs_timestamp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_auditoria_logs_timestamp" ON public.auditoria_logs USING btree ("timestamp");


--
-- Name: IDX_auditoria_logs_tipo_evento; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_auditoria_logs_tipo_evento" ON public.auditoria_logs USING btree (tipo_evento);


--
-- Name: IDX_auditoria_logs_usuario_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_auditoria_logs_usuario_id" ON public.auditoria_logs USING btree (usuario_id);


--
-- Name: IDX_evento_fotos_evento; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_evento_fotos_evento" ON public.evento_fotos USING btree (evento_tactico_id);


--
-- Name: IDX_eventos_coordenadas; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_eventos_coordenadas" ON public.eventos_tacticos USING btree (latitud, longitud);


--
-- Name: IDX_eventos_fecha_hora; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_eventos_fecha_hora" ON public.eventos_tacticos USING btree (fecha_hora);


--
-- Name: IDX_eventos_operador; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_eventos_operador" ON public.eventos_tacticos USING btree (operador_id);


--
-- Name: IDX_eventos_tipo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_eventos_tipo" ON public.eventos_tacticos USING btree (tipo_actividad_id);


--
-- Name: IDX_fotos_dron_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_fotos_dron_fecha" ON public.fotos_dron USING btree (fecha_captura);


--
-- Name: IDX_fotos_dron_geocerca; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_fotos_dron_geocerca" ON public.fotos_dron USING btree (dentro_de_geocerca);


--
-- Name: IDX_fotos_dron_operador; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_fotos_dron_operador" ON public.fotos_dron USING btree (operador_id);


--
-- Name: IDX_limites_cantones_geom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_limites_cantones_geom" ON public.limites_cantones USING gist (geom);


--
-- Name: IDX_limites_parroquias_geom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_limites_parroquias_geom" ON public.limites_parroquias USING gist (geom);


--
-- Name: IDX_movimiento_pendiente_resuelto; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_movimiento_pendiente_resuelto" ON public.movimiento_pendiente USING btree (resuelto) WHERE (resuelto = false);


--
-- Name: IDX_prestamo_dron_dron_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_prestamo_dron_dron_id" ON public.prestamo_dron USING btree (dron_id);


--
-- Name: IDX_prestamo_dron_en_curso; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_prestamo_dron_en_curso" ON public.prestamo_dron USING btree (dron_id) WHERE (fecha_entrada IS NULL);


--
-- Name: IDX_tarea_mantenimiento_pendientes; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_tarea_mantenimiento_pendientes" ON public.tarea_mantenimiento USING btree (estado) WHERE (estado = 'PENDIENTE'::public.tarea_mantenimiento_estado_enum);


--
-- Name: UQ_dron_fisico_tag_rfid; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "UQ_dron_fisico_tag_rfid" ON public.dron_fisico USING btree (tag_rfid) WHERE (tag_rfid IS NOT NULL);


--
-- Name: ix_rol_permiso_id_permiso; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_rol_permiso_id_permiso ON public.rol_permiso USING btree (id_permiso);


--
-- Name: ix_solicitud_cuenta_id_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_solicitud_cuenta_id_usuario ON public.solicitud_cuenta USING btree (id_usuario);


--
-- Name: ix_usuario_rol_id_rol; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_usuario_rol_id_rol ON public.usuario_rol USING btree (id_rol);


--
-- Name: uq_persona_cedula; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_persona_cedula ON public.persona USING btree (cedula) WHERE (fecha_eliminacion IS NULL);


--
-- Name: uq_persona_correo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_persona_correo ON public.persona USING btree (correo) WHERE (fecha_eliminacion IS NULL);


--
-- Name: uq_usuario_nombre_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_usuario_nombre_usuario ON public.usuario USING btree (nombre_usuario) WHERE (fecha_eliminacion IS NULL);


--
-- Name: uq_usuario_tag_rfid; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_usuario_tag_rfid ON public.usuario USING btree (tag_rfid) WHERE (fecha_eliminacion IS NULL);


--
-- Name: evento_fotos FK_evento_fotos_evento; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evento_fotos
    ADD CONSTRAINT "FK_evento_fotos_evento" FOREIGN KEY (evento_tactico_id) REFERENCES public.eventos_tacticos(id) ON DELETE CASCADE;


--
-- Name: eventos_tacticos FK_eventos_tipo_actividad; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_tacticos
    ADD CONSTRAINT "FK_eventos_tipo_actividad" FOREIGN KEY (tipo_actividad_id) REFERENCES public.tipos_actividad(id) ON DELETE RESTRICT;


--
-- Name: movimiento_pendiente FK_movimiento_pendiente_dron; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimiento_pendiente
    ADD CONSTRAINT "FK_movimiento_pendiente_dron" FOREIGN KEY (dron_id) REFERENCES public.dron_fisico(id) ON DELETE RESTRICT;


--
-- Name: movimiento_pendiente FK_movimiento_pendiente_prestamo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimiento_pendiente
    ADD CONSTRAINT "FK_movimiento_pendiente_prestamo" FOREIGN KEY (prestamo_id) REFERENCES public.prestamo_dron(id) ON DELETE RESTRICT;


--
-- Name: prestamo_dron FK_prestamo_dron_dron; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prestamo_dron
    ADD CONSTRAINT "FK_prestamo_dron_dron" FOREIGN KEY (dron_id) REFERENCES public.dron_fisico(id) ON DELETE RESTRICT;


--
-- Name: tarea_mantenimiento FK_tarea_mantenimiento_dron; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tarea_mantenimiento
    ADD CONSTRAINT "FK_tarea_mantenimiento_dron" FOREIGN KEY (dron_id) REFERENCES public.dron_fisico(id) ON DELETE RESTRICT;


--
-- Name: eventos_tacticos fk_eventos_tacticos_operador_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_tacticos
    ADD CONSTRAINT fk_eventos_tacticos_operador_id FOREIGN KEY (operador_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: fotos_dron fk_fotos_dron_operador_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fotos_dron
    ADD CONSTRAINT fk_fotos_dron_operador_id FOREIGN KEY (operador_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: movimiento_pendiente fk_movimiento_pendiente_resuelto_por_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimiento_pendiente
    ADD CONSTRAINT fk_movimiento_pendiente_resuelto_por_id FOREIGN KEY (resuelto_por_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: movimiento_pendiente fk_movimiento_pendiente_usuario_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movimiento_pendiente
    ADD CONSTRAINT fk_movimiento_pendiente_usuario_id FOREIGN KEY (usuario_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: prestamo_dron fk_prestamo_dron_usuario_entrada_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prestamo_dron
    ADD CONSTRAINT fk_prestamo_dron_usuario_entrada_id FOREIGN KEY (usuario_entrada_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: prestamo_dron fk_prestamo_dron_usuario_salida_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prestamo_dron
    ADD CONSTRAINT fk_prestamo_dron_usuario_salida_id FOREIGN KEY (usuario_salida_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: rol_permiso fk_rol_permiso_id_permiso; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT fk_rol_permiso_id_permiso FOREIGN KEY (id_permiso) REFERENCES public.permiso(id_permiso) ON DELETE RESTRICT;


--
-- Name: rol_permiso fk_rol_permiso_id_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT fk_rol_permiso_id_rol FOREIGN KEY (id_rol) REFERENCES public.rol(id_rol) ON DELETE RESTRICT;


--
-- Name: solicitud_cuenta fk_solicitud_cuenta_id_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitud_cuenta
    ADD CONSTRAINT fk_solicitud_cuenta_id_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: solicitud_cuenta fk_solicitud_cuenta_id_usuario_verificador; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitud_cuenta
    ADD CONSTRAINT fk_solicitud_cuenta_id_usuario_verificador FOREIGN KEY (id_usuario_verificador) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: tarea_mantenimiento fk_tarea_mantenimiento_creado_por_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tarea_mantenimiento
    ADD CONSTRAINT fk_tarea_mantenimiento_creado_por_id FOREIGN KEY (creado_por_id) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- Name: usuario fk_usuario_id_persona; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT fk_usuario_id_persona FOREIGN KEY (id_persona) REFERENCES public.persona(id_persona) ON DELETE RESTRICT;


--
-- Name: usuario_rol fk_usuario_rol_id_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT fk_usuario_rol_id_rol FOREIGN KEY (id_rol) REFERENCES public.rol(id_rol) ON DELETE RESTRICT;


--
-- Name: usuario_rol fk_usuario_rol_id_usuario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario_rol
    ADD CONSTRAINT fk_usuario_rol_id_usuario FOREIGN KEY (id_usuario) REFERENCES public.usuario(id_usuario) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

