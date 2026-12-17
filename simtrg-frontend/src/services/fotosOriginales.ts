import { Capacitor, registerPlugin } from '@capacitor/core'

// Plugin nativo de la app Android (FotosOriginalesPlugin.java).
// Android borra el GPS de las fotos que entrega a una app sin el permiso
// ACCESS_MEDIA_LOCATION (por ejemplo, al navegador). El plugin pide ese
// permiso y copia cada foto ORIGINAL, con su GPS, a la caché de la app.
interface FotoCopiada {
  ruta: string
  nombre: string
  tipo: string
  tamano: number
  original: boolean // false si Android no entregó la original (sin permiso)
}

interface FotosOriginalesPlugin {
  seleccionar(): Promise<{ fotos: FotoCopiada[]; permisoUbicacion: boolean }>
}

const FotosOriginales = registerPlugin<FotosOriginalesPlugin>('FotosOriginales')

export interface SeleccionNativa {
  archivos: File[]
  sinOriginal: number
  permisoUbicacion: boolean
}

export async function seleccionarFotosOriginales(): Promise<SeleccionNativa> {
  const { fotos, permisoUbicacion } = await FotosOriginales.seleccionar()
  const archivos = await Promise.all(
    fotos.map(async (f) => {
      const blob = await (await fetch(Capacitor.convertFileSrc(f.ruta))).blob()
      return new File([blob], f.nombre, { type: f.tipo || 'image/jpeg' })
    }),
  )
  return { archivos, sinOriginal: fotos.filter((f) => !f.original).length, permisoUbicacion }
}
