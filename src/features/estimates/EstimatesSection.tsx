import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { computeTakeoff } from '@/domain/quantities/takeoff';
import { formatCents } from '@/domain/units/money';
import { useData } from '@/data/DataProvider';
import type { EstimateItemRow, EstimateRow } from '@/data/model';
import { createEstimateFromTakeoff, estimateTotals } from '@/data/repositories/estimates';
import { loadTakeoffData } from '@/data/repositories/quantities';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';
import { StatusBadge } from './labels';

export function estimateTotal(e: EstimateRow, items: readonly EstimateItemRow[]): number {
  return e.total_cents ?? estimateTotals(e, items.filter((i) => i.estimate_id === e.id)).totalCents;
}

/** Presupuestos del proyecto y creación de uno nuevo a partir de las mediciones. */
export function EstimatesSection({ projectId }: { readonly projectId: string }) {
  const ctx = useData();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const estimates = await ctx.db.estimates.where('project_id').equals(projectId).toArray();
    const items = await ctx.db.estimate_items.where('estimate_id').anyOf(estimates.map((e) => e.id)).toArray();
    return { estimates: estimates.sort((a, b) => b.number.localeCompare(a.number) || b.revision - a.revision), items };
  }, [ctx.db, projectId]);

  async function create() {
    setError(null);
    try {
      const takeoff = computeTakeoff(await loadTakeoffData(ctx.db, projectId));
      const profile = await ctx.db.profiles.get(ctx.userId);
      const e = await createEstimateFromTakeoff(ctx, { projectId, takeoff, vatRate: profile?.default_vat_rate ?? 21, terms: profile?.default_terms ?? null });
      await navigate(`/proyectos/${projectId}/presupuestos/${e.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear el presupuesto.');
    }
  }

  return (
    <Card
      title="Presupuestos"
      actions={
        <Button variant="secondary" onClick={() => void create()}>
          Nuevo presupuesto
        </Button>
      }
    >
      <p className="mb-3 text-sm text-itrec-ink-soft">Se crea con las mediciones actuales. Elige los materiales del catálogo y sus precios; nada se pone por defecto.</p>
      {error && <Alert tone="error">{error}</Alert>}
      {data && data.estimates.length === 0 && <p className="text-sm text-itrec-ink-soft">Este proyecto no tiene presupuestos.</p>}
      <ul className="flex flex-col gap-2" aria-label="Presupuestos del proyecto">
        {data?.estimates.map((e) => (
          <li key={e.id}>
            <Link to={`/proyectos/${projectId}/presupuestos/${e.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-3 hover:border-itrec-electric">
              <span className="font-semibold">
                {e.number} · rev. {e.revision}
              </span>
              <span className="flex items-center gap-3">
                <StatusBadge status={e.status} />
                <span className="font-semibold">{formatCents(estimateTotal(e, data.items))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
