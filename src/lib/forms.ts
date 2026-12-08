import type { z } from 'zod';

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/** Devuelve el primer error de cada campo, listo para mostrar junto a su etiqueta. */
export function fieldErrors<T>(result: z.ZodSafeParseResult<T>): FieldErrors<T> {
  if (result.success) return {};
  const out: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !out[key]) out[key] = issue.message;
  }
  return out as FieldErrors<T>;
}
