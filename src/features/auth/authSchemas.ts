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

export { fieldErrors, type FieldErrors } from '@/lib/forms';
