#!/usr/bin/env bash
# ============================================================
# Prueba funcional de MS2 (Fotos georreferenciadas) y MS3 (Eventos
# tácticos) contra el backend EN EJECUCIÓN, como lo usaría el frontend.
# Requiere: curl y node. Crea cuentas y datos de demostración
# (prefijo "demo.") con el CRUD del MS1.
#
# Uso:
#   BASE=http://localhost:3000/api/v1 ADMIN_USER=admin.simtrg \
#   ADMIN_PASS='...' bash scripts/probar-funcional.sh
# ============================================================
set -u
export LC_ALL=C.UTF-8
# Relleno por caracteres (printf cuenta bytes y desalinea las tildes).
pad() {
  local texto="$1" ancho="$2"
  printf '%s%*s' "$texto" $(( ancho - ${#texto} > 0 ? ancho - ${#texto} : 0 )) ''
  return 0
}
BASE="${BASE:-http://localhost:3000/api/v1}"
ADMIN_USER="${ADMIN_USER:-admin.simtrg}"
ADMIN_PASS="${ADMIN_PASS:?Defina ADMIN_PASS (contraseña del Administrador)}"
FIX="$(cd "$(dirname "$0")/../test/fixtures" && pwd)"
MARCA="$(date +%H%M%S)"
CLAVE="Demo#$(od -An -N9 -tx1 /dev/urandom | tr -d ' \n')9a" # clave distinta en cada ejecución
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
OK=0; FALLOS=0

json() {
  local expresion="$1"
  node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const o=JSON.parse(d);const v=($expresion);console.log(typeof v==='object'?JSON.stringify(v):v)})"
  return 0
}

# llamar METODO RUTA TOKEN [args extra de curl...] → deja el cuerpo en $TMP/r y devuelve el estado
llamar() {
  local m="$1" r="$2" t="$3"; shift 3
  local h=()
  if [[ -n "$t" ]]; then h=(-H "Authorization: Bearer $t"); fi
  curl -s -o "$TMP/r" -w '%{http_code}' -X "$m" "${h[@]}" "$@" "$BASE$r"
  return 0
}
caso() { # caso ID DESCRIPCION ESPERADO OBTENIDO [DETALLE]
  local id="$1" descripcion="$2" esperado="$3" obtenido="$4" detalle="${5:-}" marca="OK"
  if [[ "$esperado" == "$obtenido" ]]; then OK=$((OK+1)); else marca="FALLA"; FALLOS=$((FALLOS+1)); fi
  echo "$(pad "$id" 7)$(pad "$descripcion" 63)$(pad "$esperado" 9)$(pad "$obtenido" 9)$(pad "$marca" 6)$detalle"
  return 0
}
login() {
  local usuario="$1" clave="$2"
  llamar POST /auth/login "" -H 'Content-Type: application/json' -d "{\"username\":\"$usuario\",\"password\":\"$clave\"}" >/dev/null
  json 'o.accessToken' < "$TMP/r"
  return 0
}
crear_cuenta() { # ROL NUMERO → imprime "id token"
  local rol="$1" numero="$2" u
  u="demo.$(echo "$rol" | tr '[:upper:]' '[:lower:]').$MARCA$numero"
  llamar POST /usuarios "$ADMIN" -H 'Content-Type: application/json' \
    -d "{\"nombre\":\"Demo\",\"apellido\":\"$rol $numero\",\"username\":\"$u\",\"password\":\"$CLAVE\",\"rol\":\"$rol\"}" >/dev/null
  echo "$(json 'o.id' < "$TMP/r") $(login "$u" "$CLAVE")"
  return 0
}

echo "SIMTRG · Prueba funcional MS2 y MS3 · $(date '+%Y-%m-%d %H:%M') · $BASE"
ADMIN="$(login "$ADMIN_USER" "$ADMIN_PASS")"
if [[ -z "$ADMIN" || "$ADMIN" == "undefined" ]]; then echo "No se pudo iniciar sesión como $ADMIN_USER" >&2; exit 1; fi
read -r OP1_ID OP1 <<< "$(crear_cuenta OPERADOR 1)"
read -r OP2_ID OP2 <<< "$(crear_cuenta OPERADOR 2)"
read -r SUP_ID SUP <<< "$(crear_cuenta SUPERVISOR 1)"
echo "Cuentas de demostración (MS1): operador1=$OP1_ID operador2=$OP2_ID supervisor=$SUP_ID"
echo
echo "$(pad CASO 7)$(pad DESCRIPCIÓN 63)$(pad ESPERADO 9)$(pad OBTENIDO 9)$(pad RES 6)DETALLE"
echo "---------------------------------------------------------------------------------------------------------------"
echo "MS2 · Fotos georreferenciadas"
s=$(llamar POST /drones/upload "" -F "fotos=@$FIX/foto_gps_quito.jpg"); caso FF-01 "Cargar fotos sin token" 401 "$s"
s=$(llamar POST /drones/upload "$SUP" -F "fotos=@$FIX/foto_gps_quito.jpg"); caso FF-02 "Supervisor intenta cargar fotos" 403 "$s"
s=$(llamar POST /drones/upload "$OP1" -F "fotos=@$FIX/foto_gps_quito.jpg" -F "fotos=@$FIX/foto_gps_latacunga.jpg" -F "fotos=@$FIX/foto_sin_gps.jpg")
caso FF-03 "Operador carga lote de 3 fotos (EXIF)" 200 "$s" "$(json '`total=${o.total} conGPS=${o.exitosos} sinGPS=${o.sinGps} errores=${o.errores}`' < "$TMP/r")"
s=$(llamar POST /drones/upload "$OP1" -F "fotos=@$FIX/archivo_texto.txt;type=text/plain"); caso FF-04 "Cargar archivo que no es imagen" 400 "$s"
s=$(llamar POST /drones/upload "$OP1"); caso FF-05 "Cargar sin archivos" 400 "$s"
s=$(llamar GET /drones "$OP1"); cp "$TMP/r" "$TMP/fotos"
caso FF-06 "Operador lista sus fotos (provincia por PostGIS)" 200 "$s" "$(json 'o.map(f=>`${f.nombreArchivo}:${f.provincia??"sin GPS"}`).join(", ")' < "$TMP/fotos")"
QUITO=$(json 'o.find(f=>f.nombreArchivo==="foto_gps_quito.jpg").id' < "$TMP/fotos")
SINGPS=$(json 'o.find(f=>f.nombreArchivo==="foto_sin_gps.jpg").id' < "$TMP/fotos")
LATA=$(json 'o.find(f=>f.nombreArchivo==="foto_gps_latacunga.jpg").id' < "$TMP/fotos")
s=$(llamar GET /drones "$OP2"); caso FF-07 "Otro operador no ve fotos ajenas" 200 "$s" "fotos visibles=$(json 'o.length' < "$TMP/r")"
s=$(llamar PATCH "/drones/$SINGPS/coordenadas" "$OP2" -H 'Content-Type: application/json' -d '{"latitud":-0.9352,"longitud":-78.6155}'); caso FF-08 "Otro operador asigna coordenadas a foto ajena" 403 "$s"
s=$(llamar PATCH "/drones/$SINGPS/coordenadas" "$OP1" -H 'Content-Type: application/json' -d '{"latitud":200,"longitud":-78.6}'); caso FF-09 "Coordenadas fuera de rango" 400 "$s"
s=$(llamar PATCH "/drones/$SINGPS/coordenadas" "$OP1" -H 'Content-Type: application/json' -d '{"latitud":-0.9352,"longitud":-78.6155}')
caso FF-10 "Dueño asigna coordenadas manuales a foto sin GPS" 200 "$s" "$(json '`${o.origenCoordenada} ${o.provincia}/${o.canton}`' < "$TMP/r")"
s=$(llamar PATCH "/drones/$QUITO/coordenadas" "$OP1" -H 'Content-Type: application/json' -d '{"latitud":-1,"longitud":-79}'); caso FF-11 "Sobrescribir coordenadas EXIF" 409 "$s"
s=$(llamar GET /drones/heatmap "$SUP"); caso FF-12 "Supervisor consulta mapa de calor de fotos" 200 "$s" "puntos=$(json 'o.length' < "$TMP/r")"
s=$(llamar GET /drones/heatmap "$OP1"); caso FF-13 "Operador consulta mapa de calor" 403 "$s"
s=$(llamar GET /drones/filtros ""); caso FF-14 "Filtros de fotos sin token" 401 "$s"
s=$(llamar DELETE "/drones/$LATA" "$OP2"); caso FF-15 "Otro operador elimina foto ajena" 403 "$s"
s=$(llamar DELETE "/drones/$LATA" "$OP1"); caso FF-16 "Dueño elimina su foto" 200 "$s"

echo "MS3 · Eventos tácticos"
s=$(llamar POST /catalogos/tipos-actividad "$OP1" -H 'Content-Type: application/json' -d "{\"nombre\":\"DEMO $MARCA\"}"); caso FE-01 "Operador crea tipo de actividad" 403 "$s"
s=$(llamar POST /catalogos/tipos-actividad "$ADMIN" -H 'Content-Type: application/json' -d "{\"nombre\":\"RECONOCIMIENTO DEMO $MARCA\"}")
TIPO=$(json 'o.id' < "$TMP/r"); caso FE-02 "Administrador crea tipo de actividad" 201 "$s"
s=$(llamar POST /catalogos/tipos-actividad "$ADMIN" -H 'Content-Type: application/json' -d "{\"nombre\":\"RECONOCIMIENTO DEMO $MARCA\"}"); caso FE-03 "Tipo de actividad repetido" 409 "$s"
EV="{\"fechaHora\":\"2026-12-16T09:30:00.000Z\",\"latitud\":-0.2201,\"longitud\":-78.5123,\"tipoActividadId\":\"$TIPO\",\"descripcionDetallada\":\"Patrulla de reconocimiento sector norte\"}"
s=$(llamar POST /eventos "$OP1" -H 'Content-Type: application/json' -d "$EV"); EVENTO=$(json 'o.id' < "$TMP/r")
caso FE-04 "Operador registra evento georreferenciado" 201 "$s" "$(json '`${o.provincia}/${o.canton}`' < "$TMP/r")"
s=$(llamar POST /eventos "$SUP" -H 'Content-Type: application/json' -d "$EV"); caso FE-05 "Supervisor intenta registrar evento" 403 "$s"
s=$(llamar POST /eventos "$OP1" -H 'Content-Type: application/json' -d "${EV/-0.2201/95}"); caso FE-06 "Evento con latitud inválida" 400 "$s"
s=$(llamar GET /eventos "$OP2"); caso FE-07 "Otro operador no ve el evento ajeno" 200 "$s" "visibles=$(json "o.filter(e=>e.id==='$EVENTO').length" < "$TMP/r")"
s=$(llamar GET "/eventos/$EVENTO" "$SUP"); caso FE-08 "Supervisor consulta el evento" 200 "$s" "$(json 'o.tipoActividad.nombre' < "$TMP/r")"
s=$(llamar GET /eventos/01938a6e-9999-7000-8000-000000000999 "$SUP"); caso FE-09 "Consultar evento inexistente" 404 "$s"
s=$(llamar PATCH "/eventos/$EVENTO" "$OP2" -H 'Content-Type: application/json' -d '{"descripcionDetallada":"x"}'); caso FE-10 "Otro operador edita evento ajeno" 403 "$s"
s=$(llamar PATCH "/eventos/$EVENTO" "$OP1" -H 'Content-Type: application/json' -d '{"latitud":-0.9352,"longitud":-78.6155}')
caso FE-11 "Dueño reubica el evento" 200 "$s" "$(json '`${o.provincia}/${o.canton}`' < "$TMP/r")"
s=$(llamar POST "/eventos/$EVENTO/fotos" "$OP1" -F "fotos=@$FIX/foto_gps_quito.jpg"); caso FE-12 "Dueño adjunta foto al evento" 201 "$s" "fotos=$(json 'o.length' < "$TMP/r")"
s=$(llamar GET /eventos/heatmap "$SUP"); caso FE-13 "Supervisor consulta mapa de calor de eventos" 200 "$s" "puntos=$(json 'o.length' < "$TMP/r")"
s=$(llamar GET /eventos/heatmap "$OP1"); caso FE-14 "Operador consulta mapa de calor de eventos" 403 "$s"
s=$(llamar DELETE "/eventos/$EVENTO" "$OP2"); caso FE-15 "Otro operador elimina evento ajeno" 403 "$s"

echo "---------------------------------------------------------------------------------------------------------------"
echo "Resultado: $OK correctos, $FALLOS con diferencias."
[[ "$FALLOS" -eq 0 ]]
