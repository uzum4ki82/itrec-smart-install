import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant;
  readonly loading?: boolean;
  readonly children: ReactNode;
}

const styles: Record<Variant, string> = {
  primary: 'bg-itrec-electric-700 text-white hover:bg-itrec-navy-600',
  secondary: 'border border-itrec-border bg-itrec-surface text-itrec-ink hover:border-itrec-electric',
  ghost: 'text-itrec-electric-700 hover:bg-itrec-muted',
  danger: 'bg-state-error text-white hover:opacity-90',
};

/** Botón táctil (mínimo 48 px). Mientras `loading` está activo no admite pulsaciones repetidas. */
export function Button({ variant = 'primary', loading = false, disabled, className = '', children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
      {...rest}
    >
      {loading && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}
