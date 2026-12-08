import { useEffect, useRef, useState } from 'react';
import { TextArea } from '@/ui/TextArea';
import { TextField } from '@/ui/TextField';

export type Validation<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

interface Props<T> {
  readonly label: string;
  /** Texto que se muestra para el valor guardado. */
  readonly text: string;
  readonly parse: (text: string) => Validation<T>;
  readonly onSave: (value: T) => Promise<void>;
  readonly multiline?: boolean;
  readonly hint?: string;
  readonly inputMode?: 'text' | 'decimal' | 'email' | 'tel';
  readonly autoComplete?: string;
  readonly className?: string;
}

/**
 * Campo con guardado automático al salir de él. Valida antes de guardar y,
 * si el dato no es válido, lo indica sin perder lo escrito.
 */
export function AutoSaveField<T>({ label, text, parse, onSave, multiline, hint, inputMode, autoComplete, className }: Props<T>) {
  const [draft, setDraft] = useState(text);
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);
  const editing = useRef(false);

  // Si el valor cambia desde fuera (sincronización) y no se está editando, se muestra el nuevo.
  useEffect(() => {
    if (!editing.current) setDraft(text);
  }, [text]);

  async function commit() {
    editing.current = false;
    if (draft === text) return;
    const result = parse(draft);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    try {
      await onSave(result.value);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.');
    }
  }

  const common = {
    label,
    error,
    hint: saved ? 'Guardado' : hint,
    value: draft,
    onFocus: () => {
      editing.current = true;
    },
    onChange: (e: { target: { value: string } }) => {
      editing.current = true;
      setDraft(e.target.value);
      if (error) setError(undefined);
    },
    onBlur: () => void commit(),
  };

  return (
    <div className={className} aria-live="polite">
      {multiline ? (
        <TextArea {...common} />
      ) : (
        <TextField
          {...common}
          inputMode={inputMode}
          autoComplete={autoComplete}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
      )}
    </div>
  );
}

/** Validadores habituales. */
export const parsers = {
  requiredText:
    (message: string) =>
    (text: string): Validation<string> =>
      text.trim() ? { ok: true, value: text.trim() } : { ok: false, message },
  optionalText: (text: string): Validation<string | null> => ({ ok: true, value: text.trim() === '' ? null : text.trim() }),
  optionalEmail: (text: string): Validation<string | null> => {
    const t = text.trim();
    if (t === '') return { ok: true, value: null };
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? { ok: true, value: t } : { ok: false, message: 'El correo no tiene un formato válido.' };
  },
};
