import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useData } from '@/data/DataProvider';
import type { InstallationType, ProjectRow, ProjectStatus } from '@/data/model';
import { setProjectArchived, updateProject } from '@/data/repositories/projects';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { INSTALLATION_TYPES, PROJECT_STATUS } from './labels';
import { RoomsSection } from '@/features/rooms/RoomsSection';
import { VersionsSection } from './VersionsSection';
import { CircuitsSection } from '@/features/editor/CircuitsSection';
import { EstimatesSection } from '@/features/estimates/EstimatesSection';
import { DocumentsSection } from '@/features/documents/DocumentsSection';

export function ProjectDetailScreen() {
  const { projectId = '' } = useParams();
  const { db } = useData();
  const project = useLiveQuery(async () => (await db.projects.get(projectId)) ?? null, [db, projectId]);

  if (project === undefined) return <LoadingRows />;
  if (project === null) {
    return (
      <Page title="Proyecto no encontrado" back={{ to: '/proyectos', label: 'Proyectos' }}>
        <EmptyState title="Este proyecto no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  return <ProjectDetail project={project} />;
}

function ProjectDetail({ project }: { readonly project: ProjectRow }) {
  const ctx = useData();
  const [codeError, setCodeError] = useState<string | null>(null);
  const clients = useLiveQuery(() => ctx.db.clients.orderBy('name').toArray(), [ctx.db]);
  const save = (patch: Partial<ProjectRow>) => updateProject(ctx, project.id, patch);

  const clientOptions = [
    { value: '', label: 'Sin cliente' },
    ...(clients ?? []).filter((c) => !c.archived_at || c.id === project.client_id).map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <Page
      title={project.title}
      subtitle={<span className="font-medium">{project.code}</span>}
      back={{ to: '/proyectos', label: 'Proyectos' }}
      actions={
        <Button variant="secondary" onClick={() => void setProjectArchived(ctx, project.id, !project.archived_at)}>
          {project.archived_at ? 'Recuperar proyecto' : 'Archivar proyecto'}
        </Button>
      }
    >
      {project.archived_at && <Alert>Proyecto archivado. Sigue disponible en Proyectos → Ver archivados.</Alert>}

      <Card title="Datos del proyecto">
        <div className="grid gap-4 sm:grid-cols-2">
          <AutoSaveField label="Título" text={project.title} parse={parsers.requiredText('Escribe un título para el proyecto.')} onSave={(title) => save({ title })} className="sm:col-span-2" />
          <SelectField<ProjectStatus> label="Estado" value={project.status} options={PROJECT_STATUS} onChange={(status) => void save({ status })} />
          <SelectField<InstallationType> label="Tipo de instalación" value={project.installation_type} options={INSTALLATION_TYPES} onChange={(installation_type) => void save({ installation_type })} />
          <div className="flex flex-col gap-1">
            <SelectField label="Cliente" value={project.client_id ?? ''} options={clientOptions} onChange={(id) => void save({ client_id: id || null })} />
            {project.client_id && (
              <Link to={`/clientes/${project.client_id}`} className="inline-flex min-h-12 w-fit items-center text-sm font-semibold text-itrec-electric-700 hover:underline">
                Ver ficha del cliente
              </Link>
            )}
          </div>
          <AutoSaveField label="Dirección de la obra" text={project.site_address ?? ''} parse={parsers.optionalText} onSave={(site_address) => save({ site_address })} />
          <AutoSaveField
            label="Código"
            text={project.code}
            parse={parsers.requiredText('El código no puede quedar vacío.')}
            onSave={async (code) => {
              setCodeError(null);
              const clash = await ctx.db.projects.where('code').equals(code).filter((p) => p.id !== project.id).count();
              if (clash > 0) {
                setCodeError('Ya tienes otro proyecto con ese código; se mantiene el anterior.');
                return;
              }
              await save({ code });
            }}
          />
          <AutoSaveField label="Observaciones" multiline text={project.notes ?? ''} parse={parsers.optionalText} onSave={(notes) => save({ notes })} className="sm:col-span-2" />
        </div>
        {codeError && (
          <div className="mt-3">
            <Alert tone="error">{codeError}</Alert>
          </div>
        )}
        <p className="mt-3 text-sm text-itrec-ink-soft">Los cambios se guardan solos en este dispositivo y se envían al servidor cuando hay conexión.</p>
      </Card>

      <RoomsSection projectId={project.id} />
      <CircuitsSection projectId={project.id} />
      <Card title="Mediciones">
        <p className="mb-3 text-sm text-itrec-ink-soft">Rozas, tubos, cable por circuito y sección, cajas y mecanismos de todo el proyecto, calculados con lo aceptado.</p>
        <Link to={`/proyectos/${project.id}/mediciones`} className="inline-flex min-h-12 items-center font-semibold text-itrec-electric-700 hover:underline">
          Ver mediciones
        </Link>
      </Card>
      <EstimatesSection projectId={project.id} />
      <DocumentsSection projectId={project.id} />
      <VersionsSection projectId={project.id} />
    </Page>
  );
}
