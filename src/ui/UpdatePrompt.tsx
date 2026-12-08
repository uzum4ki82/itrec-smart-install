import { useRegisterSW } from 'virtual:pwa-register/react';

/** Avisa cuando hay una versión nueva; nunca recarga sin que el usuario lo pida (evita perder trabajo). */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 bg-itrec-electric-700 px-4 py-3 text-sm text-white">
      <span className="flex-1">Hay una versión nueva de la aplicación.</span>
      <button type="button" className="min-h-11 rounded-lg bg-white px-4 font-medium text-itrec-navy" onClick={() => void updateServiceWorker(true)}>
        Actualizar ahora
      </button>
      <button type="button" className="min-h-11 rounded-lg px-4 font-medium" onClick={() => setNeedRefresh(false)}>
        Más tarde
      </button>
    </div>
  );
}
