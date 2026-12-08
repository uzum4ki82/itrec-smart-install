import { useState, type ChangeEvent, type FormEvent } from 'react';
import { CSV_TEMPLATE, MATERIAL_CATEGORIES, MATERIAL_UNITS, parseMaterialsCsv, type MaterialCategory, type MaterialUnit } from '@/domain/catalog/catalog';
import { formatCents, marginPct } from '@/domain/units/money';
import { useData } from '@/data/DataProvider';
import type { MaterialRow, SupplierRow } from '@/data/model';
import { createMaterial, createSupplier, importMaterials, updateMaterial, updateSupplier } from '@/data/repositories/catalog';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { centsText, numberParsers, numberText } from '@/features/shared/numberParsers';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { TextField } from '@/ui/TextField';

const CATEGORY_OPTIONS = (Object.keys(MATERIAL_CATEGORIES) as MaterialCategory[]).map((value) => ({ value, label: MATERIAL_CATEGORIES[value] }));
const UNIT_OPTIONS = (Object.keys(MATERIAL_UNITS) as MaterialUnit[]).map((value) => ({ value, label: MATERIAL_UNITS[value] }));

/** Catálogo de materiales y proveedores de ITREC. Empieza vacío: los precios los pone ITREC. */
export function CatalogScreen() {
  const { db } = useData();
  const data = useLiveQuery(async () => ({ materials: await db.materials.orderBy('code').toArray(), suppliers: await db.suppliers.orderBy('name').toArray() }), [db]);
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  if (!data) return <LoadingRows />;
  const q = query.trim().toLowerCase();
  const list = data.materials.filter((m) => (showArchived ? !m.active : m.active) && (!q || `${m.code} ${m.description}`.toLowerCase().includes(q)));

  return (
    <Page title="Materiales" subtitle="Catálogo editable con tus precios">
      <NewMaterial />
      <ImportCsv />
      <Card title={`Catálogo (${data.materials.filter((m) => m.active).length})`}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <TextField label="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1" />
          <Button variant="ghost" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Ver activos' : 'Ver archivados'}
          </Button>
        </div>
        {data.materials.length === 0 ? (
          <EmptyState title="El catálogo está vacío">Añade materiales uno a uno o importa un CSV. La aplicación no incluye precios de ejemplo.</EmptyState>
        ) : list.length === 0 ? (
          <p className="text-sm text-itrec-ink-soft">Ningún material coincide.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Lista de materiales">
            {list.map((m) => (
              <MaterialItem key={m.id} material={m} suppliers={data.suppliers} />
            ))}
          </ul>
        )}
      </Card>
      <Suppliers suppliers={data.suppliers} />
    </Page>
  );
}

function NewMaterial() {
  const ctx = useData();
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MaterialCategory>('conductor');
  const [unit, setUnit] = useState<MaterialUnit>('m');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createMaterial(ctx, { code, description, category, unit, purchasePriceCents: null, salePriceCents: null, wastePct: 0, commercialUnitQty: 1 });
      setCode('');
      setDescription('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo añadir el material.');
    }
  }
  return (
    <Card title="Añadir material">
      <form noValidate onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <TextField label="Código" value={code} onChange={(e) => setCode(e.target.value)} />
        <TextField label="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
        <SelectField label="Categoría" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
        <SelectField label="Unidad" value={unit} options={UNIT_OPTIONS} onChange={setUnit} />
        <div className="sm:col-span-2">
          <Button type="submit">Añadir material</Button>
        </div>
      </form>
      <p className="mt-2 text-sm text-itrec-ink-soft">Después escribe sus precios en la lista. Sin precio de venta, el material no puede usarse en un presupuesto emitido.</p>
      {error && <Alert tone="error">{error}</Alert>}
    </Card>
  );
}

function ImportCsv() {
  const ctx = useData();
  const [report, setReport] = useState<{ tone: 'success' | 'warning' | 'error'; text: string; details: string[] } | null>(null);
  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const parsed = parseMaterialsCsv(await file.text());
    try {
      const r = parsed.rows.length ? await importMaterials(ctx, parsed.rows) : { created: 0, updated: 0 };
      const details = parsed.errors.map((x) => `Línea ${x.line}: ${x.message}`);
      setReport({
        tone: parsed.errors.length ? (parsed.rows.length ? 'warning' : 'error') : 'success',
        text: `${r.created} materiales nuevos y ${r.updated} actualizados.${parsed.errors.length ? ` ${parsed.errors.length} líneas no se importaron.` : ''}`,
        details,
      });
    } catch (cause) {
      setReport({ tone: 'error', text: cause instanceof Error ? cause.message : 'No se pudo importar.', details: [] });
    }
  }
  return (
    <Card title="Importar CSV">
      <p className="text-sm text-itrec-ink-soft">
        Cabecera: <code className="break-all">{CSV_TEMPLATE}</code>. Separador «;» o «,». Importes en euros (12,50). Los códigos existentes se actualizan.
      </p>
      <label className="mt-3 inline-flex min-h-12 cursor-pointer items-center rounded-lg border border-itrec-border px-5 font-semibold text-itrec-electric-700">
        Elegir archivo CSV
        <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" aria-label="Importar CSV de materiales" onChange={(e) => void onFile(e)} />
      </label>
      {report && (
        <div className="mt-3 flex flex-col gap-2">
          <Alert tone={report.tone}>{report.text}</Alert>
          {report.details.length > 0 && (
            <ul className="text-sm text-itrec-ink-soft" aria-label="Errores de importación">
              {report.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function MaterialItem({ material: m, suppliers }: { readonly material: MaterialRow; readonly suppliers: readonly SupplierRow[] }) {
  const ctx = useData();
  const save = (patch: Partial<MaterialRow>) => updateMaterial(ctx, m.id, patch);
  const margin = marginPct(m.purchase_price_cents, m.sale_price_cents);
  return (
    <li aria-label={`Material ${m.code}`} className="flex flex-col gap-3 rounded-lg border border-itrec-border p-4">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <AutoSaveField label="Código" text={m.code} parse={parsers.requiredText('Escribe un código.')} onSave={(code) => save({ code })} />
        <AutoSaveField label="Descripción" text={m.description} parse={parsers.requiredText('Escribe la descripción.')} onSave={(description) => save({ description })} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SelectField label="Categoría" value={m.category} options={CATEGORY_OPTIONS} onChange={(category) => void save({ category })} />
        <SelectField label="Unidad" value={m.unit as MaterialUnit} options={UNIT_OPTIONS} onChange={(unit) => void save({ unit })} />
        <AutoSaveField label="Precio de compra (€)" inputMode="decimal" text={centsText(m.purchase_price_cents)} parse={numberParsers.optionalEuros} onSave={(purchase_price_cents) => save({ purchase_price_cents })} />
        <AutoSaveField label="Precio de venta (€)" inputMode="decimal" text={centsText(m.sale_price_cents)} parse={numberParsers.optionalEuros} onSave={(sale_price_cents) => save({ sale_price_cents })} />
        <AutoSaveField label="Desperdicio (%)" inputMode="decimal" text={numberText(m.waste_pct)} parse={numberParsers.percent} onSave={(waste_pct) => save({ waste_pct })} />
        <AutoSaveField
          label={m.unit === 'rollo' || m.unit === 'caja' ? 'Contenido por envase' : 'Múltiplo de venta'}
          inputMode="decimal"
          text={numberText(m.commercial_unit_qty)}
          parse={numberParsers.positiveQuantity}
          onSave={(commercial_unit_qty) => save({ commercial_unit_qty })}
        />
        <SelectField
          label="Proveedor"
          value={m.supplier_id ?? ''}
          options={[{ value: '', label: 'Sin proveedor' }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]}
          onChange={(v) => void save({ supplier_id: v || null })}
        />
        <div className="flex flex-col justify-end gap-1 text-sm">
          <span className="text-itrec-ink-soft">Margen sobre venta</span>
          <strong data-testid="margin">{margin === null ? '—' : `${numberText(margin)} %`}</strong>
          <span className="text-itrec-ink-soft">Venta: {formatCents(m.sale_price_cents)}</span>
        </div>
      </div>
      <div>
        <Button variant="ghost" onClick={() => void save({ active: !m.active })}>
          {m.active ? 'Archivar material' : 'Recuperar material'}
        </Button>
      </div>
    </li>
  );
}

function Suppliers({ suppliers }: { readonly suppliers: readonly SupplierRow[] }) {
  const ctx = useData();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createSupplier(ctx, name);
      setName('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo añadir el proveedor.');
    }
  }
  return (
    <Card title="Proveedores">
      <form noValidate onSubmit={add} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField label="Nombre del proveedor" value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
        <Button type="submit" variant="secondary">
          Añadir proveedor
        </Button>
      </form>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="mt-3 flex flex-col gap-3" aria-label="Lista de proveedores">
        {suppliers.map((s) => (
          <li key={s.id} className="grid gap-3 rounded-lg border border-itrec-border p-4 sm:grid-cols-3">
            <AutoSaveField label="Nombre" text={s.name} parse={parsers.requiredText('Escribe el nombre.')} onSave={(v) => updateSupplier(ctx, s.id, { name: v })} />
            <AutoSaveField label="Teléfono" inputMode="tel" text={s.phone ?? ''} parse={parsers.optionalText} onSave={(v) => updateSupplier(ctx, s.id, { phone: v })} />
            <AutoSaveField label="Correo" inputMode="email" text={s.email ?? ''} parse={parsers.optionalEmail} onSave={(v) => updateSupplier(ctx, s.id, { email: v })} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
