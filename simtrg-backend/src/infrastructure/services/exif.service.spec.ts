// ============================================================
// MS2 · Fotos georreferenciadas — ExifService
// Casos X01–X05 con imágenes reales de test/fixtures (generadas
// con sharp + exiftool). No usa base de datos.
// ============================================================

import * as path from 'path';
import { ExifService } from './exif.service';

const FIXTURES = path.join(__dirname, '..', '..', '..', 'test', 'fixtures');
const ruta = (archivo: string) => path.join(FIXTURES, archivo);

describe('MS2 · ExifService (unitarias con imágenes reales)', () => {
  const exif = new ExifService();

  it('X01: extrae latitud/longitud con signo correcto (hemisferio S y O)', async () => {
    const datos = await exif.extraer(ruta('foto_gps_quito.jpg'));

    expect(datos.latitud).toBeCloseTo(-0.2201, 4);
    expect(datos.longitud).toBeCloseTo(-78.5123, 4);
  });

  it('X02: extrae la fecha de captura (DateTimeOriginal)', async () => {
    const datos = await exif.extraer(ruta('foto_gps_quito.jpg'));

    expect(datos.fechaCaptura).toBeInstanceOf(Date);
    expect(datos.fechaCaptura?.getFullYear()).toBe(2026);
  });

  it('X03: una foto sin GPS devuelve coordenadas nulas', async () => {
    const datos = await exif.extraer(ruta('foto_sin_gps.jpg'));

    expect(datos.latitud).toBeNull();
    expect(datos.longitud).toBeNull();
  });

  it('X04: descarta un GPS sin referencia N/S-E/W (evita el hemisferio equivocado)', async () => {
    const datos = await exif.extraer(ruta('foto_gps_sin_ref.jpg'));

    expect(datos.latitud).toBeNull();
    expect(datos.longitud).toBeNull();
  });

  it('X05: un archivo que no es imagen no lanza error: devuelve todo nulo', async () => {
    const datos = await exif.extraer(ruta('archivo_texto.txt'));

    expect(datos).toEqual({ latitud: null, longitud: null, fechaCaptura: null });
  });
});
