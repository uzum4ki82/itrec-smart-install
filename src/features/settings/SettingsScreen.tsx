import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { useData } from '@/data/DataProvider';
import type { ProfileRow } from '@/data/model';
import { updateProfile } from '@/data/repositories/profile';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AutoSaveField, parsers } from '@/features/shared/AutoSaveField';
import { parseValidityDays, parseVatRate } from './vat';
import { AppCard } from './AppCard';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, LoadingRows, Page } from '@/ui/Page';

export function SettingsScreen() {
  const { user, signOut } = useAuth();
  const ctx = useData();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const profile = useLiveQuery(async () => (await ctx.db.profiles.get(ctx.userId)) ?? null, [ctx.db, ctx.userId]);

  async function onSignOut() {
    setBusy(true);
    const result = await signOut();
    setBusy(false);
    if (result.ok) void navigate('/acceso', { replace: true });
    else setError(result.message);
  }

  const save = (patch: Partial<ProfileRow>) => updateProfile(ctx, patch);

  return (
    <Page title="Ajustes">
      <Card title="Cuenta">
        <p className="text-itrec-ink-soft">
          Sesión iniciada como <span className="font-medium text-itrec-ink">{user?.email ?? '—'}</span>
        </p>
        {error && (
          <div className="mt-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <Button variant="secondary" loading={busy} className="mt-4" onClick={() => void onSignOut()}>
          Cerrar sesión
        </Button>
      </Card>

      <Card title="Datos de empresa">
        {profile === undefined ? (
          <LoadingRows />
        ) : profile === null ? (
          <p className="text-sm text-itrec-ink-soft">Los datos de empresa se cargarán al sincronizar con el servidor por primera vez.</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <AutoSaveField label="Nombre de la empresa" text={profile.company_name ?? ''} parse={parsers.optionalText} onSave={(company_name) => save({ company_name })} />
              <AutoSaveField label="NIF/CIF" text={profile.tax_id ?? ''} parse={parsers.optionalText} onSave={(tax_id) => save({ tax_id })} />
              <AutoSaveField label="Persona de contacto" text={profile.full_name ?? ''} parse={parsers.optionalText} onSave={(full_name) => save({ full_name })} />
              <AutoSaveField label="Teléfono" inputMode="tel" text={profile.phone ?? ''} parse={parsers.optionalText} onSave={(phone) => save({ phone })} />
              <AutoSaveField label="Correo de la empresa" inputMode="email" text={profile.email ?? ''} parse={parsers.optionalEmail} onSave={(email) => save({ email })} />
              <AutoSaveField label="Dirección" text={profile.address ?? ''} parse={parsers.optionalText} onSave={(address) => save({ address })} />
              <AutoSaveField
                label="IVA por defecto (%)"
                inputMode="decimal"
                hint="Se propondrá en los presupuestos; se puede cambiar en cada uno."
                text={String(profile.default_vat_rate).replace('.', ',')}
                parse={parseVatRate}
                onSave={(default_vat_rate) => save({ default_vat_rate })}
              />
              <AutoSaveField
                label="Validez de los presupuestos (días)"
                inputMode="decimal"
                hint="Al emitir, si el presupuesto no tiene fecha de validez, vale estos días. Vacío: sin fecha."
                text={profile.default_validity_days ? String(profile.default_validity_days) : ''}
                parse={parseValidityDays}
                onSave={(default_validity_days) => save({ default_validity_days })}
              />
              <AutoSaveField
                className="sm:col-span-2"
                multiline
                label="Condiciones comerciales por defecto"
                hint="Se copian en cada presupuesto nuevo; se pueden cambiar en él."
                text={profile.default_terms ?? ''}
                parse={parsers.optionalText}
                onSave={(default_terms) => save({ default_terms })}
              />
            </div>
            <p className="mt-3 text-sm text-itrec-ink-soft">Estos datos aparecerán en los documentos y presupuestos.</p>
          </>
        )}
      </Card>

      <AppCard />
    </Page>
  );
}
