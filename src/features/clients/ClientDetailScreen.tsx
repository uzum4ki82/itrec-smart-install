import { Link, useParams } from 'react-router';
import { useData } from '@/data/DataProvider';
import { setClientArchived, updateClient } from '@/data/repositories/clients';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { labelOf, PROJECT_STATUS } from '@/features/projects/labels';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';

export function ClientDetailScreen() {
  const { clientId = '' } = useParams();
  const ctx = useData();
  const client = useLiveQuery(async () => (await ctx.db.clients.get(clientId)) ?? null, [ctx.db, clientId]);
  const projects = useLiveQuery(() => ctx.db.projects.where('client_id').equals(clientId).toArray(), [ctx.db, clientId]);

  if (client === undefined) return <LoadingRows />;
  if (client === null) {
    return (
      <Page title="Cliente no encontrado" back={{ to: '/clientes', label: 'Clientes' }}>
        <EmptyState title="Este cliente no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }

  const save = (key: 'name' | 'phone' | 'email' | 'nif' | 'address' | 'notes') => (value: string | null) => updateClient(ctx, client.id, { [key]: value });

  return (
    <Page
      title={client.name}
      back={{ to: '/clientes', label: 'Clientes' }}
      actions={
        <>
          <Link to={`/proyectos/nuevo?cliente=${client.id}`} className="inline-flex min-h-12 items-center rounded-lg bg-itrec-electric-700 px-5 font-semibold text-white hover:bg-itrec-navy-600">
            Nuevo proyecto
          </Link>
          <Button variant="secondary" onClick={() => void setClientArchived(ctx, client.id, !client.archived_at)}>
            {client.archived_at ? 'Recuperar cliente' : 'Archivar cliente'}
          </Button>
        </>
      }
    >
      {client.archived_at && <Alert>Cliente archivado. No aparece en la lista principal ni al crear proyectos.</Alert>}
      <Card title="Datos del cliente">
        <div className="grid gap-4 sm:grid-cols-2">
          <AutoSaveField label="Nombre o razón social" text={client.name} parse={parsers.requiredText('Escribe el nombre del cliente.')} onSave={save('name')} className="sm:col-span-2" />
          <AutoSaveField label="Teléfono" inputMode="tel" text={client.phone ?? ''} parse={parsers.optionalText} onSave={save('phone')} />
          <AutoSaveField label="Correo electrónico" inputMode="email" text={client.email ?? ''} parse={parsers.optionalEmail} onSave={save('email')} />
          <AutoSaveField label="NIF/CIF" text={client.nif ?? ''} parse={parsers.optionalText} onSave={save('nif')} />
          <AutoSaveField label="Dirección" text={client.address ?? ''} parse={parsers.optionalText} onSave={save('address')} />
          <AutoSaveField label="Observaciones" multiline text={client.notes ?? ''} parse={parsers.optionalText} onSave={save('notes')} className="sm:col-span-2" />
        </div>
        <p className="mt-3 text-sm text-itrec-ink-soft">Los cambios se guardan solos al salir de cada campo.</p>
      </Card>

      <Card title="Proyectos del cliente">
        {projects === undefined ? (
          <LoadingRows />
        ) : projects.length === 0 ? (
          <p className="text-sm text-itrec-ink-soft">Este cliente todavía no tiene proyectos.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Link to={`/proyectos/${p.id}`} className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-2 hover:border-itrec-electric">
                  <span className="font-medium">
                    {p.code} · {p.title}
                  </span>
                  <span className="text-sm text-itrec-ink-soft">{labelOf(PROJECT_STATUS, p.status)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  );
}
