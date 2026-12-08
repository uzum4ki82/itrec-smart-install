import { z } from 'zod';

export const projectSchema = z.object({
  title: z.string().trim().min(1, 'Escribe un título para el proyecto.').max(200, 'Máximo 200 caracteres.'),
  code: z.string().trim().min(1, 'El código no puede quedar vacío.').max(40, 'Máximo 40 caracteres.'),
  clientId: z.string(),
  installationType: z.enum(['vivienda', 'local_comercial', 'oficina', 'garaje', 'otro']),
  siteAddress: z.string().trim(),
});

export type ProjectForm = z.input<typeof projectSchema>;
