import type { RoomLayout } from '@/domain/installation/roomLayout';
import { measureRoute, type PathPoint } from '@/domain/installation/routePath';
import { itcBt21Warnings, minTubeDiameterMm, tubeDiameterWarning } from '@/domain/installation/normative';
import { routeWarnings, type DesignWarning } from '@/domain/installation/rules';
import { wallSegmentAngles, wallsOnPath } from '@/domain/installation/views';
import { formatLength, parseLength } from '@/domain/units/length';
import type { ChannelType, CircuitRow, ElementRow, ElementType, RouteRow, TriState } from '@/data/model';
import { routePath } from '@/data/repositories/installation';
import { AutoSaveField, type Validation } from '@/features/shared/AutoSaveField';
import { Button } from '@/ui/Button';
import { SelectField } from '@/ui/SelectField';
import { CHANNEL_OPTIONS, DIAMETER_OPTIONS, ELEMENT_TYPES, ELEMENT_TYPE_OPTIONS } from './labels';
import { elementPoint } from './points';

const ORIGIN: Record<ElementRow['origin'], string> = {
  user_created: 'Dibujado por el instalador',
  user_confirmed: 'Propuesta confirmada por el instalador',
  ai_detected: 'Detectado por IA',
  ai_estimated: 'Estimado por IA',
  unknown: 'Desconocido',
};
const STATUS: Record<ElementRow['status'], string> = { accepted: 'aceptado', proposed: 'propuesta sin validar', rejected: 'rechazado' };

const SEVERITY: Record<DesignWarning['severity'], { label: string; tone: string }> = {
  block: { label: 'Bloqueo', tone: 'border-state-error/40 bg-state-error/5' },
  warn: { label: 'Revisar', tone: 'border-state-warn/40 bg-state-warn/5' },
  info: { label: 'Buena práctica', tone: 'border-itrec-border bg-itrec-muted' },
};

export function circuitOptions(circuits: readonly CircuitRow[]) {
  return [{ value: '', label: 'Sin circuito' }, ...circuits.map((c) => ({ value: c.id, label: `${c.code}${c.description ? ` · ${c.description}` : ''}` }))];
}

function lengthParser(max: number): (text: string) => Validation<number> {
  return (text) => {
    const r = parseLength(text);
    if (!r.ok) return { ok: false, message: r.message };
    if (r.mm === null) return { ok: false, message: 'Indica una medida.' };
    if (r.mm > max) return { ok: false, message: `No puede superar ${formatLength(max)} cm.` };
    return { ok: true, value: r.mm };
  };
}

/** El 0 también es una posición válida (suelo, inicio de pared). */
function zeroOk(parse: (t: string) => Validation<number>): (t: string) => Validation<number> {
  return (t) => (/^\s*0+([.,]0*)?\s*(mm|cm|m)?\s*$/i.test(t) ? { ok: true, value: 0 } : parse(t));
}

export function ElementPanel({
  element,
  layout,
  circuits,
  onChange,
  onMove,
  onDelete,
  onReview,
}: {
  readonly element: ElementRow;
  readonly layout: RoomLayout;
  readonly circuits: readonly CircuitRow[];
  readonly onChange: (patch: { type?: ElementType; circuit_id?: string | null }) => void;
  readonly onMove: (p: PathPoint) => void;
  readonly onDelete: () => void;
  readonly onReview: (status: 'accepted' | 'rejected') => void;
}) {
  const point = elementPoint(element);
  const wall = point?.surface === 'wall' ? layout.walls.find((w) => w.id === point.wall_id) : undefined;
  return (
    <div className="flex flex-col gap-4" aria-label="Propiedades del elemento">
      <h3 className="text-lg font-semibold">{ELEMENT_TYPES[element.type].label}</h3>
      <p className="text-sm text-itrec-ink-soft">
        {ORIGIN[element.origin]} · {STATUS[element.status]}
        {element.confidence !== null && ` · confianza ${Math.round(element.confidence * 100)} %`}
      </p>
      {element.notes && <p className="text-sm">{element.notes}</p>}
      {element.status === 'proposed' && (
        <div className="flex flex-col gap-2 rounded-lg border border-state-proposal/40 bg-state-proposal/5 p-3">
          <p className="text-sm">Propuesta sin validar: comprueba la posición y el tipo antes de aceptarla. No cuenta en mediciones hasta entonces.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onReview('accepted')}>Aceptar propuesta</Button>
            <Button variant="secondary" onClick={() => onReview('rejected')}>
              Rechazar propuesta
            </Button>
          </div>
        </div>
      )}
      <SelectField label="Tipo" value={element.type} options={ELEMENT_TYPE_OPTIONS} onChange={(type) => onChange({ type })} />
      <SelectField label="Circuito" value={element.circuit_id ?? ''} options={circuitOptions(circuits)} onChange={(v) => onChange({ circuit_id: v || null })} />
      {point?.surface === 'wall' && wall && (
        <div className="grid grid-cols-2 gap-3">
          <AutoSaveField
            label={`Desde el inicio de la pared ${wall.label} (cm)`}
            inputMode="decimal"
            text={formatLength(point.u)}
            parse={zeroOk(lengthParser(wall.length))}
            onSave={async (u) => onMove({ ...point, u })}
          />
          <AutoSaveField
            label="Altura desde el suelo (cm)"
            inputMode="decimal"
            text={formatLength(point.v)}
            parse={zeroOk(lengthParser(wall.height))}
            onSave={async (v) => onMove({ ...point, v })}
          />
        </div>
      )}
      {point && point.surface !== 'wall' && (
        <p className="text-sm">
          {point.surface === 'ceiling' ? 'En el techo' : 'En el suelo'}: x = {formatLength(point.x)} cm, y = {formatLength(point.y)} cm desde la esquina de inicio de la pared A.
        </p>
      )}
      <Button variant="secondary" onClick={onDelete} className="text-state-error">
        Eliminar {ELEMENT_TYPES[element.type].label.toLowerCase()}
      </Button>
    </div>
  );
}

export function routeAnalysis(layout: RoomLayout, path: readonly PathPoint[], channel: ChannelType, structural: ReadonlyMap<string, TriState>) {
  const measure = measureRoute(layout, path);
  const warnings = routeWarnings({
    channelType: channel,
    walls: wallsOnPath(path).map((id) => ({ label: layout.walls.find((w) => w.id === id)?.label ?? '?', structural: structural.get(id) ?? 'unknown' })),
    wallSegmentAngles: wallSegmentAngles(path),
    valid: measure.valid,
  });
  return { measure, warnings: [...warnings, ...itcBt21Warnings(layout, path, channel)] };
}

export function Warnings({ warnings }: { readonly warnings: readonly DesignWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Avisos del recorrido">
      {warnings.map((w) => (
        <li key={w.code + w.message} className={`rounded-lg border p-3 text-sm ${SEVERITY[w.severity].tone}`}>
          <strong>{SEVERITY[w.severity].label}:</strong> {w.message}
        </li>
      ))}
    </ul>
  );
}

export function RoutePanel({
  route,
  layout,
  elements,
  circuits,
  structural,
  onChange,
  onDelete,
}: {
  readonly route: RouteRow;
  readonly layout: RoomLayout;
  readonly elements: readonly ElementRow[];
  readonly circuits: readonly CircuitRow[];
  readonly structural: ReadonlyMap<string, TriState>;
  readonly onChange: (patch: { channel_type?: ChannelType; nominal_diameter_mm?: number | null; circuit_id?: string | null }) => void;
  readonly onDelete: () => void;
}) {
  const path = routePath(route);
  const analysis = routeAnalysis(layout, path, route.channel_type, structural);
  const { measure } = analysis;
  const circuit = circuits.find((c) => c.id === route.circuit_id);
  const diameterWarning = tubeDiameterWarning(route.channel_type, route.nominal_diameter_mm, circuit);
  const warnings = diameterWarning ? [...analysis.warnings, diameterWarning] : analysis.warnings;
  const minDiameter = circuit ? minTubeDiameterMm(route.channel_type, circuit) : null;
  const name = (id: string | null) => {
    const e = id ? elements.find((x) => x.id === id) : undefined;
    return e ? ELEMENT_TYPES[e.type].label : 'punto libre';
  };
  return (
    <div className="flex flex-col gap-4" aria-label="Propiedades del recorrido">
      <h3 className="text-lg font-semibold">Recorrido</h3>
      <p className="text-base">
        Longitud: <strong data-testid="route-length">{formatLength(measure.lengthMm)} cm</strong> · {path.length} puntos
      </p>
      <p className="text-sm text-itrec-ink-soft">
        Desde {name(route.from_element_id)} hasta {name(route.to_element_id)}. Longitud geométrica por la superficie de paredes y techo; no incluye holguras.
      </p>
      {measure.segments
        .filter((s) => !s.valid)
        .map((s) => (
          <p key={s.index} className="text-sm text-state-error">
            Tramo {s.index + 1}: {s.reason}
          </p>
        ))}
      <SelectField label="Canalización" value={route.channel_type} options={CHANNEL_OPTIONS} onChange={(channel_type) => onChange({ channel_type })} />
      <SelectField
        label="Diámetro nominal"
        value={route.nominal_diameter_mm ? String(route.nominal_diameter_mm) : ''}
        options={DIAMETER_OPTIONS}
        onChange={(v) => onChange({ nominal_diameter_mm: v ? Number(v) : null })}
        hint={minDiameter ? `Mínimo según ITC-BT-21 para este circuito: ${minDiameter} mm.` : undefined}
      />
      <SelectField label="Circuito" value={route.circuit_id ?? ''} options={circuitOptions(circuits)} onChange={(v) => onChange({ circuit_id: v || null })} />
      <Warnings warnings={warnings} />
      <Button variant="secondary" onClick={onDelete} className="text-state-error">
        Eliminar recorrido
      </Button>
    </div>
  );
}
