import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PhaseNotice } from '@/app/PendingScreen';
import { SCREENS } from '@/app/screens';
import { useAuth } from '@/features/auth/AuthProvider';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';

const settings = SCREENS.find((s) => s.id === 'settings');

export function SettingsScreen() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSignOut() {
    setBusy(true);
    const result = await signOut();
    setBusy(false);
    if (result.ok) void navigate('/acceso', { replace: true });
    else setError(result.message);
  }

  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="settings-title">
      <h1 id="settings-title" className="text-2xl font-semibold text-itrec-ink">
        Ajustes
      </h1>

      <div className="mt-6 rounded-xl border border-itrec-border bg-itrec-surface p-5">
        <h2 className="text-lg font-semibold">Cuenta</h2>
        <p className="mt-1 text-itrec-ink-soft">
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
      </div>

      {settings && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold">Empresa y cálculo</h2>
          <p className="mt-1 text-itrec-ink-soft">{settings.summary}</p>
          <PhaseNotice phase={settings.phase} />
        </div>
      )}
    </section>
  );
}
