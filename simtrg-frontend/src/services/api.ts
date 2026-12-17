import axios from 'axios'
import { getServidor } from './servidor'

// En el navegador la ruta es relativa: el proxy de Vite (ver vite.config.ts)
// reenvía /api al backend. En la app Android se antepone la dirección del
// servidor configurada (ver servidor.ts).
const API = axios.create({
  baseURL: '/api/v1',
})

API.interceptors.request.use((config) => {
  config.baseURL = `${getServidor()}/api/v1`
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

API.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('usuario')
      // Aviso reactivo (sin recargar la página, sin loop): App.tsx escucha
      // este evento y limpia la sesión para mostrar el login al instante.
      window.dispatchEvent(new Event('auth:unauthorized'))
    }
    return Promise.reject(err)
  }
)

export default API
