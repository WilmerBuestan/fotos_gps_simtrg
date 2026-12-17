import { NestFactory } from '@nestjs/core'
import { ValidationPipe } from '@nestjs/common'
import { AppModule } from './app.module'
import { join } from 'path'
import { NestExpressApplication } from '@nestjs/platform-express'

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)

  // Servir archivos estáticos
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads',
  })

  // Configuración estricta de CORS para desarrollo local y túneles
  app.enableCors({
    origin: [
      'http://localhost:5173',          // Frontend local normal
      'http://localhost',               // App Android (Capacitor, androidScheme http)
      'https://localhost',              // App Android (Capacitor, esquema https)
      /^https:\/\/.*\.devtunnels\.ms$/  // Cualquier túnel dinámico de VS Code
    ],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true, // Permitir envío de cookies/tokens de sesión
  })

  // Validación global de DTOs (class-validator):
  //  - whitelist: descarta propiedades que el DTO no declara.
  //  - transform: convierte el body/query a la clase del DTO y aplica
  //    @Type(() => Number) y valores por defecto (p. ej. page = 1).
  // Un DTO inválido responde HTTP 400 con el detalle de cada campo.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  )

  const apiPrefix = '/api/v1'
  app.setGlobalPrefix(apiPrefix)

  await app.listen(3000)
  console.log(`🚀 SIMTRG Backend corriendo en: http://localhost:3000${apiPrefix}`)
  console.log(`📚 Swagger Docs en: http://localhost:3000${apiPrefix}/docs`)
  console.log(`🔒 Entorno: ${process.env.NODE_ENV || 'development'}`)
}

bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar el backend de SIMTRG:', error)
  process.exit(1)
})
