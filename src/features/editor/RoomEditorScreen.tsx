import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { buildRoomLayout } from '@/domain/installation/roomLayout';
import { measureRoute, type PathPoint } from '@/domain/installation/routePath';
import { formatLength } from '@/domain/units/length';
import { useData } from '@/data/DataProvider';
import type { ChannelType, CircuitRow, ElementRow, ElementType, PhotoRow, RoomRow, RouteRow, WallRow } from '@/data/model';
import { createCircuit, reviewPatch, routePath } from '@/data/repositories/installation';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { addElementCommand, addRouteCommand, batchCommand, deleteElementCommand, deleteRouteCommand, updateElementCommand, updateRouteCommand, type ElementPatch } from './commands';
import { AiPanel } from './AiPanel';
import { EditHistory, type Command } from './history';
import { CHANNEL_OPTIONS, CHANNELS, DIAMETER_OPTIONS, ELEMENT_TYPES, ELEMENT_TYPE_OPTIONS } from './labels';
import { elementPoint, placementOf, placementPatch, snapNext, snapToGrid } from './points';
import { circuitOptions, ElementPanel, routeAnalysis, RoutePanel, Warnings } from './PropertiesPanel';
import { RouteOptionsPanel } from './RouteOptionsPanel';
import { ElevationView } from './views/ElevationView';
import { PhotoView } from './views/PhotoView';
import { PlanView } from './views/PlanView';
import type { DesignViewProps, Selection } from './views/types';

type View = 'alzados' | 'planta' | 'foto';
type Tool = 'select' | 'element' | 'route';
type RouteChange = Parameters<typeof updateRouteCommand>[2];

const VIEWS: { id: View; label: string }[] = [
  { id: 'alzados', label: 'Alzados' },
  { id: 'planta', label: 'Planta' },
  { id: 'foto', label: 'Foto' },
];
const TOOLS: { id: Tool; label: string; name: string }[] = [
  { id: 'select', label: 'Seleccionar', name: 'Seleccionar' },
  { id: 'element', label: 'Elemento', name: 'Añadir elemento' },
  { id: 'route', label: 'Recorrido', name: 'Trazar recorrido' },
];

export function RoomEditorScreen() {
  const { projectId = '', roomId = '' } = useParams();
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const [project, room] = await Promise.all([db.projects.get(projectId), db.rooms.get(roomId)]);
    const walls = await db.walls.where('room_id').equals(roomId).toArray();
    const [elements, routes, circuits, photos] = await Promise.all([
      db.elements.where('room_id').equals(roomId).toArray(),
      db.routes.where('room_id').equals(roomId).toArray(),
      db.circuits.where('project_id').equals(projectId).sortBy('code'),
      db.photos.where('wall_id').anyOf(walls.map((w) => w.id)).toArray(),
    ]);
    return { project: project ?? null, room: room ?? null, walls, elements, routes, circuits, photos: photos.filter((p) => p.homography) };
  }, [db, projectId, roomId]);

  const back = { to: `/proyectos/${projectId}/habitaciones/${roomId}`, label: data?.room?.name ?? 'Habitación' };
  if (data === undefined) return <LoadingRows />;
  if (!data.room || !data.project) {
    return (
      <Page title="Habitación no encontrada" back={{ to: `/proyectos/${projectId}`, label: 'Proyecto' }}>
        <EmptyState title="Esta habitación no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  if (data.walls.length === 0) {
    return (
      <Page title={`Editor · ${data.room.name}`} back={back}>
        <EmptyState title="La habitación no tiene paredes" action={<Link to={back.to} className="font-semibold text-itrec-electric-700">Añadir paredes</Link>} />
      </Page>
    );
  }
  return <Editor key={roomId} {...data} room={data.room} back={back} projectId={projectId} />;
}

interface EditorData {
  readonly room: RoomRow;
  readonly walls: WallRow[];
  readonly elements: ElementRow[];
  readonly routes: RouteRow[];
  readonly circuits: CircuitRow[];
  readonly photos: PhotoRow[];
}

function Editor({ room, walls, elements, routes, circuits, photos, back, projectId }: EditorData & { back: { to: string; label: string }; projectId: string }) {
  const ctx = useData();
  const [params, setParams] = useSearchParams();
  const view: View = (['alzados', 'planta', 'foto'] as const).find((v) => v === params.get('vista')) ?? 'alzados';
  const setView = (v: View) => setParams((p) => ({ ...Object.fromEntries(p), vista: v }), { replace: true });

  const [tool, setTool] = useState<Tool>('select');
  const [elementType, setElementType] = useState<ElementType>('socket');
  const [channel, setChannel] = useState<ChannelType>('embedded_tube');
  const [diameter, setDiameter] = useState('20');
  const [circuitId, setCircuitId] = useState('');
  const [planSurface, setPlanSurface] = useState<'ceiling' | 'floor'>('ceiling');
  const [photoId, setPhotoId] = useState(photos[0]?.id ?? '');
  const [draft, setDraft] = useState<PathPoint[]>([]);
  const [draftLinks, setDraftLinks] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const [selection, setSelection] = useState<Selection>(null);
  const [error, setError] = useState<string | null>(null);

  const history = useMemo(() => new EditHistory(), []);
  const hist = useSyncExternalStore(history.subscribe, history.getState);

  const layout = useMemo(() => buildRoomLayout(walls, room.ceiling_height_mm), [walls, room.ceiling_height_mm]);
  const structural = useMemo(() => new Map(walls.map((w) => [w.id, w.structural])), [walls]);
  const photo = photos.find((p) => p.id === photoId) ?? photos[0];

  const run = useCallback(
    async (cmd: Command | Promise<Command>) => {
      setError(null);
      try {
        await history.run(await cmd);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo aplicar el cambio.');
      }
    },
    [history],
  );

  const undo = useCallback(() => void history.undo().catch((c: unknown) => setError(c instanceof Error ? c.message : 'No se pudo deshacer.')), [history]);
  const redo = useCallback(() => void history.redo().catch((c: unknown) => setError(c instanceof Error ? c.message : 'No se pudo rehacer.')), [history]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select'))) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  function chooseTool(t: Tool) {
    setTool(t);
    setDraft([]);
    setDraftLinks({ from: null, to: null });
    if (t !== 'select') setSelection(null);
  }

  function appendDraft(p: PathPoint, elementId: string | null) {
    const next = elementId ? p : snapNext(layout, draft.at(-1), p);
    setDraft((d) => [...d, next]);
    setDraftLinks((l) => (draft.length === 0 ? { from: elementId, to: null } : { ...l, to: elementId }));
  }

  // Lo rechazado no se dibuja (se conserva para la trazabilidad y para deshacer).
  const visible = useMemo(() => elements.filter((e) => e.status !== 'rejected'), [elements]);
  const pending = useMemo(() => elements.filter((e) => e.status === 'proposed'), [elements]);

  function reviewCommand(e: ElementRow, status: 'accepted' | 'rejected'): Command {
    const after: ElementPatch = { ...reviewPatch(ctx.userId, status) };
    // Lo que la IA marcó como desconocido pasa a confirmado por el instalador al aceptarlo.
    if (status === 'accepted' && e.origin === 'unknown' && e.type !== 'obstacle' && e.type !== 'inspection_zone') after.origin = 'user_confirmed';
    const before: ElementPatch = { status: e.status, validated_by: e.validated_by, validated_at: e.validated_at, origin: e.origin };
    return updateElementCommand(ctx, e.id, before, after, status === 'accepted' ? 'Aceptar propuesta' : 'Rechazar propuesta');
  }

  const viewProps: DesignViewProps = {
    layout,
    structural,
    elements: visible,
    routes,
    draft,
    selection,
    onPoint(raw) {
      const p = snapToGrid(raw);
      if (tool === 'element') {
        const label = `Añadir ${ELEMENT_TYPES[elementType].label.toLowerCase()}`;
        void run(addElementCommand(ctx, { roomId: room.id, type: elementType, placement: placementOf(p), circuitId: circuitId || null }, label, (row) => setSelection({ kind: 'element', id: row.id })));
      } else if (tool === 'route') appendDraft(p, null);
      else setSelection(null);
    },
    onTapElement(id) {
      if (tool === 'route') {
        const e = elements.find((x) => x.id === id);
        const p = e && elementPoint(e);
        if (p) appendDraft(p, id);
      } else setSelection({ kind: 'element', id });
    },
    onTapRoute(id) {
      if (tool !== 'route') setSelection({ kind: 'route', id });
    },
    onMoveElement(id, raw) {
      const e = elements.find((x) => x.id === id);
      const from = e && elementPoint(e);
      if (!e || !from) return;
      void run(moveElementWithRoutes(e, from, snapToGrid(raw)));
    },
    onMoveVertex(routeId, index, raw) {
      const r = routes.find((x) => x.id === routeId);
      if (!r) return;
      const path = routePath(r);
      const next = path.map((p, i) => (i === index ? snapToGrid(raw) : p));
      const before: RouteChange = { path };
      const after: RouteChange = { path: next };
      // Si se separa un extremo de su elemento, deja de estar conectado.
      if (index === 0 && r.from_element_id) {
        before.from_element_id = r.from_element_id;
        after.from_element_id = null;
      }
      if (index === path.length - 1 && r.to_element_id) {
        before.to_element_id = r.to_element_id;
        after.to_element_id = null;
      }
      void run(updateRouteCommand(ctx, routeId, before, after, 'Mover punto del recorrido'));
    },
  };

  /** Mover un elemento arrastra con él los extremos de los recorridos conectados. */
  function moveElementWithRoutes(e: ElementRow, from: PathPoint, to: PathPoint): Command {
    const cmds: Command[] = [updateElementCommand(ctx, e.id, placementPatch(from), placementPatch(to), `Mover ${ELEMENT_TYPES[e.type].label.toLowerCase()}`)];
    for (const r of routes) {
      const path = routePath(r);
      let next = path;
      if (r.from_element_id === e.id) next = [to, ...next.slice(1)];
      if (r.to_element_id === e.id) next = [...next.slice(0, -1), to];
      if (next !== path) cmds.push(updateRouteCommand(ctx, r.id, { path }, { path: next }, 'Ajustar recorrido'));
    }
    return {
      label: cmds[0]?.label ?? 'Mover',
      async redo() {
        for (const c of cmds) await c.redo();
      },
      async undo() {
        for (const c of [...cmds].reverse()) await c.undo();
      },
    };
  }

  function finishRoute() {
    if (draft.length < 2) return;
    const input = {
      roomId: room.id,
      channelType: channel,
      nominalDiameterMm: diameter ? Number(diameter) : null,
      path: draft,
      circuitId: circuitId || null,
      fromElementId: draftLinks.from,
      toElementId: draftLinks.to,
    };
    void run(addRouteCommand(ctx, input, 'Trazar recorrido', (row) => setSelection({ kind: 'route', id: row.id })));
    setDraft([]);
    setDraftLinks({ from: null, to: null });
    setTool('select');
  }

  async function newCircuit() {
    try {
      const c = await createCircuit(ctx, { projectId });
      setCircuitId(c.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear el circuito.');
    }
  }

  const selectedElement = selection?.kind === 'element' ? elements.find((e) => e.id === selection.id) : undefined;
  const selectedRoute = selection?.kind === 'route' ? routes.find((r) => r.id === selection.id) : undefined;
  const draftInfo = draft.length > 0 ? routeAnalysis(layout, draft, channel, structural) : null;

  return (
    <Page title={`Editor · ${room.name}`} back={back}>
      {layout.missing.length > 0 && (
        <Alert tone="warning">
          Faltan las longitudes de {layout.missing.length === 1 ? 'la pared' : 'las paredes'} {layout.missing.join(', ')}: no se pueden dibujar a escala.{' '}
          <Link to={back.to} className="font-semibold text-itrec-electric-700 underline">
            Medir paredes
          </Link>
        </Alert>
      )}
      {layout.walls.some((w) => w.height <= 0) && <Alert tone="warning">Falta la altura de alguna pared o del techo: indícala en la habitación para dibujar los alzados.</Alert>}
      {layout.missing.length === 0 && layout.closureErrorMm > 10 && (
        <Alert tone="warning">
          El contorno no cierra por {formatLength(layout.closureErrorMm)} cm. Revisa las medidas: mientras tanto, los recorridos no se acortan por la esquina entre la última y la primera pared.
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Vista" items={VIEWS} value={view} onChange={setView} />
        <div className="ml-auto flex gap-2">
          <IconButton label="Deshacer" title={hist.undoLabel ? `Deshacer: ${hist.undoLabel}` : 'Nada que deshacer'} onClick={undo} disabled={!hist.canUndo}>
            ↶
          </IconButton>
          <IconButton label="Rehacer" title={hist.redoLabel ? `Rehacer: ${hist.redoLabel}` : 'Nada que rehacer'} onClick={redo} disabled={!hist.canRedo}>
            ↷
          </IconButton>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Herramienta" items={TOOLS} value={tool} onChange={chooseTool} />
        {view === 'planta' && (
          <Segmented
            label="Superficie de la planta"
            items={[
              { id: 'ceiling', label: 'Techo' },
              { id: 'floor', label: 'Suelo' },
            ]}
            value={planSurface}
            onChange={setPlanSurface}
          />
        )}
      </div>
      {tool !== 'select' && (
        <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
          {tool === 'element' && <SelectField label="Elemento" value={elementType} options={ELEMENT_TYPE_OPTIONS} onChange={setElementType} />}
          {tool === 'route' && (
            <>
              <SelectField label="Canalización" value={channel} options={CHANNEL_OPTIONS} onChange={setChannel} />
              <SelectField label="Diámetro" value={diameter} options={DIAMETER_OPTIONS} onChange={setDiameter} />
            </>
          )}
          <SelectField label="Circuito" value={circuitId} options={circuitOptions(circuits)} onChange={setCircuitId} />
          <Button variant="ghost" onClick={() => void newCircuit()}>
            Nuevo circuito
          </Button>
        </div>
      )}
      {view === 'foto' && photos.length > 1 && (
        <SelectField
          label="Foto"
          value={photo?.id ?? ''}
          options={photos.map((p) => ({ value: p.id, label: `Pared ${walls.find((w) => w.id === p.wall_id)?.label ?? '?'} · ${new Date(p.created_at).toLocaleDateString('es-ES')}` }))}
          onChange={setPhotoId}
        />
      )}

      <Hint tool={tool} view={view} draftLength={draft.length} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {view === 'alzados' && <ElevationView {...viewProps} />}
          {view === 'planta' && <PlanView {...viewProps} surface={planSurface} snapToWalls={tool === 'route'} />}
          {view === 'foto' &&
            (photo ? (
              <PhotoView {...viewProps} photo={photo} />
            ) : (
              <EmptyState title="No hay fotos calibradas en esta habitación">Haz una foto de una pared y calíbrala para dibujar sobre ella.</EmptyState>
            ))}
        </div>
        <aside className="flex flex-col gap-4">
          {draftInfo && (
            <Card title="Recorrido en curso">
              <p className="mb-3">
                {draft.length} {draft.length === 1 ? 'punto' : 'puntos'} · <strong data-testid="draft-length">{formatLength(draftInfo.measure.lengthMm)} cm</strong>
              </p>
              {draftInfo.measure.segments
                .filter((s) => !s.valid)
                .map((s) => (
                  <p key={s.index} className="mb-2 text-sm text-state-error">
                    Tramo {s.index + 1}: {s.reason}
                  </p>
                ))}
              <Warnings warnings={draftInfo.warnings.filter((w) => w.severity !== 'info')} />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={finishRoute} disabled={draft.length < 2}>
                  Terminar recorrido
                </Button>
                <Button variant="secondary" onClick={() => setDraft((d) => d.slice(0, -1))}>
                  Quitar último punto
                </Button>
                <Button variant="ghost" onClick={() => chooseTool('route')}>
                  Descartar
                </Button>
              </div>
            </Card>
          )}
          {selectedElement && (
            <Card>
              <ElementPanel
                key={selectedElement.id}
                element={selectedElement}
                layout={layout}
                circuits={circuits}
                onChange={(patch) => {
                  const before = Object.fromEntries(Object.keys(patch).map((k) => [k, selectedElement[k as keyof typeof patch]]));
                  void run(updateElementCommand(ctx, selectedElement.id, before, patch, 'Cambiar elemento'));
                }}
                onMove={(p) => {
                  const from = elementPoint(selectedElement);
                  if (from) void run(moveElementWithRoutes(selectedElement, from, p));
                }}
                onDelete={() => {
                  setSelection(null);
                  void run(deleteElementCommand(ctx, selectedElement, `Eliminar ${ELEMENT_TYPES[selectedElement.type].label.toLowerCase()}`));
                }}
                onReview={(status) => void run(reviewCommand(selectedElement, status))}
              />
            </Card>
          )}
          {selectedElement && elementPoint(selectedElement) && selectedElement.status !== 'rejected' && (
            <Card>
              <RouteOptionsPanel
                key={selectedElement.id}
                source={selectedElement}
                elements={visible}
                layout={layout}
                structural={structural}
                defaultChannel={channel}
                onUse={(option, ch, toId) => {
                  const input = {
                    roomId: room.id,
                    channelType: ch,
                    nominalDiameterMm: diameter ? Number(diameter) : null,
                    path: [...option.path],
                    circuitId: selectedElement.circuit_id ?? (circuitId || null),
                    fromElementId: selectedElement.id,
                    toElementId: toId,
                  };
                  void run(addRouteCommand(ctx, input, `Recorrido: ${option.label.toLowerCase()}`, (row) => setSelection({ kind: 'route', id: row.id })));
                }}
              />
            </Card>
          )}
          {selectedRoute && (
            <Card>
              <RoutePanel
                key={selectedRoute.id}
                route={selectedRoute}
                layout={layout}
                elements={elements}
                circuits={circuits}
                structural={structural}
                onChange={(patch) => {
                  const before = Object.fromEntries(Object.keys(patch).map((k) => [k, selectedRoute[k as keyof typeof patch]]));
                  void run(updateRouteCommand(ctx, selectedRoute.id, before, patch, 'Cambiar recorrido'));
                }}
                onDelete={() => {
                  setSelection(null);
                  void run(deleteRouteCommand(ctx, selectedRoute, 'Eliminar recorrido'));
                }}
              />
            </Card>
          )}
          {view === 'foto' && photo && (
            <AiPanel
              photo={photo}
              layout={layout}
              roomId={room.id}
              pending={pending}
              run={run}
              onReviewAll={(status) => void run(batchCommand(status === 'accepted' ? 'Aceptar propuestas' : 'Rechazar propuestas', pending.map((e) => reviewCommand(e, status))))}
            />
          )}
          <Summary layout={layout} elements={elements} routes={routes} />
        </aside>
      </div>
    </Page>
  );
}

function Summary({ layout, elements, routes }: { readonly layout: ReturnType<typeof buildRoomLayout>; readonly elements: readonly ElementRow[]; readonly routes: readonly RouteRow[] }) {
  const byType = new Map<ElementType, number>();
  const accepted = elements.filter((e) => e.status === 'accepted');
  const proposals = elements.filter((e) => e.status === 'proposed').length;
  for (const e of accepted) byType.set(e.type, (byType.get(e.type) ?? 0) + 1);
  const byChannel = new Map<ChannelType, number>();
  for (const r of routes) byChannel.set(r.channel_type, (byChannel.get(r.channel_type) ?? 0) + measureRoute(layout, routePath(r)).lengthMm);
  return (
    <Card title="Resumen de la habitación">
      {proposals > 0 && <p className="mb-2 text-sm font-medium text-state-proposal">{proposals} {proposals === 1 ? 'propuesta' : 'propuestas'} de IA sin validar (no cuentan).</p>}
      {accepted.length === 0 && routes.length === 0 ? (
        <p className="text-sm text-itrec-ink-soft">Aún no hay nada dibujado.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm" aria-label="Resumen de la habitación">
          {[...byType].map(([type, n]) => (
            <li key={type}>
              {ELEMENT_TYPES[type].label}: {n}
            </li>
          ))}
          {[...byChannel].map(([ch, mm]) => (
            <li key={ch}>
              {CHANNELS[ch].label}: {formatLength(mm, 'm')} m
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-itrec-ink-soft">Longitudes geométricas del dibujo. Las cantidades de compra (con holguras y reservas) se calculan en Mediciones.</p>
    </Card>
  );
}

function Hint({ tool, view, draftLength }: { readonly tool: Tool; readonly view: View; readonly draftLength: number }) {
  let text = 'Toca un elemento o un recorrido para ver y cambiar sus datos. Arrastra los elementos para moverlos.';
  if (tool === 'element') text = view === 'planta' ? 'Toca la planta para colocar el elemento en el techo o el suelo.' : 'Toca una pared para colocar el elemento.';
  if (tool === 'route') {
    text =
      draftLength === 0
        ? 'Toca un elemento o un punto para empezar el recorrido. Los tramos casi rectos se enderezan solos.'
        : view === 'planta'
          ? 'Sigue tocando para añadir puntos. Toca junto a una pared para bajar por ella.'
          : 'Sigue tocando para añadir puntos y pulsa «Terminar recorrido».';
  }
  return <p className="text-sm text-itrec-ink-soft">{text}</p>;
}

/** Control segmentado: una sola fila, botones táctiles de 48 px. */
function Segmented<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  readonly label: string;
  readonly items: readonly { id: T; label: string; name?: string }[];
  readonly value: T;
  readonly onChange: (v: T) => void;
}) {
  return (
    <div role="toolbar" aria-label={label} className="inline-flex rounded-lg border border-itrec-border bg-itrec-surface p-0.5">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          aria-label={it.name ?? it.label}
          onClick={() => onChange(it.id)}
          className={`min-h-12 rounded-md px-3 text-base font-semibold sm:px-4 ${value === it.id ? 'bg-itrec-electric-700 text-white' : 'text-itrec-ink hover:bg-itrec-muted'}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

function IconButton({
  label,
  title,
  onClick,
  disabled,
  children,
}: {
  readonly label: string;
  readonly title: string;
  readonly onClick: () => void;
  readonly disabled: boolean;
  readonly children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className="flex size-12 items-center justify-center rounded-lg border border-itrec-border bg-itrec-surface text-2xl font-bold text-itrec-ink hover:border-itrec-electric disabled:opacity-40"
    >
      {children}
    </button>
  );
}
