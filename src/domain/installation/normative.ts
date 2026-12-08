import { wallsBetween } from './perimeter';
import type { RoomLayout } from './roomLayout';
import { measureRoute, type PathPoint } from './routePath';
import type { DesignWarning } from './rules';

/**
 * Comprobaciones del REBT (RD 842/2002) sobre el trazado de tubos, con su fuente literal.
 * Se distinguen obligaciones («no será», «no estarán») de recomendaciones («es conveniente»).
 * Superarlas no certifica el cumplimiento: solo indican lo que hay que revisar.
 *
 * ITC-BT-21, apartado 2.1 (obligación): «El número de curvas en ángulo situadas entre dos
 * registros consecutivos no será superior a 3» y los registros «en tramos rectos no estarán
 * separados entre sí más de 15 metros».
 * ITC-BT-21, apartado 2.3 (recomendación, tubos empotrados en paredes): «es conveniente disponer
 * los recorridos horizontales a 50 centímetros como máximo, de suelo o techos y los verticales a
 * una distancia de los ángulos de esquinas no superior a 20 centímetros».
 */
export const ITC_BT_21 = {
  maxBendsBetweenRegisters: 3,
  maxStraightBetweenRegistersMm: 15_000,
  recommendedHorizontalBandMm: 500,
  recommendedVerticalFromCornerMm: 200,
} as const;

type Channel = 'embedded_tube' | 'surface_tube' | 'trunking';

/** Cambios de dirección del tubo: vértices del trazado y esquinas de la habitación que dobla. */
export function countBends(layout: RoomLayout, path: readonly PathPoint[]): number {
  let bends = Math.max(0, path.length - 2);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as PathPoint;
    const b = path[i] as PathPoint;
    if (a.surface === 'wall' && b.surface === 'wall' && a.wall_id !== b.wall_id) bends += Math.max(0, wallsBetween(layout, a, b).length - 1);
  }
  return bends;
}

export function itcBt21Warnings(layout: RoomLayout, path: readonly PathPoint[], channel: Channel): DesignWarning[] {
  if (channel === 'trunking' || path.length < 2) return [];
  const out: DesignWarning[] = [];
  const bends = countBends(layout, path);
  if (bends > ITC_BT_21.maxBendsBetweenRegisters) {
    out.push({
      severity: 'warn',
      code: 'itc-bt-21-curves',
      message: `ITC-BT-21, 2.1 (obligatorio): no más de 3 curvas entre dos registros. Este tubo tiene ${bends} cambios de dirección: pon una caja de registro intermedia.`,
    });
  }
  const length = measureRoute(layout, path).lengthMm;
  if (length > ITC_BT_21.maxStraightBetweenRegistersMm) {
    out.push({
      severity: 'warn',
      code: 'itc-bt-21-registers',
      message: 'ITC-BT-21, 2.1 (obligatorio): en tramos rectos los registros no pueden estar a más de 15 m. Este tubo mide más: comprueba que tenga registros intermedios.',
    });
  }
  if (channel === 'embedded_tube') {
    const band = ITC_BT_21.recommendedHorizontalBandMm;
    const outOfBand = path.some((a, i) => {
      const b = path[i + 1];
      if (a.surface !== 'wall' || b?.surface !== 'wall' || a.wall_id !== b.wall_id || Math.abs(a.v - b.v) > 1 || Math.abs(a.u - b.u) < 1) return false;
      const h = layout.walls.find((w) => w.id === a.wall_id)?.height ?? 0;
      return a.v > band && h - a.v > band;
    });
    if (outOfBand) {
      out.push({
        severity: 'info',
        code: 'itc-bt-21-horizontal',
        message: 'ITC-BT-21, 2.3 (recomendación): conviene que los tramos horizontales empotrados vayan a 50 cm como máximo del suelo o del techo, para poder localizarlos.',
      });
    }
  }
  return out;
}
