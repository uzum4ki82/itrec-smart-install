import { describe, expect, it } from 'vitest';
import { checkPhotoFile, derivedSize } from './photoFile';

describe('checkPhotoFile', () => {
  it('acepta JPG y deduce HEIC por extensión', () => {
    expect(checkPhotoFile({ type: 'image/jpeg', size: 1000 })).toEqual({ ok: true, type: 'image/jpeg', ext: 'jpg' });
    expect(checkPhotoFile({ type: '', size: 1000, name: 'IMG_1.HEIC' })).toMatchObject({ ok: true, type: 'image/heic' });
  });
  it('rechaza otros formatos, vacíos y archivos de más de 25 MB', () => {
    expect(checkPhotoFile({ type: 'application/pdf', size: 1000 }).ok).toBe(false);
    expect(checkPhotoFile({ type: 'image/gif', size: 1000 }).ok).toBe(false);
    expect(checkPhotoFile({ type: 'image/jpeg', size: 0 }).ok).toBe(false);
    expect(checkPhotoFile({ type: 'image/jpeg', size: 26 * 1024 * 1024 }).ok).toBe(false);
  });
});

describe('derivedSize', () => {
  it('reduce sin deformar y no amplía', () => {
    expect(derivedSize(4000, 3000)).toEqual({ width: 2048, height: 1536, scale: 0.512 });
    expect(derivedSize(800, 600)).toEqual({ width: 800, height: 600, scale: 1 });
  });
});
