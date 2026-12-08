/** Reglas de archivo para fotografías de pared (coinciden con el bucket photos-original). */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

const EXT: Record<PhotoType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };

export type FileCheck = { readonly ok: true; readonly type: PhotoType; readonly ext: string } | { readonly ok: false; readonly message: string };

export function checkPhotoFile(file: { readonly type: string; readonly size: number; readonly name?: string }): FileCheck {
  let type = file.type.toLowerCase();
  // Algunos Android no informan el tipo de HEIC: se deduce de la extensión.
  if (!type && file.name) {
    const ext = file.name.split('.').pop()?.toLowerCase();
    type = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext ? `image/${ext}` : '';
  }
  if (!(PHOTO_TYPES as readonly string[]).includes(type)) {
    return { ok: false, message: 'Formato no admitido. Usa una foto JPG, PNG, WEBP o HEIC.' };
  }
  if (file.size <= 0) return { ok: false, message: 'El archivo está vacío.' };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, message: 'La foto supera 25 MB. Reduce la resolución de la cámara o recórtala.' };
  return { ok: true, type: type as PhotoType, ext: EXT[type as PhotoType] };
}

/** Tamaño de la copia de trabajo: lado mayor como máximo `max` px, sin ampliar. */
export function derivedSize(width: number, height: number, max = 2048): { width: number; height: number; scale: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale), scale };
}
