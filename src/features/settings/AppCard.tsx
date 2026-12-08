import { useState } from 'react';
import { formatBytes, requestPersistentStorage, useInstallState, useStorageInfo } from '@/lib/pwa';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Page';

/** Instalación en el dispositivo y estado del almacenamiento sin conexión. */
export function AppCard() {
  const { state, install } = useInstallState();
  const [refresh, setRefresh] = useState(0);
  const storage = useStorageInfo(refresh);
  const [message, setMessage] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);

  async function onInstall() {
    const accepted = await install();
    if (!accepted) setMessage({ tone: 'warning', text: 'No se ha instalado. Puedes hacerlo cuando quieras desde aquí o desde el menú del navegador.' });
  }
  async function onPersist() {
    const granted = await requestPersistentStorage();
    setRefresh((n) => n + 1);
    setMessage(
      granted
        ? { tone: 'success', text: 'Los datos sin conexión quedan protegidos: el navegador no los borrará por falta de espacio.' }
        : { tone: 'warning', text: 'El navegador no lo ha concedido todavía. Suele concederlo al instalar la aplicación.' },
    );
  }

  return (
    <Card title="Aplicación">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]" aria-label="Estado de la aplicación">
        <dt className="text-itrec-ink-soft">Versión</dt>
        <dd data-testid="app-version">{__APP_VERSION__}</dd>
        <dt className="text-itrec-ink-soft">Instalación</dt>
        <dd data-testid="install-state">{state === 'installed' ? 'Instalada en este dispositivo' : 'Abierta en el navegador'}</dd>
        <dt className="text-itrec-ink-soft">Datos en este dispositivo</dt>
        <dd data-testid="storage-usage">
          {storage ? `${formatBytes(storage.usageBytes)} de ${formatBytes(storage.quotaBytes)} disponibles` : '…'}
          {storage?.persisted === true && ' · protegidos'}
        </dd>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        {state === 'available' && <Button onClick={() => void onInstall()}>Instalar en este dispositivo</Button>}
        {storage && storage.persisted === false && (
          <Button variant="secondary" onClick={() => void onPersist()}>
            Proteger los datos sin conexión
          </Button>
        )}
      </div>
      {state === 'unavailable' && (
        <p className="mt-3 text-sm text-itrec-ink-soft">
          Para instalarla: en Android, menú de Chrome ⋮ → «Añadir a pantalla de inicio» o «Instalar aplicación»; en Windows, icono de instalar en la barra de direcciones de Edge o Chrome.
        </p>
      )}
    </Card>
  );
}
