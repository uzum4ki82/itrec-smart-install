import { Link, useParams } from 'react-router';
import { useData } from '@/data/DataProvider';
import { loadTakeoffData, type TakeoffData } from '@/data/repositories/quantities';
import { useLiveQuery } from '@/data/useLiveQuery';
import { measureRoute } from '@/domain/installation/routePath';
import { CATEGORY_LABELS, computeTakeoff, DEFAULT_TAKEOFF_PARAMS, type Category, type QuantityLine, type QuantitySource } from '@/domain/quantities/takeoff';
import { CHANNELS, ELEMENT_TYPES } from '@/features/editor/labels';
import { Alert } from '@/ui/Alert';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';

const metres = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const units = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });
const qty = (n: number, unit: QuantityLine['unit']) => `${unit === 'm' ? metres.format(n) : units.format(n)} ${unit}`;

export function ProjectQuantitiesScreen() {
  const { projectId = '' } = useParams();
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const project = await db.projects.get(projectId);
    return project ? { project, takeoff: await loadTakeoffData(db, projectId) } : null;
  }, [db, projectId]);

  const back = { to: `/proyectos/${projectId}`, label: data?.project.title ?? 'Proyecto' };
  if (data === undefined) return <LoadingRows />;
  if (data === null) {
    return (
      <Page title="Proyecto no encontrado" back={{ to: '/proyectos', label: 'Proyectos' }}>
        <EmptyState title="Este proyecto no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  return <Quantities projectId={projectId} data={data.takeoff} back={back} />;
}

function Quantities({ projectId, data, back }: { readonly projectId: string; readonly data: TakeoffData; readonly back: { to: string; label: string } }) {
  const params = DEFAULT_TAKEOFF_PARAMS;
  const t = computeTakeoff(data, params);
  const categories = [...new Set(t.lines.map((l) => l.category))];
  const describe = sourceDescriber(projectId, data);

  return (
    <Page title="Mediciones" subtitle="Cantidades calculadas con la geometría de lo aceptado" back={back}>
      <Card>
        <p className="text-sm text-itrec-ink-soft">
          Cuenta {t.counted.elements} elementos y {t.counted.routes} recorridos aceptados. Las propuestas no cuentan. Reserva de cable: {params.cableEndReserveMm / 10} cm en cada extremo para conexionar
          (parámetro de trabajo). Desperdicio: 0 % hasta que se configure en el catálogo. La compra se redondea al metro o a la unidad; la unidad de venta llega con el catálogo.
        </p>
      </Card>
      {t.warnings.length > 0 && (
        <section aria-label="Datos que faltan" className="flex flex-col gap-2">
          {t.warnings.map((w) => (
            <Alert key={w.code} tone="warning">
              {w.message} ({w.refs.length})
            </Alert>
          ))}
        </section>
      )}
      {t.lines.length === 0 && (
        <EmptyState title="Todavía no hay nada que medir">Dibuja y acepta elementos y recorridos en el editor de cada habitación.</EmptyState>
      )}
      {categories.map((c: Category) => (
        <Card key={c} title={CATEGORY_LABELS[c]}>
          <ul className="flex flex-col divide-y divide-itrec-border" aria-label={CATEGORY_LABELS[c]}>
            {t.lines
              .filter((l) => l.category === c)
              .map((l) => (
                <li key={l.key} aria-label={l.description} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong className="text-itrec-ink">{l.description}</strong>
                    <span className="text-base font-bold text-itrec-navy" data-testid="purchase">
                      {units.format(l.purchase)} {l.unit}
                    </span>
                  </div>
                  {l.unit === 'm' ? (
                    <p className="text-sm text-itrec-ink-soft" data-testid="breakdown">
                      Geométrica {qty(l.geometric, 'm')} · Reserva {qty(l.reserve, 'm')} · Instalada {qty(l.installed, 'm')} · Desperdicio {qty(l.waste, 'm')}
                    </p>
                  ) : (
                    <p className="text-sm text-itrec-ink-soft" data-testid="breakdown">
                      Instaladas {qty(l.installed, 'ud')}
                    </p>
                  )}
                  {l.rule && <p className="text-sm text-itrec-ink-soft">Deducido: {l.rule}.</p>}
                  <details className="text-sm">
                    <summary className="min-h-10 cursor-pointer py-2 font-semibold text-itrec-electric-700">Origen ({l.sources.length})</summary>
                    <ul className="flex flex-col gap-1 pl-4">
                      {l.sources.map((s) => {
                        const d = describe(s);
                        return (
                          <li key={s.kind + s.id}>
                            <Link to={d.to} className="text-itrec-electric-700 hover:underline">
                              {d.text}
                            </Link>{' '}
                            · {qty(s.amount, l.unit)}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                </li>
              ))}
          </ul>
        </Card>
      ))}
    </Page>
  );
}

function sourceDescriber(projectId: string, data: TakeoffData) {
  const rooms = new Map(data.rooms.map((r) => [r.id, r]));
  const elements = new Map(data.elements.map((e) => [e.id, e]));
  const routes = new Map(data.routes.map((r) => [r.id, r]));
  return (s: QuantitySource): { text: string; to: string } => {
    const room = rooms.get(s.roomId);
    const to = `/proyectos/${projectId}/habitaciones/${s.roomId}/editor`;
    const where = room?.name ?? 'Habitación';
    if (s.kind === 'element') {
      const e = elements.get(s.id);
      const wall = e?.wall_id ? room?.layout.walls.find((w) => w.id === e.wall_id)?.label : undefined;
      return { text: `${where} · ${e ? ELEMENT_TYPES[e.row.type].label : 'Elemento'}${wall ? ` en pared ${wall}` : e ? ` en el ${e.surface === 'ceiling' ? 'techo' : 'suelo'}` : ''}`, to };
    }
    const r = routes.get(s.id);
    const len = r && room ? measureRoute(room.layout, r.path).lengthMm : 0;
    const ends = r ? [r.row.from_element_id, r.row.to_element_id].map((id) => (id ? elements.get(id) : undefined)).filter((x) => x !== undefined) : [];
    const between = ends.length ? ` (${ends.map((e) => ELEMENT_TYPES[e.row.type].label.toLowerCase()).join(' → ')})` : '';
    return { text: `${where} · recorrido de ${r ? CHANNELS[r.channel_type].label.toLowerCase() : 'canalización'}${between}, ${metres.format(len / 1000)} m`, to };
  };
}
