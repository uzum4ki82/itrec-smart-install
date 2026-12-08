import { useOnlineStatus } from '@/lib/useOnlineStatus';

export function ConnectionStatus() {
  const online = useOnlineStatus();
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
        online ? 'bg-white/10 text-white lg:bg-state-ok/15 lg:text-state-ok' : 'bg-state-warn text-white'
      }`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${online ? 'bg-state-ok' : 'bg-white'}`} />
      {online ? 'Con conexión' : 'Sin conexión'}
    </span>
  );
}
