import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Instalación y almacenamiento de la PWA (FASE 11).
 * - Android/Chrome y Windows/Edge lanzan `beforeinstallprompt`: se guarda para ofrecer
 *   «Instalar» dentro de la app en lugar de depender del menú del navegador.
 * - Los datos sin conexión viven en IndexedDB; se pide almacenamiento persistente para que
 *   el navegador no los borre cuando falte espacio.
 */

export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Se llama una vez al arrancar, antes de que el navegador dispare el evento. */
export function captureInstallPrompt(target: Pick<Window, 'addEventListener'> = window): void {
  target.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  target.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    notify();
  });
}

export function isStandalone(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
}

export type InstallState = 'installed' | 'available' | 'unavailable';

function snapshot(): InstallState {
  if (installed || isStandalone()) return 'installed';
  return deferred ? 'available' : 'unavailable';
}

export function useInstallState(): { state: InstallState; install: () => Promise<boolean> } {
  const state = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => 'unavailable' as const,
  );
  return {
    state,
    install: async () => {
      const event = deferred;
      if (!event) return false;
      await event.prompt();
      const { outcome } = await event.userChoice;
      deferred = null;
      notify();
      return outcome === 'accepted';
    },
  };
}

export interface StorageInfo {
  readonly persisted: boolean | null;
  readonly usageBytes: number | null;
  readonly quotaBytes: number | null;
}

export async function storageInfo(storage: StorageManager | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage): Promise<StorageInfo> {
  if (!storage) return { persisted: null, usageBytes: null, quotaBytes: null };
  const [persisted, estimate] = await Promise.all([storage.persisted?.().catch(() => null) ?? null, storage.estimate?.().catch(() => null) ?? null]);
  return { persisted, usageBytes: estimate?.usage ?? null, quotaBytes: estimate?.quota ?? null };
}

/** Pide almacenamiento persistente. Chrome lo concede sin preguntar a una app instalada o muy usada. */
export async function requestPersistentStorage(storage: StorageManager | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage): Promise<boolean> {
  if (!storage?.persist) return false;
  if (await storage.persisted?.()) return true;
  return storage.persist().catch(() => false);
}

export function useStorageInfo(refreshKey: unknown): StorageInfo | null {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  useEffect(() => {
    let active = true;
    void storageInfo().then((i) => active && setInfo(i));
    return () => {
      active = false;
    };
  }, [refreshKey]);
  return info;
}

const mb = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
export function formatBytes(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024 * 1024) return `${mb.format(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${mb.format(bytes / 1024 ** 2)} MB`;
  return `${mb.format(bytes / 1024 ** 3)} GB`;
}
