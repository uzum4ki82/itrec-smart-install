import { Link } from 'react-router';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';

/** Acceso al editor desde el menú: elegir la habitación de un proyecto activo. */
function EditorPicker({ title, subtitle, vista }: { readonly title: string; readonly subtitle: string; readonly vista: 'alzados' | 'foto' }) {
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const projects = (await db.projects.toArray()).filter((p) => !p.archived_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const rooms = await db.rooms.where('project_id').anyOf(projects.map((p) => p.id)).toArray();
    const elements = await db.elements.where('room_id').anyOf(rooms.map((r) => r.id)).toArray();
    const routes = await db.routes.where('room_id').anyOf(rooms.map((r) => r.id)).toArray();
    return { projects, rooms, elements, routes };
  }, [db]);
  if (data === undefined) return <LoadingRows />;
  if (data.rooms.length === 0) {
    return (
      <Page title={title}>
        <EmptyState title="Todavía no hay habitaciones">Crea un proyecto y sus habitaciones para empezar a diseñar.</EmptyState>
      </Page>
    );
  }
  return (
    <Page title={title} subtitle={subtitle}>
      {data.projects.map((project) => {
        const rooms = data.rooms.filter((r) => r.project_id === project.id).sort((a, b) => a.order_index - b.order_index);
        if (rooms.length === 0) return null;
        return (
          <Card key={project.id} title={`${project.code} · ${project.title}`}>
            <ul className="flex flex-col gap-2">
              {rooms.map((room) => {
                const n = data.elements.filter((e) => e.room_id === room.id).length;
                const m = data.routes.filter((r) => r.room_id === room.id).length;
                return (
                  <li key={room.id}>
                    <Link
                      to={`/proyectos/${project.id}/habitaciones/${room.id}/editor?vista=${vista}`}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-2 hover:border-itrec-electric"
                    >
                      <span className="font-medium">{room.name}</span>
                      <span className="text-sm text-itrec-ink-soft">
                        {n} {n === 1 ? 'elemento' : 'elementos'} · {m} {m === 1 ? 'recorrido' : 'recorridos'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </Page>
  );
}

export function PlanEditorScreen() {
  return <EditorPicker title="Editor de planos 2D" subtitle="Elige la habitación: planta y alzados a escala." vista="alzados" />;
}

export function PhotoEditorScreen() {
  return <EditorPicker title="Editor de fotografías" subtitle="Elige la habitación: dibuja sobre sus fotos calibradas." vista="foto" />;
}
