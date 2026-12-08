import { describe, expect, it, vi } from 'vitest';
import { formatBytes, requestPersistentStorage, storageInfo } from './pwa';

const fakeStorage = (persisted: boolean, grant: boolean) =>
  ({ persisted: vi.fn(async () => persisted), persist: vi.fn(async () => grant), estimate: vi.fn(async () => ({ usage: 5 * 1024 * 1024, quota: 2 * 1024 ** 3 })) }) as unknown as StorageManager;

describe('almacenamiento de la PWA', () => {
  it('informa de uso, cuota y persistencia', async () => {
    expect(await storageInfo(fakeStorage(true, true))).toEqual({ persisted: true, usageBytes: 5 * 1024 * 1024, quotaBytes: 2 * 1024 ** 3 });
    expect(await storageInfo(undefined)).toEqual({ persisted: null, usageBytes: null, quotaBytes: null });
  });
  it('solo pide persistencia si aún no la tiene', async () => {
    const already = fakeStorage(true, false);
    expect(await requestPersistentStorage(already)).toBe(true);
    expect(already.persist).not.toHaveBeenCalled();
    expect(await requestPersistentStorage(fakeStorage(false, false))).toBe(false);
    expect(await requestPersistentStorage(undefined)).toBe(false);
  });
  it('formatea tamaños', () => {
    expect(formatBytes(512 * 1024)).toBe('512 KB');
    expect(formatBytes(5.25 * 1024 * 1024)).toBe('5,3 MB');
    expect(formatBytes(null)).toBe('—');
  });
});
