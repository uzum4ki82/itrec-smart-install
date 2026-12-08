interface Props {
  readonly variant?: 'light' | 'dark';
  readonly className?: string;
}

/**
 * Logotipo oficial de ITREC. `light` = versión clara para fondos azul marino;
 * `dark` = original para fondos blancos.
 */
export function Logo({ variant = 'light', className = '' }: Props) {
  return (
    <img
      src={variant === 'light' ? '/brand/logo-itrec-white.png' : '/brand/logo-itrec.png'}
      alt="ITREC · Soluciones técnicas integrales"
      width={720}
      height={191}
      className={`h-auto ${className}`}
    />
  );
}

export function ProductName({ className = '' }: { readonly className?: string }) {
  return <span className={`text-sm font-semibold tracking-wide text-itrec-electric-300 ${className}`}>Smart Install</span>;
}
