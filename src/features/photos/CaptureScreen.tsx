import { useState } from 'react';
import { Link } from 'react-router';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';

/** Acceso rápido a la cámara: elegir proyecto, habitación y pared. */
export function CaptureScreen() {
  const { db } = useData();
  const [projectId, setProjectId] = useState('');
  const [roomId, setRoomId] = useState('');
  const data = useLiveQuery(async () => {
    const projects = (await db.projects.orderBy('updated_at').reverse().toArray()).filter((p) => !p.archived_at);
    const rooms = projectId ? (await db.rooms.where('project_id').equals(projectId).toArray()).sort((a, b) => a.order_index - b.order_index) : [];
    const walls = roomId ? (await db.walls.where('room_id').equals(roomId).toArray()).sort((a, b) => a.order_index - b.order_index) : [];
    return { projects, rooms, walls };
  }, [db, projectId, roomId]);

  if (data === undefined) return <LoadingRows />;
  if (data.projects.length === 0) {
    return (
      <Page title="Captura fotográfica">
        <EmptyState title="Primero crea un proyecto con sus habitaciones" action={<Link className="font-semibold text-itrec-electric-700" to="/proyectos/nuevo">Nuevo proyecto</Link>} />
      </Page>
    );
  }
  return (
    <Page title="Captura fotográfica" subtitle="Elige la pared que vas a fotografiar.">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Proyecto"
            value={projectId}
            onChange={(v) => {
              setProjectId(v);
              setRoomId('');
            }}
            options={[{ value: '', label: 'Elige un proyecto' }, ...data.projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.title}` }))]}
          />
          <SelectField
            label="Habitación"
            value={roomId}
            disabled={!projectId}
            onChange={setRoomId}
            options={[{ value: '', label: projectId && data.rooms.length === 0 ? 'Este proyecto no tiene habitaciones' : 'Elige una habitación' }, ...data.rooms.map((r) => ({ value: r.id, label: r.name }))]}
          />
        </div>
        {roomId && (
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Paredes">
            {data.walls.map((w) => (
              <li key={w.id}>
                <Link to={`/proyectos/${projectId}/habitaciones/${roomId}/paredes/${w.id}`} className="flex min-h-16 items-center justify-center rounded-lg border border-itrec-border font-semibold hover:border-itrec-electric">
                  Pared {w.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  );
}
