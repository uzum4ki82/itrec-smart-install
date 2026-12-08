import type { Point } from '@/domain/geometry/homography';

/**
 * Geometría de una estancia a partir de sus paredes.
 * Cada pared tiene un tramo en planta (inicio → fin, mm) y una altura. Si las paredes no
 * tienen coordenadas guardadas, se colocan encadenadas girando 90° en sentido horario
 * (el caso de una estancia rectangular), y se informa de si el contorno cierra.
 */
export interface WallInput {
  readonly id: string;
  readonly label: string;
  readonly order_index: number;
  readonly length_mm: number | null;
  readonly height_mm: number | null;
  readonly start_x_mm: number | null;
  readonly start_y_mm: number | null;
  readonly end_x_mm: number | null;
  readonly end_y_mm: number | null;
}

export interface WallGeometry {
  readonly id: string;
  readonly label: string;
  readonly start: Point;
  readonly end: Point;
  readonly length: number;
  readonly height: number;
  /** Posición de inicio en el desarrollo de alzados (suma de longitudes previas). */
  readonly offset: number;
  /** Vector unitario a lo largo de la pared (en planta). */
  readonly dir: Point;
}

export interface RoomLayout {
  readonly walls: readonly WallGeometry[];
  readonly perimeter: number;
  /** Distancia entre el final de la última pared y el inicio de la primera (0 si cierra). */
  readonly closureErrorMm: number;
  /** Paredes sin longitud: no se pueden dibujar a escala. */
  readonly missing: readonly string[];
  readonly bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
}

export function buildRoomLayout(walls: readonly WallInput[], ceilingHeightMm: number | null): RoomLayout {
  const ordered = [...walls].sort((a, b) => a.order_index - b.order_index || a.label.localeCompare(b.label));
  const missing = ordered.filter((w) => !(w.length_mm && w.length_mm > 0)).map((w) => w.label);
  const result: WallGeometry[] = [];
  let cursor: Point = { x: 0, y: 0 };
  let heading = 0; // 0 = +x; giro horario de 90° en planta (y hacia abajo en pantalla)
  let offset = 0;
  for (const wall of ordered) {
    const length = wall.length_mm && wall.length_mm > 0 ? wall.length_mm : 0;
    const stored = wall.start_x_mm !== null && wall.start_y_mm !== null && wall.end_x_mm !== null && wall.end_y_mm !== null;
    let start: Point;
    let end: Point;
    if (stored) {
      start = { x: wall.start_x_mm as number, y: wall.start_y_mm as number };
      end = { x: wall.end_x_mm as number, y: wall.end_y_mm as number };
    } else {
      start = cursor;
      const dirAuto = { x: Math.round(Math.cos(heading)), y: Math.round(Math.sin(heading)) };
      end = { x: start.x + dirAuto.x * length, y: start.y + dirAuto.y * length };
      heading += Math.PI / 2;
    }
    const len = Math.hypot(end.x - start.x, end.y - start.y);
    const dir = len > 0 ? { x: (end.x - start.x) / len, y: (end.y - start.y) / len } : { x: 1, y: 0 };
    const height = wall.height_mm ?? ceilingHeightMm ?? 0;
    result.push({ id: wall.id, label: wall.label, start, end, length: len, height, offset, dir });
    offset += len;
    cursor = end;
  }
  const first = result[0];
  const last = result.at(-1);
  const closureErrorMm = first && last ? Math.hypot(last.end.x - first.start.x, last.end.y - first.start.y) : 0;
  const xs = result.flatMap((w) => [w.start.x, w.end.x]);
  const ys = result.flatMap((w) => [w.start.y, w.end.y]);
  return {
    walls: result,
    perimeter: offset,
    closureErrorMm,
    missing,
    bounds: { minX: Math.min(0, ...xs), minY: Math.min(0, ...ys), maxX: Math.max(0, ...xs), maxY: Math.max(0, ...ys) },
  };
}

/** Punto de una pared (u a lo largo, desde su inicio) en planta. */
export function wallPointInPlan(wall: WallGeometry, u: number): Point {
  return { x: wall.start.x + wall.dir.x * u, y: wall.start.y + wall.dir.y * u };
}
