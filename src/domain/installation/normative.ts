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

/**
 * ITC-BT-21, apartado 1.2 (obligación): diámetro exterior mínimo del tubo según la sección y
 * el número de conductores unipolares. Tabla 2: canalizaciones fijas en superficie. Tabla 5:
 * canalizaciones empotradas. Filas de 1,5 a 16 mm² (las de interiores); para otras secciones,
 * o más de 5 conductores, la norma pide calcularlo por sección interior y aquí no se comprueba.
 * Valores cotejados en dos transcripciones del REBT (pendiente de cotejo con el PDF del BOE).
 */
const TUBE_TABLES: Record<'surface_tube' | 'embedded_tube', Record<string, readonly number[]>> = {
  surface_tube: {
    '1.5': [12, 12, 16, 16, 16],
    '2.5': [12, 12, 16, 16, 20],
    '4': [12, 16, 20, 20, 20],
    '6': [12, 16, 20, 20, 25],
    '10': [16, 20, 25, 32, 32],
    '16': [16, 25, 32, 32, 32],
  },
  embedded_tube: {
    '1.5': [12, 12, 16, 16, 20],
    '2.5': [12, 16, 20, 20, 20],
    '4': [12, 16, 20, 20, 25],
    '6': [12, 16, 25, 25, 25],
    '10': [16, 25, 25, 32, 32],
    '16': [20, 25, 32, 32, 40],
  },
};

export interface TubeConductors {
  readonly conductor_section_mm2: number | null;
  readonly phase_conductors: number;
  readonly has_neutral: boolean;
  readonly has_protective: boolean;
}

export function conductorCount(c: TubeConductors): number {
  return c.phase_conductors + (c.has_neutral ? 1 : 0) + (c.has_protective ? 1 : 0);
}

/** Diámetro exterior mínimo (mm) o null si la tabla no cubre el caso. */
export function minTubeDiameterMm(channel: Channel, c: TubeConductors): number | null {
  if (channel === 'trunking' || c.conductor_section_mm2 === null) return null;
  const n = conductorCount(c);
  const row = TUBE_TABLES[channel][String(c.conductor_section_mm2)];
  return row && n >= 1 && n <= 5 ? (row[n - 1] ?? null) : null;
}

export function tubeDiameterWarning(channel: Channel, diameterMm: number | null, c: TubeConductors | null | undefined): DesignWarning | null {
  if (!c || diameterMm === null) return null;
  const min = minTubeDiameterMm(channel, c);
  if (min === null || diameterMm >= min) return null;
  const table = channel === 'embedded_tube' ? 'tabla 5, empotrado' : 'tabla 2, en superficie';
  return {
    severity: 'warn',
    code: 'itc-bt-21-diameter',
    message: `ITC-BT-21, ${table} (obligatorio): para ${conductorCount(c)} conductores de ${String(c.conductor_section_mm2).replace('.', ',')} mm² el tubo debe ser de ${min} mm como mínimo; tiene ${diameterMm} mm.`,
  };
}
