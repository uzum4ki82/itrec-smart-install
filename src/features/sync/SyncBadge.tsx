import { useData, useSyncState } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { useOnlineStatus } from '@/lib/useOnlineStatus';

/** Estado de conexión y cambios pendientes, siempre visible en la cabecera. */
export function SyncBadge() {
  const online = useOnlineStatus();
  const { db } = useData();
  const sync = useSyncState();
  const pending = useLiveQuery(() => db.outbox.count(), [db]) ?? 0;

  let text = online ? 'Con conexión' : 'Sin conexión';
  if (pending > 0) text += ` · ${pending} ${pending === 1 ? 'cambio pendiente' : 'cambios pendientes'}`;
  else if (online && sync.phase === 'syncing') text = 'Sincronizando…';
  else if (online && sync.phase === 'idle' && sync.lastSyncAt) text = 'Todo sincronizado';

  const warn = !online || sync.phase === 'offline' || sync.phase === 'error';
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
        warn ? 'bg-state-warn text-white' : 'bg-white/10 text-white lg:bg-state-ok/15 lg:text-state-ok'
      }`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${warn ? 'bg-white' : 'bg-state-ok'}`} />
      {text}
    </span>
  );
}
