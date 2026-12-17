import { useState } from 'react'
import API from '../services/api'
import { obtenerGeolocalizacion } from '../utils/geolocalizacion'
import { esApp, getServidor, setServidor as guardarServidor } from '../services/servidor'

export default function LoginPage({ onLogin }: { onLogin: (usuario: any) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [servidor, setServidor] = useState(getServidor())

  const handleSubmit = async (e: any) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      if (esApp) guardarServidor(servidor)
      const { latitud, longitud } = await obtenerGeolocalizacion()
      const res = await API.post('/auth/login', { username, password, latitud, longitud })
      localStorage.setItem('token', res.data.accessToken)
      localStorage.setItem('usuario', JSON.stringify(res.data.usuario))
      onLogin(res.data.usuario)
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          (esApp && !err.response ? `No se pudo conectar con el servidor ${getServidor()}` : 'Error al iniciar sesión'),
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="scanline" />

      <div className="login-container">
        <div className="login-panel">
          <div className="screw top-left" />
          <div className="screw top-right" />
          <div className="screw bottom-left" />
          <div className="screw bottom-right" />

          <div className="panel-header">
            <img src="/login/emblema.png" alt="Emblema Unidad" className="logo" />
            <h1>SIMTRG</h1>
            <p>Sistema de Monitoreo Táctico · 29 BIM - GMREE</p>
          </div>

          {error && <div className="login-error">⚠️ {error}</div>}

          <form onSubmit={handleSubmit}>
            {esApp && (
              <div className="input-group">
                <label htmlFor="servidor">Servidor</label>
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  id="servidor"
                  value={servidor}
                  onChange={(e) => setServidor(e.target.value)}
                  disabled={loading}
                  placeholder="10.40.5.7:3000"
                  required
                />
              </div>
            )}
            <div className="input-group">
              <label htmlFor="username">Usuario</label>
              <input
                type="text"
                id="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                autoFocus
                required
              />
            </div>

            <div className="input-group">
              <label htmlFor="password">Contraseña</label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>

          <div className="login-footer">
            <p>Desarrollado por: <strong>Mashi - Wilo</strong></p>
            <p>Powered by: <strong>Sanchez</strong></p>
          </div>
        </div>
      </div>
    </div>
  )
}
