import { useState } from 'react';
import { useData } from '@/data/DataProvider';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { DocumentsSection } from './DocumentsSection';

/** Documentos de cualquier proyecto activo, sin tener que entrar en su ficha. */
export function DocumentsScreen() {
  const { db } = useData();
  const projects = useLiveQuery(async () => (await db.projects.toArray()).filter((p) => !p.archived_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [db]);
  const [chosen, setChosen] = useState<string | null>(null);
  if (!projects) return <LoadingRows />;
  const projectId = chosen ?? projects[0]?.id ?? null;
  return (
    <Page title="Documentos" subtitle="Informe, planos, mediciones, materiales y presupuestos en PDF">
      {projects.length === 0 || !projectId ? (
        <EmptyState title="Todavía no hay proyectos">Crea un proyecto para generar sus documentos.</EmptyState>
      ) : (
        <>
          <Card>
            <SelectField<string> label="Proyecto" value={projectId} options={projects.map((p) => ({ value: p.id, label: [p.code, p.title].filter(Boolean).join(' · ') }))} onChange={setChosen} />
            <p className="mt-2 text-sm text-itrec-ink-soft">El PDF de cada presupuesto se descarga desde el propio presupuesto.</p>
          </Card>
          <DocumentsSection key={projectId} projectId={projectId} />
        </>
      )}
    </Page>
  );
}
