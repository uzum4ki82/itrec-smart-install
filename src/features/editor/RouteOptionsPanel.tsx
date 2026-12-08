import { useState } from 'react';
import type { RoomLayout } from '@/domain/installation/roomLayout';
import { bestByCriterion, CRITERIA, generateRouteOptions, type Criterion, type RouteOption } from '@/domain/installation/routeOptions';
import { formatLength } from '@/domain/units/length';

const cm = (mm: number) => `${formatLength(mm)} cm`;
import type { ChannelType, ElementRow, ElementType, TriState } from '@/data/model';
import { Button } from '@/ui/Button';
import { SelectField } from '@/ui/SelectField';
import { CHANNEL_OPTIONS, ELEMENT_TYPES } from './labels';
import { elementPoint } from './points';
import { Warnings } from './PropertiesPanel';

/**
 * Holguras para avisar de pasos junto a huecos y obstáculos. El REBT no fija distancias a
 * puertas ni ventanas: son parámetros de la herramienta (los elementos son puntos, sin tamaño)
 * para que el instalador revise el trazado, no requisitos reglamentarios.
 */
export const AVOID_CLEARANCE_MM: Partial<Record<ElementType, number>> = {
  door: 600,
  window: 600,
  obstacle: 300,
  inspection_zone: 300,
  existing_mechanism: 150,
};
/**
 * Distancia de las bandas horizontales al techo y al suelo. ITC-BT-21, 2.3 recomienda
 * («es conveniente») 50 cm como máximo; 30 cm queda dentro.
 */
export const TOP_BAND_OFFSET_MM = 300;

interface Props {
  readonly source: ElementRow;
  readonly elements: readonly ElementRow[];
  readonly layout: RoomLayout;
  readonly structural: ReadonlyMap<string, TriState>;
  readonly defaultChannel: ChannelType;
  readonly onUse: (option: RouteOption, channel: ChannelType, toElementId: string) => void;
}

const CONNECTABLE: readonly ElementType[] = ['socket', 'switch', 'light_point', 'junction_box', 'mechanism_box', 'feed_point', 'panel'];

export function RouteOptionsPanel({ source, elements, layout, structural, defaultChannel, onUse }: Props) {
  const targets = elements.filter((e) => e.id !== source.id && e.status !== 'rejected' && CONNECTABLE.includes(e.type) && elementPoint(e));
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const [channel, setChannel] = useState<ChannelType>(defaultChannel);
  const [falseCeiling, setFalseCeiling] = useState(false);

  const target = targets.find((t) => t.id === targetId);
  const avoid = elements.flatMap((e) => {
    const clearance = AVOID_CLEARANCE_MM[e.type];
    const point = elementPoint(e);
    return clearance && point && e.status !== 'rejected' ? [{ point, label: ELEMENT_TYPES[e.type].label.toLowerCase(), clearanceMm: clearance }] : [];
  });
  const from = elementPoint(source);
  const to = target ? elementPoint(target) : null;
  // El compilador de React memoriza este cálculo; es determinista y barato.
  const options = from && to ? generateRouteOptions({ layout, from, to, channel, structural, avoid, falseCeiling, topBandOffsetMm: TOP_BAND_OFFSET_MM }) : [];
  const best = bestByCriterion(options);

  if (targets.length === 0) {
    return <p className="text-sm text-itrec-ink-soft">Añade otro elemento (mecanismo, punto de luz, caja o alimentación) para proponer recorridos hasta él.</p>;
  }
  const where = (e: ElementRow) =>
    e.surface === 'wall' ? `pared ${layout.walls.find((w) => w.id === e.wall_id)?.label ?? '?'}, ${cm(e.u_mm ?? 0)}` : e.surface === 'ceiling' ? 'techo' : 'suelo';
  const label = (e: ElementRow) => `${ELEMENT_TYPES[e.type].label} (${where(e)})${e.status === 'proposed' ? ' · propuesta' : ''}`;

  return (
    <section aria-label="Alternativas de recorrido" className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-itrec-navy">Proponer recorrido</h3>
      <SelectField label="Hasta" value={targetId} options={targets.map((t) => ({ value: t.id, label: label(t) }))} onChange={setTargetId} />
      <SelectField label="Canalización propuesta" value={channel} options={CHANNEL_OPTIONS} onChange={setChannel} />
      <label className="flex min-h-12 items-center gap-3 text-sm font-semibold text-itrec-ink">
        <input type="checkbox" className="size-5" checked={falseCeiling} onChange={(e) => setFalseCeiling(e.target.checked)} />
        Hay falso techo registrable
      </label>
      <p className="text-sm text-itrec-ink-soft">
        Alternativas calculadas con la geometría de la habitación. Compara y elige: ninguna se dibuja hasta que pulses «Usar esta». Inspecciona la pared antes de rozar.
      </p>
      <ol className="flex flex-col gap-3">
        {options.map((o) => {
          const wins = (Object.keys(CRITERIA) as Criterion[]).filter((c) => best[c] === o.id);
          return (
            <li key={o.id} aria-label={`Alternativa: ${o.label}`} className={`flex flex-col gap-2 rounded-lg border p-3 ${o.blocked ? 'border-red-300 bg-red-50' : 'border-itrec-border'}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-itrec-ink">{o.label}</strong>
                {o.blocked && <span className="text-sm font-semibold text-red-700">No viable sin revisión</span>}
              </div>
              {wins.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Mejor en">
                  {wins.map((c) => (
                    <li key={c} className="rounded-full bg-itrec-electric/10 px-2.5 py-1 text-xs font-semibold text-itrec-electric-700">
                      {CRITERIA[c]}
                    </li>
                  ))}
                </ul>
              )}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt className="text-itrec-ink-soft">Canalización</dt>
                <dd>{cm(o.lengthMm)}</dd>
                <dt className="text-itrec-ink-soft">Roza</dt>
                <dd>{cm(o.chaseMm)}</dd>
                {o.ceilingMm > 0 && (
                  <>
                    <dt className="text-itrec-ink-soft">Por techo</dt>
                    <dd>{cm(o.ceilingMm)}</dd>
                  </>
                )}
                {o.floorMm > 0 && (
                  <>
                    <dt className="text-itrec-ink-soft">Por suelo</dt>
                    <dd>{cm(o.floorMm)}</dd>
                  </>
                )}
                <dt className="text-itrec-ink-soft">Curvas</dt>
                <dd>{o.bends}</dd>
                <dt className="text-itrec-ink-soft">Paredes</dt>
                <dd>{o.walls.map((id) => layout.walls.find((w) => w.id === id)?.label ?? '?').join(', ') || '—'}</dd>
                <dt className="text-itrec-ink-soft">Accesible después</dt>
                <dd>{Math.round(o.accessibility * 100)} %</dd>
              </dl>
              <Warnings warnings={o.warnings} />
              <Button variant="secondary" disabled={o.blocked || !target} onClick={() => target && onUse(o, channel, target.id)}>
                Usar esta
              </Button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
