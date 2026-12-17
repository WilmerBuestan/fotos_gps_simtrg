# database/

| Archivo | Qué es | ¿Se edita a mano? |
|---|---|---|
| `00_diseno_objetivo.sql` | Diseño completo y comentado de la base (DER, diccionario de datos y gestor de drones), con el estado de implementación de cada módulo. | Sí, cuando cambia el diseño. |
| `01_schema.sql` | Esquema **real** de la base, exportado con `pg_dump --schema-only --no-owner --no-privileges`. | No: se regenera con el script. |
| `exportar_schema.sh` | Regenera `01_schema.sql` desde el contenedor de PostgreSQL. | — |

## Flujo al cambiar la base

1. Crear la migración de TypeORM en `simtrg-backend/src/infrastructure/database/migrations/`.
2. Levantar la base y el backend (las migraciones se aplican solas al arrancar):
   ```bash
   cd simtrg-backend && docker compose up -d
   ```
3. Exportar el esquema desde la raíz del repositorio:
   ```bash
   ./database/exportar_schema.sh
   ```
4. Si cambió el diseño, actualizar también `00_diseno_objetivo.sql`.
5. Versionar en la rama `desarrollo`:
   ```bash
   git add database/ simtrg-backend/src/infrastructure/database/migrations/
   git commit -m "db: <descripción del cambio>"
   ```

## Convenciones

- Claves primarias UUID v7 (sin autoincrementales).
- Relaciones muchos a muchos con tabla intermedia (`usuario_rol`, `rol_permiso`, `evento_foto`).
- Eliminación lógica con campos de control (`fecha_eliminacion`, etc.).
- Nombres en español y `snake_case`.
