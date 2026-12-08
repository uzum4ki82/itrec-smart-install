import { useState, type FormEvent } from 'react';
import { summarizeSnapshot } from '@/domain/versions/snapshot';
import { useData } from '@/data/DataProvider';
import { createProjectVersion } from '@/data/repositories/versions';
import { useLiveQuery } from '@/data/useLiveQuery';
import { useOnlineStatus } from '@/lib/useOnlineStatus';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import { TextField } from '@/ui/TextField';
import { formatDate } from './labels';

/** Historial de versiones inmutables del proyecto. */
export function VersionsSection({ projectId }: { readonly projectId: string }) {
  const ctx = useData();
  const online = useOnlineStatus();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const versions = useLiveQuery(async () => (await ctx.db.project_versions.where('project_id').equals(projectId).toArray()).sort((a, b) => b.version_number - a.version_number), [ctx.db, projectId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setBusy(true);
    const result = await createProjectVersion(ctx, { engine: ctx.engine, remote: ctx.remote }, projectId, reason);
    setBusy(false);
    if (result.ok) {
      setReason('');
      setMessage({ tone: 'success', text: `Versión ${result.version.version_number} guardada.` });
    } else {
      setMessage({ tone: 'error', text: result.message });
    }
  }

  return (
    <Card title="Versiones">
      <p className="text-sm text-itrec-ink-soft">
        Una versión guarda una copia fija del proyecto (datos, habitaciones y paredes). No se puede modificar después; sirve para comparar y para vincular presupuestos.
      </p>
      <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField label="Motivo de la versión" value={reason} onChange={(e) => setReason(e.target.value)} hint="Por ejemplo: Toma de datos inicial" className="flex-1" />
        <Button type="submit" loading={busy} disabled={!online}>
          Guardar versión
        </Button>
      </form>
      {!online && <p className="mt-2 text-sm text-itrec-ink-soft">Para guardar una versión necesitas conexión.</p>}
      {message && (
        <div className="mt-3">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}

      {versions && versions.length > 0 && (
        <ol className="mt-4 flex flex-col gap-2" aria-label="Historial de versiones">
          {versions.map((v) => {
            const summary = summarizeSnapshot(v.snapshot);
            return (
              <li key={v.id} className="rounded-lg border border-itrec-border px-4 py-3">
                <p className="font-semibold">
                  Versión {v.version_number} · {v.reason}
                </p>
                <p className="text-sm text-itrec-ink-soft">
                  {formatDate(v.created_at)}
                  {summary && ` · ${summary.rooms} habitaciones · ${summary.walls} paredes (${summary.measuredWalls} medidas)${summary.elements || summary.routes ? ` · ${summary.elements} elementos · ${summary.routes} recorridos` : ''}`}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
