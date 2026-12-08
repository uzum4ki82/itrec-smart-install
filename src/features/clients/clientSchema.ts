import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v));

export const clientSchema = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del cliente.').max(200, 'Máximo 200 caracteres.'),
  phone: optional,
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.email().safeParse(v).success, 'El correo no tiene un formato válido.')
    .transform((v) => (v === '' ? null : v)),
  nif: optional,
  address: optional,
});

export type ClientForm = z.input<typeof clientSchema>;
