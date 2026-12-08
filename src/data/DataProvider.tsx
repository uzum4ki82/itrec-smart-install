import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { LocalDb } from './local/db';
import type { RepoContext } from './repositories/common';
import { getSupabase } from './supabase/client';
import { createSupabaseGateway } from './supabase/gateway';
import { SyncEngine, type SyncState } from './sync/engine';
import type { RemoteGateway } from './sync/gateway';
import { createSupabaseAiGateway, type AiGateway } from './ai/aiGateway';

interface DataContextValue extends RepoContext {
  readonly engine: SyncEngine;
  readonly remote: RemoteGateway;
  readonly ai: AiGateway;
  /** Pide una sincronización (se agrupa con las que ya estén en curso). */
  requestSync(): void;
}

const DataContext = createContext<DataContextValue | null>(null);

const AUTO_SYNC_MS = 60_000;
const DEBOUNCE_MS = 800;

/** Base local y sincronización del usuario con sesión iniciada. */
export function DataProvider({ children }: { readonly children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const value = useMemo<DataContextValue | null>(() => {
    if (!userId) return null;
    const db = new LocalDb(userId);
    const supabase = getSupabase();
    const remote = createSupabaseGateway(supabase);
    const ai = createSupabaseAiGateway(supabase, import.meta.env.VITE_SUPABASE_URL ?? '', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '');
    const engine = new SyncEngine(db, remote);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const requestSync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void engine.sync(), DEBOUNCE_MS);
    };
    return { db, userId, remote, ai, engine, requestSync };
  }, [userId]);

  useEffect(() => {
    if (!value) return;
    const { db, engine, requestSync } = value;
    void engine.sync();
    // Cada cambio local programa un envío; también al recuperar la red y periódicamente.
    const onCreate = () => requestSync();
    // Solo cuentan los cambios del usuario (campo data), no los estados que escribe la propia sincronización.
    const onUpdate = (mods: object) => {
      if ('data' in mods) requestSync();
    };
    db.outbox.hook('creating', onCreate);
    db.outbox.hook('updating', onUpdate);
    const onOnline = () => void engine.sync();
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => void engine.sync(), AUTO_SYNC_MS);
    return () => {
      db.outbox.hook('creating').unsubscribe(onCreate);
      db.outbox.hook('updating').unsubscribe(onUpdate);
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
      db.close();
    };
  }, [value]);

  if (!value) return null;
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData debe usarse dentro de DataProvider');
  return ctx;
}

export function useSyncState(): SyncState {
  const { engine } = useData();
  return useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
}
