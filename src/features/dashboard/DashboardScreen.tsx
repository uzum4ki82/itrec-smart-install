import { Link } from 'react-router';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { ProjectList } from '@/features/projects/ProjectsScreen';
import { SyncPanel } from '@/features/sync/SyncPanel';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SCREENS, isScreenAvailable } from '@/app/screens';

const RECENT = 5;

export function DashboardScreen() {
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const projects = await db.projects.orderBy('updated_at').reverse().filter((p) => !p.archived_at).limit(RECENT).toArray();
    const clients = await db.clients.toArray();
    return { projects, clientNames: new Map(clients.map((c) => [c.id, c.name])) };
  }, [db]);
  const upcoming = SCREENS.filter((s) => s.nav === 'secondary' && !isScreenAvailable(s));

  return (
    <Page
      title="Inicio"
      actions={
        <Link to="/proyectos/nuevo" className="inline-flex min-h-12 items-center rounded-lg bg-itrec-electric-700 px-5 font-semibold text-white hover:bg-itrec-navy-600">
          Nuevo proyecto
        </Link>
      }
    >
      <Card title="Proyectos recientes" actions={<Link to="/proyectos" className="inline-flex min-h-12 items-center text-sm font-semibold text-itrec-electric-700 hover:underline">Ver todos</Link>}>
        {data === undefined ? (
          <LoadingRows />
        ) : data.projects.length === 0 ? (
          <EmptyState title="Todavía no hay proyectos">Crea el primero para empezar a tomar datos de la obra.</EmptyState>
        ) : (
          <ProjectList projects={data.projects} clientNames={data.clientNames} />
        )}
      </Card>

      <SyncPanel />

      <Card title="Próximos módulos">
        <ul className="grid gap-2 sm:grid-cols-2">
          {upcoming.map((m) => (
            <li key={m.id}>
              <Link to={m.path} className="flex min-h-14 flex-col justify-center rounded-lg border border-itrec-border px-4 py-2 hover:border-itrec-electric">
                <span className="font-medium text-itrec-ink">{m.title}</span>
                <span className="text-xs text-itrec-ink-soft">Fase {m.phase}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
