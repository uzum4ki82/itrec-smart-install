import type { InstallationType, ProjectStatus, RoomType, TriState } from '@/data/model';
import type { Option } from '@/ui/SelectField';

export const PROJECT_STATUS: readonly Option<ProjectStatus>[] = [
  { value: 'draft', label: 'Borrador' },
  { value: 'surveying', label: 'Toma de datos' },
  { value: 'designing', label: 'En diseño' },
  { value: 'quoted', label: 'Presupuestado' },
  { value: 'accepted', label: 'Aceptado' },
  { value: 'in_progress', label: 'En ejecución' },
  { value: 'completed', label: 'Terminado' },
  { value: 'cancelled', label: 'Cancelado' },
];

export const INSTALLATION_TYPES: readonly Option<InstallationType>[] = [
  { value: 'vivienda', label: 'Vivienda' },
  { value: 'local_comercial', label: 'Local comercial' },
  { value: 'oficina', label: 'Oficina' },
  { value: 'garaje', label: 'Garaje' },
  { value: 'otro', label: 'Otro' },
];

export const ROOM_TYPES: readonly Option<RoomType>[] = [
  { value: 'salon', label: 'Salón' },
  { value: 'dormitorio', label: 'Dormitorio' },
  { value: 'cocina', label: 'Cocina' },
  { value: 'bano', label: 'Baño' },
  { value: 'aseo', label: 'Aseo' },
  { value: 'pasillo', label: 'Pasillo' },
  { value: 'terraza', label: 'Terraza' },
  { value: 'garaje', label: 'Garaje' },
  { value: 'local', label: 'Local' },
  { value: 'oficina', label: 'Oficina' },
  { value: 'otro', label: 'Otra' },
];

export const STRUCTURAL: readonly Option<TriState>[] = [
  { value: 'unknown', label: 'No se sabe' },
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Sí' },
];

export function labelOf<T extends string>(options: readonly Option<T>[], value: T): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}
