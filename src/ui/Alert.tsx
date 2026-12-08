import type { ReactNode } from 'react';

type Tone = 'info' | 'success' | 'warning' | 'error';

const tones: Record<Tone, string> = {
  info: 'border-itrec-border bg-itrec-surface text-itrec-ink',
  success: 'border-state-ok/40 bg-state-ok/5 text-itrec-ink',
  warning: 'border-state-warn/40 bg-state-warn/5 text-itrec-ink',
  error: 'border-state-error/40 bg-state-error/5 text-itrec-ink',
};

export function Alert({ tone = 'info', children }: { readonly tone?: Tone; readonly children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border p-4 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}
