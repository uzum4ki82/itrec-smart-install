import { useData, useSyncState } from '@/data/DataProvider';
import type { ConflictRecord } from '@/data/local/db';
import { updateLocal } from '@/data/sync/mutations';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import { formatDate } from '@/features/projects/labels';

const TABLE_NAMES: Record<string, string> = {
  profiles: 'datos de empresa',
  clients: 'cliente',
  projects: 'proyecto',
  rooms: 'habitación',
  walls: 'pared',
  project_versions: 'versión',
};

function describe(table: string, row: Record<string, unknown> | null | undefined): string {
  const name = row?.['title'] ?? row?.['name'] ?? row?.['label'] ?? row?.['company_name'];
  return `${TABLE_NAMES[table] ?? table}${typeof name === 'string' ? ` «${name}»` : ''}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Sincronización: pendientes, rechazos y conflictos, con acciones claras. */
export function SyncPanel() {
  const { db, engine } = useData();
  const sync = useSyncState();
  const outbox = useLiveQuery(() => db.outbox.toArray(), [db]) ?? [];
  const conflicts = useLiveQuery(() => db.conflicts.toArray(), [db]) ?? [];
  const failed = outbox.filter((e) => e.state === 'failed');
  const pending = outbox.length - failed.length;

  async function discardFailed(seq: number) {
    await db.outbox.delete(seq);
    void engine.sync(); // recupera del servidor el estado real
  }

  async function reapply(conflict: ConflictRecord) {
    if (conflict.kind === 'changed' && conflict.op === 'update' && Object.keys(conflict.localChanges).length > 0) {
      await updateLocal(db, conflict.table, conflict.rowId, conflict.localChanges as never);
    }
    await db.conflicts.delete(conflict.id as number);
  }

  return (
    <Card
      title="Sincronización"
      actions={
        <Button variant="secondary" loading={sync.phase === 'syncing'} onClick={() => void engine.sync()}>
          Sincronizar ahora
        </Button>
      }
    >
      <p className="text-sm text-itrec-ink-soft">
        {pending === 0 ? 'No hay cambios pendientes de enviar.' : `${pending} ${pending === 1 ? 'cambio guardado' : 'cambios guardados'} en este dispositivo, pendientes de enviar.`}
        {sync.lastSyncAt && ` Última sincronización: ${formatDate(sync.lastSyncAt)}.`}
      </p>
      {sync.message && sync.phase !== 'idle' && (
        <div className="mt-3">
          <Alert tone={sync.phase === 'error' ? 'error' : 'info'}>{sync.message}</Alert>
        </div>
      )}

      {failed.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          <h3 className="font-semibold text-state-error">Cambios rechazados por el servidor</h3>
          {failed.map((e) => (
            <div key={e.seq} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-state-error/40 p-3">
              <p className="text-sm">
                <span className="font-semibold">{capitalize(describe(e.table, e.data))}</span> ({e.op === 'insert' ? 'alta' : e.op === 'update' ? 'cambio' : 'borrado'}): {e.error}
              </p>
              <Button variant="secondary" onClick={() => void discardFailed(e.seq as number)}>
                Descartar cambio
              </Button>
            </div>
          ))}
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          <h3 className="font-semibold text-state-warn">Cambios hechos también en otro dispositivo</h3>
          {conflicts.map((c) => (
            <div key={c.id} className="flex flex-col gap-2 rounded-lg border border-state-warn/40 p-3">
              <p className="text-sm">
                <span className="font-semibold">{capitalize(describe(c.table, c.serverRow ?? c.localChanges))}: </span>
                {c.kind === 'deleted'
                  ? 'se eliminó en otro dispositivo, así que tus cambios no se aplicaron.'
                  : c.op === 'delete'
                    ? 'cambió en otro dispositivo, así que no se ha borrado. Revísalo y bórralo de nuevo si procede.'
                    : 'cambió en otro dispositivo. Se muestra la versión del servidor y tus cambios no se aplicaron.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {c.kind === 'changed' && c.op === 'update' && (
                  <Button variant="secondary" onClick={() => void reapply(c)}>
                    Aplicar mis cambios
                  </Button>
                )}
                <Button variant="ghost" onClick={() => void db.conflicts.delete(c.id as number)}>
                  Mantener la del servidor
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
