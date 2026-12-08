interface Props {
  readonly className?: string;
}

/** Marca provisional. Pendiente: sustituir por el logotipo oficial de ITREC. */
export function Logo({ className = '' }: Props) {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <span className="text-lg font-bold tracking-widest text-white lg:text-white">ITREC</span>
      <span className="text-sm font-medium text-itrec-electric">Smart Install</span>
    </div>
  );
}
