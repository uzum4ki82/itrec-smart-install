import { BRAND } from './layout';

/**
 * Ayudas de navegador para los documentos: el logotipo en JPEG (el escritor PDF solo
 * incrusta JPEG) y la descarga del archivo. Lo demás de src/documents no toca el DOM.
 */

export interface LogoJpeg {
  readonly jpeg: Uint8Array;
  readonly aspect: number;
}

let cachedLogo: Promise<LogoJpeg | null> | null = null;

/** Logotipo blanco sobre el azul corporativo de la cabecera. Null si no se puede cargar. */
export function loadLogoJpeg(src = '/brand/logo-itrec-white.png'): Promise<LogoJpeg | null> {
  cachedLogo ??= (async () => {
    try {
      const blob = await (await fetch(src)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = BRAND.navy;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0);
      const aspect = bitmap.width / bitmap.height;
      bitmap.close();
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      return jpeg ? { jpeg: new Uint8Array(await jpeg.arrayBuffer()), aspect } : null;
    } catch {
      return null;
    }
  })();
  return cachedLogo;
}

/** Bytes de una imagen como JPEG: si ya lo es se usan tal cual; si no, se recodifica. */
export async function toJpegBytes(blob: Blob): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return bytes;
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close();
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    return jpeg ? new Uint8Array(await jpeg.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** Descarga los bytes como archivo PDF. */
export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Nombre de archivo seguro: «Presupuesto P2026-001 - Reforma piso.pdf». Sin tildes ni «ñ»:
 * algunos navegadores Chromium descartan el nombre de una descarga si no es ASCII.
 */
export function pdfFileName(...parts: (string | null | undefined)[]): string {
  const name = parts
    .filter(Boolean)
    .join(' - ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
  return `${name || 'documento'}.pdf`;
}
