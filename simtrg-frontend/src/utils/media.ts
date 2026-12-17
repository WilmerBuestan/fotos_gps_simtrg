import { getServidor } from '../services/servidor'

// En el navegador la ruta es relativa: el proxy de Vite (ver vite.config.ts)
// reenvía /uploads al backend. En la app Android se antepone la dirección
// del servidor configurada (ver services/servidor.ts).
export function getImageUrl(ruta?: string | null): string | null {
  if (!ruta) return null
  return `${getServidor()}${ruta.replace('/app/uploads', '/uploads')}`
}
