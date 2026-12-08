import { useState } from 'react';
import { Link } from 'react-router';
import type { ProjectStatus } from '@/data/model';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { TextField } from '@/ui/TextField';
import { labelOf, PROJECT_STATUS } from './labels';

type StatusFilter = ProjectStatus | 'all';

const NEW_PROJECT_LINK = 'inline-flex min-h-12 items-center rounded-lg bg-itrec-electric-700 px-5 font-semibold text-white hover:bg-itrec-navy-600';

export function ProjectsScreen() {
  const { db } = useData();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [showArchived, setShowArchived] = useState(false);
  const data = useLiveQuery(async () => {
    const [projects, clients] = await Promise.all([db.projects.orderBy('updated_at').reverse().toArray(), db.clients.toArray()]);
    return { projects, clientNames: new Map(clients.map((c) => [c.id, c.name])) };
  }, [db]);

  const q = query.trim().toLocaleLowerCase('es');
  const visible = (data?.projects ?? []).filter((p) => {
    if (showArchived ? !p.archived_at : p.archived_at) return false;
    if (status !== 'all' && p.status !== status) return false;
    const client = p.client_id ? data?.clientNames.get(p.client_id) : undefined;
    return !q || [p.title, p.code, p.site_address, client].some((v) => v?.toLocaleLowerCase('es').includes(q));
  });

  return (
    <Page title="Proyectos" actions={<Link to="/proyectos/nuevo" className={NEW_PROJECT_LINK}>Nuevo proyecto</Link>}>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
        <TextField label="Buscar proyecto" type="search" value={query} onChange={(e) => setQuery(e.target.value)} hint="Título, código, dirección o cliente" />
        <SelectField<StatusFilter> label="Estado" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Todos' }, ...PROJECT_STATUS]} />
        <label className="flex min-h-12 items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-5" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Ver archivados
        </label>
      </div>

      {data === undefined ? (
        <LoadingRows />
      ) : visible.length === 0 ? (
        <EmptyState
          title={q || status !== 'all' ? 'Ningún proyecto coincide con el filtro' : showArchived ? 'No hay proyectos archivados' : 'Todavía no hay proyectos'}
          action={!q && status === 'all' && !showArchived ? <Link to="/proyectos/nuevo" className={NEW_PROJECT_LINK}>Crear el primer proyecto</Link> : undefined}
        />
      ) : (
        <ProjectList projects={visible} clientNames={data.clientNames} />
      )}
    </Page>
  );
}

export function ProjectList({
  projects,
  clientNames,
}: {
  readonly projects: readonly { id: string; code: string; title: string; status: ProjectStatus; client_id: string | null; site_address: string | null }[];
  readonly clientNames: ReadonlyMap<string, string>;
}) {
  return (
    <ul className="flex flex-col gap-2" aria-label="Lista de proyectos">
      {projects.map((p) => (
        <li key={p.id}>
          <Link to={`/proyectos/${p.id}`} className="flex min-h-16 flex-col justify-center gap-0.5 rounded-lg border border-itrec-border bg-itrec-surface px-4 py-3 hover:border-itrec-electric">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-itrec-ink">
                {p.code} · {p.title}
              </span>
              <span className="rounded-full bg-itrec-muted px-2.5 py-0.5 text-xs font-semibold text-itrec-ink">{labelOf(PROJECT_STATUS, p.status)}</span>
            </span>
            <span className="text-sm text-itrec-ink-soft">{[p.client_id ? clientNames.get(p.client_id) : 'Sin cliente', p.site_address].filter(Boolean).join(' · ')}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
