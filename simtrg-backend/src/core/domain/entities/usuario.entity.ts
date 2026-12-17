// ============================================================
// ENTIDAD DE DOMINIO: Usuario
// Capa: Core > Domain
// NO tiene dependencias de frameworks ni librerías externas.
// Representa las reglas de negocio puras del sistema.
//
// En la base, un usuario es la unión de dos tablas: "persona"
// (datos personales) y "usuario" (cuenta), con sus roles en la
// tabla intermedia "usuario_rol". El dominio los ve como un solo
// objeto para no complicar los casos de uso.
// ============================================================

export enum RolUsuario {
  OPERADOR = 'OPERADOR',
  SUPERVISOR = 'SUPERVISOR',
  ADMINISTRADOR = 'ADMINISTRADOR',
  BODEGUERO = 'BODEGUERO',
}

// Valores de usuario.estado_cuenta (CHECK en la base).
export enum EstadoCuenta {
  PENDIENTE = 'PENDIENTE',
  CAMBIO_CLAVE = 'CAMBIO_CLAVE',
  ACTIVA = 'ACTIVA',
  BLOQUEADA = 'BLOQUEADA',
}

// Un usuario puede tener varios roles (usuario_rol). Para el JWT, las
// respuestas al frontend y las reglas "solo lo propio" se usa el rol
// de mayor jerarquía como rol principal.
const JERARQUIA_ROLES: RolUsuario[] = [
  RolUsuario.ADMINISTRADOR,
  RolUsuario.SUPERVISOR,
  RolUsuario.BODEGUERO,
  RolUsuario.OPERADOR,
];

// Devuelve null si el usuario no tiene ningún rol del sistema activo
// (p. ej. se le revocaron todos en /usuario-rol): no puede iniciar sesión.
export function rolPrincipal(roles: string[]): RolUsuario | null {
  return JERARQUIA_ROLES.find((r) => roles.includes(r)) ?? null;
}

// Formato militar estándar para mostrar personas en todo el sistema:
// "Grado Apellido Nombre" (el grado se omite si no está registrado).
// Se reutiliza en cada lugar que arma un nombre a partir de datos
// crudos de usuario (no solo aquí en el getter), para que todos
// queden consistentes.
export function formatearNombreCompleto(
  grado: string | null | undefined,
  apellido: string,
  nombre: string,
): string {
  return `${grado ? grado + ' ' : ''}${apellido} ${nombre}`;
}

export class UsuarioDomain {
  constructor(
    public readonly id: string,
    public nombre: string,
    public apellido: string,
    public username: string,
    public passwordHash: string,
    public roles: string[], // nombres de rol activos (usuario_rol)
    public estadoCuenta: EstadoCuenta,
    public readonly createdAt: Date,
    public updatedAt: Date,
    public ultimoAcceso?: Date,
    public ultimaUbicacionLat?: number,
    public ultimaUbicacionLon?: number,
    public ultimaUbicacionProvincia?: string,
    public ultimaUbicacionCanton?: string,
    public ultimaUbicacionParroquia?: string,
    public ultimaUbicacionFecha?: Date,
    public tagRfid?: string,
    public foto?: string,
    public grado?: string,
    public fechaNacimiento?: string, // 'AAAA-MM-DD'
    public cedula?: string,
    public chapa?: string,
    public correo?: string,
    public telefono?: string,
    public seccion?: string,
    public idPersona?: string,
  ) {}

  // ---- Reglas de Negocio ----

  get rol(): RolUsuario | null {
    return rolPrincipal(this.roles);
  }

  get activo(): boolean {
    return this.estadoCuenta === EstadoCuenta.ACTIVA;
  }

  get nombreCompleto(): string {
    return formatearNombreCompleto(this.grado, this.apellido, this.nombre);
  }

  tieneRol(rol: RolUsuario): boolean {
    return this.roles.includes(rol);
  }

  puedeAccederAlDashboardEstrategico(): boolean {
    return (
      this.tieneRol(RolUsuario.SUPERVISOR) ||
      this.tieneRol(RolUsuario.ADMINISTRADOR)
    );
  }

  esAdministrador(): boolean {
    return this.tieneRol(RolUsuario.ADMINISTRADOR);
  }

  esOperador(): boolean {
    return this.rol === RolUsuario.OPERADOR;
  }

  registrarAcceso(): void {
    this.ultimoAcceso = new Date();
  }

  actualizarUbicacion(
    lat: number,
    lon: number,
    provincia?: string,
    canton?: string,
    parroquia?: string,
  ): void {
    this.ultimaUbicacionLat = lat;
    this.ultimaUbicacionLon = lon;
    this.ultimaUbicacionProvincia = provincia;
    this.ultimaUbicacionCanton = canton;
    this.ultimaUbicacionParroquia = parroquia;
    this.ultimaUbicacionFecha = new Date();
  }
}
