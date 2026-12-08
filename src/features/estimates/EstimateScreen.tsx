import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { MATERIAL_CATEGORIES, type MaterialCategory } from '@/domain/catalog/catalog';
import { computeTakeoff } from '@/domain/quantities/takeoff';
import { formatCents } from '@/domain/units/money';
import { useData } from '@/data/DataProvider';
import type { EstimateItemRow, EstimateRow, MaterialRow } from '@/data/model';
import {
  addManualItem,
  deleteItem,
  estimateTotals,
  issueEstimate,
  issueProblems,
  itemSource,
  newRevision,
  refreshFromTakeoff,
  setEstimateOutcome,
  setItemMaterial,
  updateEstimate,
  updateItem,
} from '@/data/repositories/estimates';
import { loadTakeoffData } from '@/data/repositories/quantities';
import { useLiveQuery } from '@/data/useLiveQuery';
import { useOnlineStatus } from '@/lib/useOnlineStatus';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { centsText, numberParsers, numberText } from '@/features/shared/numberParsers';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { StatusBadge } from './labels';
import { download, generateEstimatePdf } from '@/features/documents/generate';

export function EstimateScreen() {
  const { projectId = '', estimateId = '' } = useParams();
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const [project, estimate] = await Promise.all([db.projects.get(projectId), db.estimates.get(estimateId)]);
    const [items, materials, rooms] = await Promise.all([
      db.estimate_items.where('estimate_id').equals(estimateId).sortBy('position'),
      db.materials.orderBy('code').toArray(),
      db.rooms.where('project_id').equals(projectId).toArray(),
    ]);
    return { project: project ?? null, estimate: estimate ?? null, items, materials, rooms };
  }, [db, projectId, estimateId]);

  if (data === undefined) return <LoadingRows />;
  if (!data.project || !data.estimate) {
    return (
      <Page title="Presupuesto no encontrado" back={{ to: `/proyectos/${projectId}`, label: 'Proyecto' }}>
        <EmptyState title="Este presupuesto no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  return (
    <Estimate
      key={data.estimate.id}
      projectId={projectId}
      projectTitle={data.project.title}
      estimate={data.estimate}
      items={data.items}
      materials={data.materials}
      roomNames={new Map(data.rooms.map((r) => [r.id, r.name]))}
    />
  );
}

interface Props {
  readonly projectId: string;
  readonly projectTitle: string;
  readonly estimate: EstimateRow;
  readonly items: readonly EstimateItemRow[];
  readonly materials: readonly MaterialRow[];
  readonly roomNames: ReadonlyMap<string, string>;
}

function Estimate({ projectId, projectTitle, estimate: e, items, materials, roomNames }: Props) {
  const ctx = useData();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const draft = e.status === 'draft';
  const totals = estimateTotals(e, items);
  const problems = draft ? issueProblems(e, items) : [];

  async function act(fn: () => Promise<unknown>) {
    setMessage(null);
    setBusy(true);
    try {
      const text = await fn();
      if (typeof text === 'string') setMessage({ tone: 'success', text });
    } catch (cause) {
      setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'No se pudo completar.' });
    } finally {
      setBusy(false);
    }
  }
  const save = (patch: Partial<EstimateRow>) => updateEstimate(ctx, e.id, patch);

  return (
    <Page
      title={`Presupuesto ${e.number}`}
      subtitle={
        <span className="flex items-center gap-2">
          Revisión {e.revision} · <StatusBadge status={e.status} />
        </span>
      }
      back={{ to: `/proyectos/${projectId}`, label: projectTitle }}
      actions={
        <Button
          variant="secondary"
          loading={busy}
          onClick={() =>
            void act(async () => {
              const pdf = await generateEstimatePdf(ctx, e.id);
              await download(pdf);
              return `Descargado: ${pdf.filename}`;
            })
          }
        >
          Descargar PDF
        </Button>
      }
    >
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {!draft && (
        <Alert>
          Emitido el {e.issue_date ?? '—'} con una versión fija del diseño. No se puede modificar: para cambiarlo crea una revisión nueva.
        </Alert>
      )}

      <Card
        title={`Partidas (${items.length})`}
        actions={
          draft ? (
            <Button
              variant="ghost"
              loading={busy}
              onClick={() =>
                void act(async () => {
                  const r = await refreshFromTakeoff(ctx, e.id, computeTakeoff(await loadTakeoffData(ctx.db, projectId)));
                  return `Mediciones aplicadas: ${r.updated} actualizadas, ${r.added} nuevas y ${r.removed} quitadas.`;
                })
              }
            >
              Actualizar con las mediciones
            </Button>
          ) : undefined
        }
      >
        {materials.length === 0 && draft && (
          <p className="mb-3 text-sm text-itrec-ink-soft">
            El catálogo está vacío: <Link to="/materiales" className="font-semibold text-itrec-electric-700">añade tus materiales y precios</Link> o escribe el precio en cada partida.
          </p>
        )}
        <ol className="flex flex-col gap-3" aria-label="Partidas">
          {items.map((item, i) => (
            <ItemRow key={item.id} item={item} total={totals.lineTotals[i] ?? 0} materials={materials} draft={draft} roomNames={roomNames} projectId={projectId} />
          ))}
        </ol>
        {draft && (
          <div className="mt-3">
            <Button variant="secondary" onClick={() => void act(() => addManualItem(ctx, e.id))}>
              Añadir partida
            </Button>
          </div>
        )}
      </Card>

      <Card title="Mano de obra, desplazamientos y condiciones">
        {draft ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <AutoSaveField label="Mano de obra (€)" inputMode="decimal" text={centsText(e.labour_cents)} parse={numberParsers.euros} onSave={(labour_cents) => save({ labour_cents })} />
            <AutoSaveField label="Desplazamientos (€)" inputMode="decimal" text={centsText(e.travel_cents)} parse={numberParsers.euros} onSave={(travel_cents) => save({ travel_cents })} />
            <AutoSaveField label="Gastos adicionales (€)" inputMode="decimal" text={centsText(e.extras_cents)} parse={numberParsers.euros} onSave={(extras_cents) => save({ extras_cents })} />
            <AutoSaveField label="Descuento general (%)" inputMode="decimal" text={numberText(e.discount_pct)} parse={numberParsers.percent} onSave={(discount_pct) => save({ discount_pct })} />
            <AutoSaveField label="IVA (%)" inputMode="decimal" text={numberText(e.vat_rate)} parse={numberParsers.percent} onSave={(vat_rate) => save({ vat_rate })} />
            <AutoSaveField
              label="Válido hasta (AAAA-MM-DD)"
              text={e.valid_until ?? ''}
              parse={(t) => (t.trim() === '' ? { ok: true, value: null } : /^\d{4}-\d{2}-\d{2}$/.test(t.trim()) && !Number.isNaN(Date.parse(t.trim())) ? { ok: true, value: t.trim() } : { ok: false, message: 'Usa el formato 2026-12-31.' })}
              onSave={(valid_until) => save({ valid_until })}
            />
            <AutoSaveField className="sm:col-span-3" multiline label="Condiciones comerciales" text={e.terms ?? ''} parse={parsers.optionalText} onSave={(terms) => save({ terms })} />
            <AutoSaveField className="sm:col-span-3" multiline label="Observaciones" text={e.notes ?? ''} parse={parsers.optionalText} onSave={(notes) => save({ notes })} />
          </div>
        ) : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-itrec-ink-soft">Válido hasta</dt>
            <dd>{e.valid_until ?? '—'}</dd>
            <dt className="text-itrec-ink-soft">Condiciones</dt>
            <dd className="whitespace-pre-line">{e.terms ?? '—'}</dd>
            <dt className="text-itrec-ink-soft">Observaciones</dt>
            <dd className="whitespace-pre-line">{e.notes ?? '—'}</dd>
          </dl>
        )}
      </Card>

      <Card title="Totales">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-base" aria-label="Totales">
          <dt>Materiales y partidas</dt>
          <dd className="text-right">{formatCents(totals.materialsCents)}</dd>
          <dt>Mano de obra</dt>
          <dd className="text-right">{formatCents(e.labour_cents)}</dd>
          <dt>Desplazamientos</dt>
          <dd className="text-right">{formatCents(e.travel_cents)}</dd>
          <dt>Gastos adicionales</dt>
          <dd className="text-right">{formatCents(e.extras_cents)}</dd>
          <dt className="font-semibold">Subtotal</dt>
          <dd className="text-right font-semibold">{formatCents(totals.subtotalCents)}</dd>
          {totals.discountCents > 0 && (
            <>
              <dt>Descuento ({numberText(e.discount_pct)} %)</dt>
              <dd className="text-right">−{formatCents(totals.discountCents)}</dd>
            </>
          )}
          <dt className="font-semibold">Base imponible</dt>
          <dd className="text-right font-semibold" data-testid="taxable-base">
            {formatCents(totals.taxableBaseCents)}
          </dd>
          <dt>IVA ({numberText(e.vat_rate)} %)</dt>
          <dd className="text-right" data-testid="vat">
            {formatCents(totals.vatCents)}
          </dd>
          <dt className="text-lg font-bold text-itrec-navy">Total</dt>
          <dd className="text-right text-lg font-bold text-itrec-navy" data-testid="total">
            {formatCents(totals.totalCents)}
          </dd>
        </dl>
      </Card>

      <Card title="Estado">
        {draft && problems.length > 0 && (
          <ul className="mb-3 flex flex-col gap-2" aria-label="Antes de emitir">
            {problems.map((p) => (
              <li key={p}>
                <Alert tone="warning">{p}</Alert>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          {draft && (
            <Button
              loading={busy}
              disabled={!online || problems.length > 0}
              onClick={() =>
                void act(async () => {
                  const r = await issueEstimate(ctx, { engine: ctx.engine, remote: ctx.remote }, e.id);
                  if (!r.ok) throw new Error(r.message);
                  return 'Presupuesto emitido. Se ha guardado una versión fija del diseño.';
                })
              }
            >
              Emitir presupuesto
            </Button>
          )}
          {e.status === 'issued' && (
            <>
              <Button variant="secondary" onClick={() => void act(async () => (await setEstimateOutcome(ctx, e.id, 'accepted'), 'Marcado como aceptado por el cliente.'))}>
                Aceptado por el cliente
              </Button>
              <Button variant="ghost" onClick={() => void act(async () => (await setEstimateOutcome(ctx, e.id, 'rejected'), 'Marcado como rechazado.'))}>
                Rechazado
              </Button>
            </>
          )}
          {!draft && (
            <Button
              variant="secondary"
              onClick={() =>
                void act(async () => {
                  const rev = await newRevision(ctx, e.id);
                  await navigate(`/proyectos/${projectId}/presupuestos/${rev.id}`);
                })
              }
            >
              Crear revisión
            </Button>
          )}
        </div>
        {draft && !online && <p className="mt-2 text-sm text-itrec-ink-soft">Para emitir necesitas conexión: se guarda una versión del diseño en el servidor.</p>}
      </Card>
    </Page>
  );
}

function ItemRow({
  item,
  total,
  materials,
  draft,
  roomNames,
  projectId,
}: {
  readonly item: EstimateItemRow;
  readonly total: number;
  readonly materials: readonly MaterialRow[];
  readonly draft: boolean;
  readonly roomNames: ReadonlyMap<string, string>;
  readonly projectId: string;
}) {
  const ctx = useData();
  const [error, setError] = useState<string | null>(null);
  const src = itemSource(item);
  const run = (p: Promise<void>) => p.catch((c: unknown) => setError(c instanceof Error ? c.message : 'No se pudo guardar.'));
  const save = (patch: Parameters<typeof updateItem>[2]) => updateItem(ctx, item.id, patch);
  const byCategory = (Object.keys(MATERIAL_CATEGORIES) as MaterialCategory[])
    .map((c) => [c, materials.filter((m) => m.category === c && (m.active || m.id === item.material_id))] as const)
    .filter(([, list]) => list.length > 0);

  return (
    <li aria-label={`Partida: ${item.description}`} className="flex flex-col gap-3 rounded-lg border border-itrec-border p-4">
      {draft ? (
        <>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-itrec-ink">
            Material del catálogo
            <select
              value={item.material_id ?? ''}
              onChange={(ev) => void run(setItemMaterial(ctx, item.id, ev.target.value || null))}
              className="min-h-12 rounded-lg border border-itrec-border bg-itrec-surface px-4 text-base font-normal"
            >
              <option value="">Sin material (precio a mano)</option>
              {byCategory.map(([c, list]) => (
                <optgroup key={c} label={MATERIAL_CATEGORIES[c]}>
                  {list.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.description}
                      {m.sale_price_cents === null ? ' (sin precio)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AutoSaveField className="col-span-2" label="Descripción" text={item.description} parse={parsers.requiredText('Escribe la descripción.')} onSave={(description) => save({ description })} />
            <AutoSaveField label={`Cantidad (${item.unit})`} inputMode="decimal" text={numberText(item.qty_purchase)} parse={numberParsers.quantity} onSave={(qty_purchase) => save({ qty_purchase })} />
            <AutoSaveField label="Precio unitario (€)" inputMode="decimal" text={centsText(item.unit_price_cents)} parse={numberParsers.euros} onSave={(unit_price_cents) => save({ unit_price_cents })} />
            <AutoSaveField label="Descuento (%)" inputMode="decimal" text={numberText(item.discount_pct)} parse={numberParsers.percent} onSave={(discount_pct) => save({ discount_pct })} />
          </div>
        </>
      ) : (
        <p className="font-semibold">
          {item.description} · {numberText(item.qty_purchase)} {item.unit} × {formatCents(item.unit_price_cents)}
          {item.discount_pct > 0 && ` (−${numberText(item.discount_pct)} %)`}
        </p>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-itrec-ink-soft">{src ? `Medido: ${numberText(src.installed)} ${src.unit} instalados` : 'Partida añadida a mano'}</span>
        <strong className="text-base" data-testid="line-total">
          {formatCents(total)}
        </strong>
      </div>
      {src && src.sources.length > 0 && (
        <details className="text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-semibold text-itrec-electric-700">Origen ({src.sources.length})</summary>
          <ul className="flex flex-col gap-1 pl-4">
            {src.sources.map((s) => (
              <li key={s.kind + s.id}>
                <Link to={`/proyectos/${projectId}/habitaciones/${s.roomId}/editor`} className="text-itrec-electric-700 hover:underline">
                  {roomNames.get(s.roomId) ?? 'Habitación'} · {s.kind === 'route' ? 'recorrido' : 'elemento'}
                </Link>{' '}
                · {numberText(s.amount)} {src.unit}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {draft && (
        <div>
          <Button variant="ghost" onClick={() => void run(deleteItem(ctx, item.id))}>
            Quitar partida
          </Button>
        </div>
      )}
    </li>
  );
}
