import { Link } from 'react-router';
import { formatCents } from '@/domain/units/money';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { estimateTotal } from './EstimatesSection';
import { StatusBadge } from './labels';

/** Todos los presupuestos, del más reciente al más antiguo. */
export function EstimatesScreen() {
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const [estimates, items, projects] = await Promise.all([db.estimates.toArray(), db.estimate_items.toArray(), db.projects.toArray()]);
    return { estimates: estimates.sort((a, b) => b.number.localeCompare(a.number) || b.revision - a.revision), items, projects: new Map(projects.map((p) => [p.id, p])) };
  }, [db]);
  if (!data) return <LoadingRows />;
  return (
    <Page title="Presupuestos" subtitle="Se crean desde la ficha de cada proyecto">
      {data.estimates.length === 0 ? (
        <EmptyState title="Todavía no hay presupuestos">Abre un proyecto y pulsa «Nuevo presupuesto».</EmptyState>
      ) : (
        <Card>
          <ul className="flex flex-col gap-2" aria-label="Lista de presupuestos">
            {data.estimates.map((e) => (
              <li key={e.id}>
                <Link to={`/proyectos/${e.project_id}/presupuestos/${e.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-3 hover:border-itrec-electric">
                  <span>
                    <strong>
                      {e.number} · rev. {e.revision}
                    </strong>
                    <span className="block text-sm text-itrec-ink-soft">{data.projects.get(e.project_id)?.title ?? 'Proyecto'}</span>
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
      )}
    </Page>
  );
}
