import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 10;

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Escribe tu correo.').pipe(z.email('El correo no tiene un formato válido.')),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});

export const resetRequestSchema = z.object({
  email: z.string().trim().min(1, 'Escribe tu correo.').pipe(z.email('El correo no tiene un formato válido.')),
});

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      .regex(/[A-Za-z]/, 'Incluye al menos una letra.')
      .regex(/\d/, 'Incluye al menos un número.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden.' });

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
