import { useId, type InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  readonly label: string;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
}

/** Campo con etiqueta visible siempre; el error se anuncia y se asocia al campo. */
export function TextField({ label, error, hint, className = '', ...rest }: Props) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-itrec-ink">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-12 rounded-lg border bg-itrec-surface px-4 text-base text-itrec-ink outline-none focus:border-itrec-electric focus:ring-2 focus:ring-itrec-electric/30 ${
          error ? 'border-state-error' : 'border-itrec-border'
        }`}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="text-sm text-itrec-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-state-error">
          {error}
        </p>
      )}
    </div>
  );
}
