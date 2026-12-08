import { useState } from 'react';
import { useData } from '@/data/DataProvider';
import type { CircuitRow } from '@/data/model';
import { createCircuit, deleteCircuit, updateCircuit } from '@/data/repositories/installation';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { ConfirmAction } from '@/ui/ConfirmAction';
import { Card } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';

/**
 * Secciones comerciales habituales de conductor (mm²). Elegir una no comprueba nada:
 * el dimensionamiento (intensidad admisible, caída de tensión, protección) llega en fases posteriores.
 */
const SECTIONS = [
  { value: '', label: 'Sin indicar' },
  ...['1.5', '2.5', '4', '6', '10', '16', '25'].map((v) => ({ value: v, label: `${v.replace('.', ',')} mm²` })),
];

/** Circuitos del proyecto: agrupan elementos y recorridos para el cálculo de conductores. */
export function CircuitsSection({ projectId }: { readonly projectId: string }) {
  const ctx = useData();
  const circuits = useLiveQuery(() => ctx.db.circuits.where('project_id').equals(projectId).sortBy('code'), [ctx.db, projectId]);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setError(null);
    try {
      await createCircuit(ctx, { projectId });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear el circuito.');
    }
  }

  return (
    <Card
      title="Circuitos"
      actions={
        <Button variant="secondary" onClick={() => void add()}>
          Añadir circuito
        </Button>
      }
    >
      <p className="mb-4 text-sm text-itrec-ink-soft">
        Asigna cada elemento y recorrido a un circuito. La sección es la que elijas: la aplicación aún no comprueba intensidades ni caídas de tensión.
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      {circuits && circuits.length === 0 && <p className="text-sm text-itrec-ink-soft">Este proyecto no tiene circuitos.</p>}
      <ul className="flex flex-col gap-3" aria-label="Lista de circuitos">
        {circuits?.map((c) => <CircuitItem key={c.id} circuit={c} siblings={circuits} />)}
      </ul>
    </Card>
  );
}

function CircuitItem({ circuit, siblings }: { readonly circuit: CircuitRow; readonly siblings: readonly CircuitRow[] }) {
  const ctx = useData();
  const save = (patch: Partial<CircuitRow>) => updateCircuit(ctx, circuit.id, patch);
  return (
    <li className="grid gap-3 rounded-lg border border-itrec-border p-4 sm:grid-cols-[8rem_1fr_12rem]" aria-label={`Circuito ${circuit.code}`}>
      <AutoSaveField
        label="Código"
        text={circuit.code}
        parse={(t) => {
          const code = t.trim();
          if (!code) return { ok: false, message: 'Escribe un código.' };
          if (siblings.some((s) => s.id !== circuit.id && s.code.toUpperCase() === code.toUpperCase())) return { ok: false, message: 'Ya existe.' };
          return { ok: true, value: code };
        }}
        onSave={(code) => save({ code })}
      />
      <AutoSaveField label="Descripción" text={circuit.description ?? ''} parse={parsers.optionalText} onSave={(description) => save({ description })} />
      <SelectField
        label="Sección"
        value={circuit.conductor_section_mm2 === null ? '' : String(circuit.conductor_section_mm2)}
        options={SECTIONS}
        onChange={(v) => void save({ conductor_section_mm2: v ? Number(v) : null })}
      />
      <div className="sm:col-span-3">
        <ConfirmAction
          label="Eliminar circuito"
          question={`¿Eliminar el circuito ${circuit.code}? Sus elementos y recorridos quedarán sin circuito.`}
          confirmLabel={`Eliminar ${circuit.code}`}
          onConfirm={() => deleteCircuit(ctx, circuit.id)}
        />
      </div>
    </li>
  );
}
