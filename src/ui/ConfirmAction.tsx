import { useState } from 'react';
import { Button } from './Button';

interface Props {
  /** Texto del botón inicial, p. ej. «Eliminar pared». */
  readonly label: string;
  /** Pregunta que nombra exactamente qué se elimina. */
  readonly question: string;
  /** Texto del botón de confirmación, p. ej. «Eliminar pared B». */
  readonly confirmLabel: string;
  readonly onConfirm: () => void | Promise<void>;
  readonly variant?: 'danger' | 'secondary';
}

/** Acción destructiva en dos pasos, en línea y sin ventanas emergentes. */
export function ConfirmAction({ label, question, confirmLabel, onConfirm, variant = 'danger' }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)} className={variant === 'danger' ? 'text-state-error' : ''}>
        {label}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={question} className="flex flex-col gap-3 rounded-lg border border-state-error/40 bg-state-error/5 p-4">
      <p className="text-sm text-itrec-ink">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={variant}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
              setOpen(false);
            }
          }}
        >
          {confirmLabel}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
