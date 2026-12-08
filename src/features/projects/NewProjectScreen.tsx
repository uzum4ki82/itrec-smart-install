import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useData } from '@/data/DataProvider';
import type { InstallationType } from '@/data/model';
import { createProject, suggestProjectCode } from '@/data/repositories/projects';
import { useLiveQuery } from '@/data/useLiveQuery';
import { NewClientForm } from '@/features/clients/ClientsScreen';
import { fieldErrors, type FieldErrors } from '@/lib/forms';
import { Button } from '@/ui/Button';
import { Card, Page } from '@/ui/Page';
import { SelectField } from '@/ui/SelectField';
import { TextField } from '@/ui/TextField';
import { INSTALLATION_TYPES } from './labels';
import { projectSchema, type ProjectForm } from './projectSchema';

const NO_CLIENT = '';

export function NewProjectScreen() {
  const ctx = useData();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [values, setValues] = useState<ProjectForm>({
    title: '',
    code: '',
    clientId: params.get('cliente') ?? NO_CLIENT,
    installationType: 'vivienda',
    siteAddress: '',
  });
  const [errors, setErrors] = useState<FieldErrors<ProjectForm>>({});
  const [busy, setBusy] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const clients = useLiveQuery(() => ctx.db.clients.orderBy('name').filter((c) => !c.archived_at).toArray(), [ctx.db]);

  useEffect(() => {
    let active = true;
    void suggestProjectCode(ctx).then((code) => {
      if (active) setValues((v) => (v.code ? v : { ...v, code }));
    });
    return () => {
      active = false;
    };
  }, [ctx]);

  const text = (key: 'title' | 'code' | 'siteAddress') => ({
    value: values[key],
    error: errors[key],
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    },
    onBlur: () => {
      if (values[key] === '') return;
      const err = fieldErrors(projectSchema.safeParse(values))[key];
      if (err) setErrors((er) => ({ ...er, [key]: err }));
    },
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = projectSchema.safeParse(values);
    setErrors(fieldErrors(parsed));
    if (!parsed.success) return;
    if ((await ctx.db.projects.where('code').equals(parsed.data.code).count()) > 0) {
      setErrors({ code: 'Ya tienes un proyecto con ese código.' });
      return;
    }
    setBusy(true);
    try {
      const project = await createProject(ctx, {
        title: parsed.data.title,
        code: parsed.data.code,
        clientId: parsed.data.clientId || null,
        installationType: parsed.data.installationType,
        siteAddress: parsed.data.siteAddress,
      });
      void navigate(`/proyectos/${project.id}`, { replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Nuevo proyecto" back={{ to: '/proyectos', label: 'Proyectos' }}>
      {newClient && (
        <NewClientForm
          onCancel={() => setNewClient(false)}
          onCreated={(id) => {
            setNewClient(false);
            setValues((v) => ({ ...v, clientId: id }));
          }}
        />
      )}
      <Card>
        <form noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <TextField label="Título" autoComplete="off" autoFocus hint="Por ejemplo: Reforma cocina y baño" {...text('title')} className="sm:col-span-2" />
          <div className="flex flex-col gap-2">
            <SelectField
              label="Cliente"
              value={values.clientId}
              onChange={(clientId) => setValues((v) => ({ ...v, clientId }))}
              options={[{ value: NO_CLIENT, label: 'Sin cliente por ahora' }, ...(clients ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
            {!newClient && (
              <Button variant="ghost" className="w-fit" onClick={() => setNewClient(true)}>
                Crear cliente nuevo
              </Button>
            )}
          </div>
          <SelectField<InstallationType> label="Tipo de instalación" value={values.installationType} onChange={(installationType) => setValues((v) => ({ ...v, installationType }))} options={INSTALLATION_TYPES} />
          <TextField label="Dirección de la obra" autoComplete="off" hint="Opcional" {...text('siteAddress')} />
          <TextField label="Código" autoComplete="off" hint="Se propone automáticamente; puedes cambiarlo" {...text('code')} />
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" loading={busy}>
              Crear proyecto
            </Button>
          </div>
        </form>
      </Card>
    </Page>
  );
}
