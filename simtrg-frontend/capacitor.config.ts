import type { CapacitorConfig } from '@capacitor/cli'

// App Android de SIMTRG: empaqueta el mismo frontend (carpeta dist).
// Se sirve como http://localhost para poder hablar con el backend de la
// red local por HTTP sin bloqueos de "contenido mixto".
const config: CapacitorConfig = {
  appId: 'ec.simtrg.app',
  appName: 'SIMTRG',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
}

export default config
