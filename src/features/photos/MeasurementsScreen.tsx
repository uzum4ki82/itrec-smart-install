import { Link } from 'react-router';
import { formatLength } from '@/domain/units/length';
import type { CalibrationQuality } from '@/data/model';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { QUALITY } from './labels';

const RANK: Record<CalibrationQuality, number> = { good: 3, review: 2, invalid: 1, uncalibrated: 0 };

/** Estado de medición de cada pared de los proyectos activos. */
export function MeasurementsScreen() {
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const projects = (await db.projects.toArray()).filter((p) => !p.archived_at);
    const rooms = await db.rooms.where('project_id').anyOf(projects.map((p) => p.id)).toArray();
    const walls = await db.walls.where('room_id').anyOf(rooms.map((r) => r.id)).toArray();
    const photos = await db.photos.where('wall_id').anyOf(walls.map((w) => w.id)).toArray();
    return { projects, rooms, walls, photos };
  }, [db]);

  if (data === undefined) return <LoadingRows />;
  if (data.walls.length === 0) {
    return (
      <Page title="Mediciones">
        <EmptyState title="Todavía no hay paredes">Crea habitaciones en un proyecto para empezar a medir.</EmptyState>
      </Page>
    );
  }
  return (
    <Page title="Mediciones" subtitle="Medidas reales y calibración de fotos por pared.">
      {data.projects.map((project) => {
        const rooms = data.rooms.filter((r) => r.project_id === project.id).sort((a, b) => a.order_index - b.order_index);
        if (rooms.length === 0) return null;
        return (
          <Card key={project.id} title={`${project.code} · ${project.title}`}>
            {rooms.map((room) => (
              <div key={room.id} className="mb-4 last:mb-0">
                <h3 className="mb-2 font-semibold">{room.name}</h3>
                <ul className="flex flex-col gap-2">
                  {data.walls
                    .filter((w) => w.room_id === room.id)
                    .sort((a, b) => a.order_index - b.order_index)
                    .map((wall) => {
                      const photos = data.photos.filter((p) => p.wall_id === wall.id);
                      const best = photos.reduce<CalibrationQuality>((q, p) => (RANK[p.calibration_quality] > RANK[q] ? p.calibration_quality : q), 'uncalibrated');
                      const measured = wall.length_mm !== null && wall.height_mm !== null;
                      return (
                        <li key={wall.id}>
                          <Link
                            to={`/proyectos/${project.id}/habitaciones/${room.id}/paredes/${wall.id}`}
                            className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-2 hover:border-itrec-electric"
                          >
                            <span className="font-medium">
                              Pared {wall.label} · {measured ? `${formatLength(wall.length_mm)} × ${formatLength(wall.height_mm)} cm` : 'sin medir'}
                            </span>
                            <span className={`text-sm font-medium ${photos.length ? QUALITY[best].tone : 'text-itrec-ink-soft'}`}>
                              {photos.length === 0 ? 'Sin fotos' : `${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'} · ${QUALITY[best].label}`}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </Card>
        );
      })}
    </Page>
  );
}
