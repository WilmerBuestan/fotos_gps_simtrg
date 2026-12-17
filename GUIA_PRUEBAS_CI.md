# SIMTRG — Guía de pruebas e integración continua

Esta guía explica cómo se verifica el backend de SIMTRG: el análisis estático, las pruebas unitarias, las de integración y las funcionales de cada microservicio, y el pipeline de GitHub Actions que las ejecuta en cada cambio.

## Microservicios del backend

Cada microservicio es un módulo lógico del backend NestJS. Corresponden a los servicios del diagrama de componentes (Taller 2.2).

| # | Microservicio | Módulos y rutas | Pruebas |
|---|---|---|---|
| MS1 | **Identidad y Acceso** | `auth`, `persona`, `rol`, `usuario-rol`, `usuarios` · JWT + RBAC | ESLint · unitarias · **integración con PostgreSQL** · HTTP |
| MS2 | **Fotos georreferenciadas** | `/drones`: carga por lotes, EXIF, coordenadas manuales, mapa de calor | ESLint · unitarias · **funcionales HTTP** |
| MS3 | **Eventos tácticos** | `/eventos`, `/catalogos/tipos-actividad`: registro, fotos adjuntas, mapa de calor | ESLint · unitarias · **funcionales HTTP** |
| MS4 | Auditoría | `/logs` | funcionales HTTP |
| — | Gestor de Drones (bodega) | `/drones-fisicos` | **Bloqueado**: no se prueba en este incremento |

## Tipos de prueba

| Tipo | Archivos | Qué usa | Comando (desde `simtrg-backend/`) |
|---|---|---|---|
| Análisis estático | `eslint.config.mjs` (ESLint 9 + typescript-eslint) | — | `npm run lint` |
| Unitarias | `src/**/*.spec.ts` | Jest + mocks, sin base de datos | `npm run test:unit` |
| Cobertura | igual que las unitarias | umbral global del 80 % en sentencias y ramas | `npm run test:cov` |
| Integración (MS1) | `src/**/*.integration.spec.ts` | PostgreSQL/PostGIS de pruebas | `npm run test:integration` |
| Funcionales HTTP | `test/*.e2e-spec.ts` | App completa + Supertest + BD de pruebas | `npm run test:e2e` |
| Funcional manual | `scripts/probar-funcional.sh` | El backend en ejecución, con `curl` | ver abajo |

Matrices de casos:

- **MS1:** C01–C10 Persona, R01–R10 Rol, UR01–UR14 UsuarioRol, L01–L07 Login, G01–G05 RolesGuard y S01–S06 utilidades. Integración I01–I10. HTTP H01–H12.
- **MS2:** F01–F17 (unitarias, incluida X01–X05 de EXIF con imágenes reales) y F2-01–F2-14 (HTTP).
- **MS3:** E01–E25 (unitarias) y F3-01–F3-14 (HTTP).

Las imágenes de prueba están en `simtrg-backend/test/fixtures/`. Hay una con GPS de Quito, otra de Latacunga, una sin GPS, una con GPS sin referencia N/S-E/W y un archivo de texto.

## Preparar la base de pruebas (una sola vez)

Las pruebas de integración y las e2e **nunca** usan `simtrg_db`. Trabajan contra un contenedor aparte en el puerto 5436.

1. En `simtrg-backend/.env`, completa las variables `DB_TEST_*` (copiadas de `.env.example`) con una clave propia en `DB_TEST_PASSWORD`, y en `E2E_ADMIN_PASSWORD` la clave del Administrador que crea `AdminSeeder` (la usan las pruebas e2e para iniciar sesión).
2. Crea el contenedor.

   Linux/macOS:

   ```bash
   cd simtrg-backend
   export $(grep '^DB_TEST_PASSWORD=' .env)
   docker run --name simtrg-postgres-test -e POSTGRES_USER=simtrg_test \
     -e "POSTGRES_PASSWORD=$DB_TEST_PASSWORD" -e POSTGRES_DB=simtrg_test_db \
     -p 127.0.0.1:5436:5432 -d postgis/postgis:15-3.4-alpine
   ```

   Windows (PowerShell):

   ```powershell
   cd simtrg-backend
   $env:DB_TEST_PASSWORD = (Get-Content .env | Where-Object { $_ -like 'DB_TEST_PASSWORD=*' }) -replace '^DB_TEST_PASSWORD=', ''
   docker run --name simtrg-postgres-test -e POSTGRES_USER=simtrg_test -e "POSTGRES_PASSWORD=$env:DB_TEST_PASSWORD" -e POSTGRES_DB=simtrg_test_db -p 127.0.0.1:5436:5432 -d postgis/postgis:15-3.4-alpine
   ```

3. Crea el esquema con las mismas migraciones de producción: `npm run db:test:migrar`.

En los días siguientes basta con `docker start simtrg-postgres-test`.

## Ejecutar todo localmente

```bash
cd simtrg-backend
npm run lint
npm run test:cov          # unitarias + cobertura (falla si baja del 80 %)
npm run test:integration  # MS1 contra PostgreSQL
npm run test:e2e          # MS1–MS4 por HTTP
npm run build
```

Para la prueba funcional manual, levanta primero el backend (`npm run start:dev` o Docker) y luego ejecuta:

```bash
ADMIN_PASS='<clave del administrador>' bash scripts/probar-funcional.sh
```

El script crea cuentas `demo.*` y datos de demostración en la base a la que apunte el backend. Imprime una tabla con el código HTTP esperado y el obtenido en cada caso (FF-01–FF-16 de fotos y FE-01–FE-15 de eventos).

## Integración continua (GitHub Actions)

El workflow está en `.github/workflows/ci.yml`. Se ejecuta con cada push a `desarrollo`, `pruebas` o `main`, con cada PR hacia `pruebas` o `main`, y también a mano.

```
analisis-y-unitarias ──► integracion-ms1 ──► funcionales-ms2-ms3
 lint · unitarias        PostGIS temporal      PostGIS temporal
 cobertura · build       migraciones           migraciones
 artifact cobertura      integración MS1       e2e MS1–MS4
```

**Requisito:** crea en GitHub, en *Settings → Secrets and variables → Actions → New repository secret*, los secretos `DB_TEST_PASSWORD` (clave del PostgreSQL temporal del runner, no la de producción) y `E2E_ADMIN_PASSWORD` (clave del Administrador que crea `AdminSeeder`). Las cuentas que crean las pruebas usan claves aleatorias en cada ejecución.

Flujo de ramas: trabajo en `desarrollo` → PR a `pruebas` (el CI debe estar verde) → PR a `main`.

## Defectos encontrados por las pruebas (corregidos)

| Hallazgo | Antes | Después |
|---|---|---|
| `GET /drones/filtros` era público y exponía los ID de los operadores | 200 sin token | 401 sin token |
| Cargar fotos sin archivos | 500 | 400 |
| `DELETE /drones/no-es-uuid` | 500 (error de PostgreSQL) | 400 (`ParseUUIDPipe`) |
| Sobrescribir coordenadas EXIF | 400 | 409 |
| Evento o tipo de actividad inexistente | 400 | 404 |
| Editar o eliminar el evento de otro operador | 400 | 403 |
| Tipo de actividad repetido | 400 | 409 |
| 17 errores de ESLint (`any`, `require`, importación sin uso) | lint en rojo | lint en verde, sin desactivar reglas |
