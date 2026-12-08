import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useData } from '@/data/DataProvider';
import { createClient } from '@/data/repositories/clients';
import { useLiveQuery } from '@/data/useLiveQuery';
import { fieldErrors, type FieldErrors } from '@/lib/forms';
import { Button } from '@/ui/Button';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { TextField } from '@/ui/TextField';
import { clientSchema, type ClientForm } from './clientSchema';

const EMPTY: ClientForm = { name: '', phone: '', email: '', nif: '', address: '' };

export function ClientsScreen() {
  const ctx = useData();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const clients = useLiveQuery(() => ctx.db.clients.orderBy('name').toArray(), [ctx.db]);
  const projectCounts = useLiveQuery(async () => {
    const counts = new Map<string, number>();
    for (const p of await ctx.db.projects.toArray()) if (p.client_id) counts.set(p.client_id, (counts.get(p.client_id) ?? 0) + 1);
    return counts;
  }, [ctx.db]);

  const q = query.trim().toLocaleLowerCase('es');
  const visible = (clients ?? []).filter(
    (c) => (showArchived ? c.archived_at : !c.archived_at) && (!q || [c.name, c.phone, c.email, c.nif].some((v) => v?.toLocaleLowerCase('es').includes(q))),
  );

  return (
    <Page
      title="Clientes"
      actions={
        !creating && (
          <Button onClick={() => setCreating(true)}>Nuevo cliente</Button>
        )
      }
    >
      {creating && (
        <NewClientForm
          onCancel={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            void navigate(`/clientes/${id}`);
          }}
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField label="Buscar cliente" type="search" value={query} onChange={(e) => setQuery(e.target.value)} hint="Nombre, teléfono, correo o NIF" className="flex-1" />
        <label className="flex min-h-12 items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-5" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Ver archivados
        </label>
      </div>

      {clients === undefined ? (
        <LoadingRows />
      ) : visible.length === 0 ? (
        <EmptyState
          title={q ? 'Ningún cliente coincide con la búsqueda' : showArchived ? 'No hay clientes archivados' : 'Todavía no hay clientes'}
          action={!q && !showArchived && !creating ? <Button onClick={() => setCreating(true)}>Nuevo cliente</Button> : undefined}
        >
          {q ? 'Prueba con otro nombre o borra la búsqueda.' : undefined}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Lista de clientes">
          {visible.map((c) => (
            <li key={c.id}>
              <Link to={`/clientes/${c.id}`} className="flex min-h-16 flex-col justify-center rounded-lg border border-itrec-border bg-itrec-surface px-4 py-3 hover:border-itrec-electric">
                <span className="font-semibold text-itrec-ink">{c.name}</span>
                <span className="text-sm text-itrec-ink-soft">
                  {[c.phone, c.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'} · {projectCounts?.get(c.id) ?? 0} proyectos
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function NewClientForm({ onCreated, onCancel }: { readonly onCreated: (id: string) => void; readonly onCancel: () => void }) {
  const ctx = useData();
  const [values, setValues] = useState<ClientForm>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<ClientForm>>({});
  const [busy, setBusy] = useState(false);

  const field = (key: keyof ClientForm) => ({
    value: values[key],
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    },
    onBlur: () => {
      const result = clientSchema.safeParse(values);
      const err = fieldErrors(result)[key];
      if (err && values[key] !== '') setErrors((er) => ({ ...er, [key]: err }));
    },
    error: errors[key],
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = clientSchema.safeParse(values);
    setErrors(fieldErrors(parsed));
    if (!parsed.success) return;
    setBusy(true);
    try {
      const client = await createClient(ctx, parsed.data);
      onCreated(client.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Nuevo cliente">
      <form noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nombre o razón social" autoComplete="off" autoFocus {...field('name')} className="sm:col-span-2" />
        <TextField label="Teléfono" type="tel" inputMode="tel" autoComplete="off" {...field('phone')} />
        <TextField label="Correo electrónico" type="email" inputMode="email" autoComplete="off" {...field('email')} />
        <TextField label="NIF/CIF" autoComplete="off" {...field('nif')} hint="Opcional" />
        <TextField label="Dirección" autoComplete="off" {...field('address')} hint="Opcional" />
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" loading={busy}>
            Crear cliente
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
