/**
 * Avisos de diseño sobre recorridos y elementos. Se distinguen tres niveles:
 * - block: no se debe ejecutar sin revisión técnica (p. ej. roza en elemento estructural).
 * - warn: requiere inspección o confirmación.
 * - info: recomendación de buena práctica (no es una obligación reglamentaria).
 * Ninguno de estos avisos certifica el cumplimiento del REBT.
 */
export type Severity = 'block' | 'warn' | 'info';

export interface DesignWarning {
  readonly severity: Severity;
  readonly code: string;
  readonly message: string;
}

export interface RouteRuleInput {
  readonly channelType: 'embedded_tube' | 'surface_tube' | 'trunking';
  /** Paredes por las que pasa el recorrido, con su carácter estructural. */
  readonly walls: readonly { readonly label: string; readonly structural: 'yes' | 'no' | 'unknown' }[];
  /** Segmentos sobre pared: ángulo respecto a la horizontal en grados (0–90). */
  readonly wallSegmentAngles: readonly number[];
  readonly valid: boolean;
}

export function routeWarnings(input: RouteRuleInput): DesignWarning[] {
  const out: DesignWarning[] = [];
  if (!input.valid) out.push({ severity: 'block', code: 'geometry', message: 'El recorrido tiene tramos que no se apoyan en una superficie. Corrige los puntos.' });
  if (input.channelType === 'embedded_tube') {
    for (const wall of input.walls) {
      if (wall.structural === 'yes') {
        out.push({ severity: 'block', code: 'structural', message: `Roza en la pared ${wall.label}, marcada como estructural: no se debe ejecutar sin revisión técnica.` });
      } else if (wall.structural === 'unknown') {
        out.push({ severity: 'warn', code: 'structural-unknown', message: `No se sabe si la pared ${wall.label} es estructural: inspecciónala antes de hacer la roza.` });
      }
    }
    if (input.wallSegmentAngles.some((a) => a > 1 && a < 89)) {
      out.push({ severity: 'info', code: 'diagonal', message: 'Hay tramos de roza inclinados. Buena práctica: trazar las rozas solo en horizontal o vertical, para que se puedan localizar después.' });
    }
  }
  if (input.walls.length > 0) {
    out.push({ severity: 'info', code: 'hidden', message: 'Las fotos no muestran lo que hay dentro de la pared: comprueba que no haya tuberías ni cables antes de trabajar.' });
  }
  return out;
}
