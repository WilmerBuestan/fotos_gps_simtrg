#!/usr/bin/env bash
# =====================================================================
# Exporta el esquema REAL de la base del SIMTRG a database/01_schema.sql
# (solo estructura: sin datos, sin dueños ni permisos), igual que la
# guía de laboratorio:
#   pg_dump --schema-only --no-owner --no-privileges
#
# Uso (desde la raíz del repositorio, con el contenedor levantado):
#   ./database/exportar_schema.sh
#   CONTENEDOR=simtrg_postgres DB_USER=simtrg_user DB_NAME=simtrg_db ./database/exportar_schema.sh
#
# Ejecutarlo después de aplicar una migración y versionar el resultado:
#   git add database/01_schema.sql && git commit -m "db: actualizar esquema"
# =====================================================================
set -euo pipefail

CONTENEDOR="${CONTENEDOR:-simtrg_postgres}"
DB_USER="${DB_USER:-simtrg_user}"
DB_NAME="${DB_NAME:-simtrg_db}"
DESTINO="$(cd "$(dirname "$0")" && pwd)/01_schema.sql"

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTENEDOR"; then
  echo "El contenedor '$CONTENEDOR' no está corriendo. Levántelo con:" >&2
  echo "  cd simtrg-backend && docker compose up -d postgres" >&2
  exit 1
fi

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

docker exec "$CONTENEDOR" pg_dump -U "$DB_USER" -d "$DB_NAME" \
  --schema-only --no-owner --no-privileges > "$TMP"

{
  echo "-- ====================================================================="
  echo "-- SIMTRG - Esquema REAL de la base de datos (generado, NO editar a mano)"
  echo "-- Generado : $(date '+%Y-%m-%d %H:%M') con database/exportar_schema.sh"
  echo "-- Origen   : contenedor $CONTENEDOR, base $DB_NAME"
  echo "-- Comando  : pg_dump --schema-only --no-owner --no-privileges"
  echo "--"
  echo "-- La base la crean las migraciones de TypeORM del backend"
  echo "-- (simtrg-backend/src/infrastructure/database/migrations)."
  echo "-- El diseño completo y comentado está en database/00_diseno_objetivo.sql."
  echo "-- ====================================================================="
  echo
  cat "$TMP"
} > "$DESTINO"

echo "Esquema exportado en $DESTINO ($(grep -c '^CREATE TABLE' "$DESTINO") tablas)."
