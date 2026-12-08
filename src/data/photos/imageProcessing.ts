import { derivedSize } from '@/domain/measurements/photoFile';

export interface ProcessedImage {
  /** Dimensiones del original ya orientado según EXIF. */
  readonly width: number;
  readonly height: number;
  /** Copia de trabajo JPEG (lado mayor ≤ 2048 px) para ver y calibrar. */
  readonly derived: Blob;
  /** Factor derivada → original. */
  readonly scaleToOriginal: number;
}

/**
 * Lee la foto (aplicando la orientación EXIF) y genera la copia de trabajo.
 * El original no se modifica: se guarda tal cual.
 */
export async function processImage(file: Blob): Promise<ProcessedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Este dispositivo no puede abrir la foto (habitual con HEIC en navegadores). Configura la cámara para guardar en JPG.');
  }
  try {
    const size = derivedSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la foto.');
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const derived = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la foto.'))), 'image/jpeg', 0.88),
    );
    return { width: bitmap.width, height: bitmap.height, derived, scaleToOriginal: 1 / size.scale };
  } finally {
    bitmap.close();
  }
}
