import { Capacitor } from '@capacitor/core'

// En el navegador las rutas son relativas: el proxy de Vite (o nginx)
// reenvía /api y /uploads al backend. En la app Android no hay proxy,
// así que se usa la dirección del servidor que el usuario configura en
// la pantalla de inicio de sesión (se guarda en el teléfono).
export const esApp = Capacitor.isNativePlatform()

const CLAVE = 'simtrg.servidor'
// Sin esquema: normalizar() le pone http:// (el backend de la red local no tiene TLS).
const POR_DEFECTO = import.meta.env.VITE_SERVIDOR || '10.40.5.7:3000'

export function getServidor(): string {
  if (!esApp) return ''
  return localStorage.getItem(CLAVE) || normalizar(POR_DEFECTO)
}

/** Quita espacios y barras finales; agrega http:// si no trae esquema. */
function normalizar(url: string): string {
  let limpio = url.trim()
  while (limpio.endsWith('/')) limpio = limpio.slice(0, -1)
  if (limpio && !/^https?:\/\//i.test(limpio)) limpio = `http://${limpio}`
  return limpio
}

export function setServidor(url: string): void {
  localStorage.setItem(CLAVE, normalizar(url))
}
