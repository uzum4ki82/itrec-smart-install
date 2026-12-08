import { useId, type SelectHTMLAttributes } from 'react';

export interface Option<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

interface Props<T extends string> extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'value' | 'onChange'> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly Option<T>[];
  readonly onChange: (value: T) => void;
  readonly hint?: string | undefined;
}

export function SelectField<T extends string>({ label, value, options, onChange, hint, className = '', ...rest }: Props<T>) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-itrec-ink">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-describedby={hintId}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-12 rounded-lg border border-itrec-border bg-itrec-surface px-4 text-base text-itrec-ink outline-none focus:border-itrec-electric focus:ring-2 focus:ring-itrec-electric/30"
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && (
        <p id={hintId} className="text-sm text-itrec-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
