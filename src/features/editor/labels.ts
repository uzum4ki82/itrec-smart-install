import type { ChannelType, ElementType } from '@/data/model';

export const ELEMENT_TYPES: Record<ElementType, { label: string; short: string; color: string }> = {
  socket: { label: 'Enchufe', short: 'E', color: '#148ace' },
  switch: { label: 'Interruptor', short: 'I', color: '#0e6ba3' },
  light_point: { label: 'Punto de luz', short: 'L', color: '#d97706' },
  junction_box: { label: 'Caja de registro', short: 'R', color: '#183250' },
  mechanism_box: { label: 'Caja de mecanismo', short: 'M', color: '#24466e' },
  feed_point: { label: 'Punto de alimentación', short: 'A', color: '#15803d' },
  panel: { label: 'Cuadro eléctrico', short: 'Q', color: '#15803d' },
  door: { label: 'Puerta', short: 'P', color: '#6b7280' },
  window: { label: 'Ventana', short: 'V', color: '#6b7280' },
  existing_mechanism: { label: 'Mecanismo existente', short: 'X', color: '#6b7280' },
  obstacle: { label: 'Obstáculo', short: '!', color: '#b91c1c' },
  inspection_zone: { label: 'Zona a inspeccionar', short: '?', color: '#b45309' },
};

export const ELEMENT_TYPE_OPTIONS = (Object.keys(ELEMENT_TYPES) as ElementType[]).map((value) => ({ value, label: ELEMENT_TYPES[value].label }));

export const CHANNELS: Record<ChannelType, { label: string; color: string }> = {
  embedded_tube: { label: 'Tubo empotrado (roza)', color: '#dc2626' },
  surface_tube: { label: 'Tubo en superficie', color: '#148ace' },
  trunking: { label: 'Canaleta', color: '#7c3aed' },
};

export const CHANNEL_OPTIONS = (Object.keys(CHANNELS) as ChannelType[]).map((value) => ({ value, label: CHANNELS[value].label }));

/** Diámetros nominales habituales de tubo (mm). La elección es del instalador. */
export const DIAMETER_OPTIONS = [
  { value: '', label: 'Sin indicar' },
  ...[16, 20, 25, 32, 40, 50, 63].map((d) => ({ value: String(d), label: `${d} mm` })),
];
