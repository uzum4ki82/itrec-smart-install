import { describe, expect, it } from 'vitest';
import { applyHomography, computeHomography, invert, isConvexQuad, reprojectionError, type Mat3, type Point } from './homography';

/** Proyección sintética de una cámara mirando una pared en perspectiva. */
const truth: Mat3 = [0.31, -0.04, 812, 0.02, -0.29, 2210, 0.000021, -0.000015, 1];
const wall: Point[] = [
  { x: 0, y: 0 },
  { x: 4000, y: 0 },
  { x: 4000, y: 2600 },
  { x: 0, y: 2600 },
];
const image = wall.map((p) => applyHomography(truth, p));

describe('computeHomography', () => {
  it('recupera la transformación exacta con 4 puntos', () => {
    const h = computeHomography(wall, image);
    expect(h).not.toBeNull();
    for (const p of [{ x: 1234, y: 567 }, { x: 3999, y: 2599 }, { x: 10, y: 1300 }]) {
      const a = applyHomography(h as Mat3, p);
      const b = applyHomography(truth, p);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-6);
    }
  });

  it('con más puntos y ruido de 1 px ajusta por mínimos cuadrados', () => {
    const src = [...wall, { x: 2000, y: 1300 }, { x: 1000, y: 2000 }];
    const noise = [0.8, -0.6, 0.5, -1, 0.3, -0.4];
    const dst = src.map((p, i) => {
      const q = applyHomography(truth, p);
      return { x: q.x + noise[i]!, y: q.y - noise[i]! };
    });
    const h = computeHomography(src, dst) as Mat3;
    expect(reprojectionError(h, src, dst)).toBeLessThan(1.5);
  });

  it('rechaza puntos degenerados', () => {
    const line = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }];
    expect(computeHomography(line, image)).toBeNull();
    expect(computeHomography(wall.slice(0, 3), image.slice(0, 3))).toBeNull();
  });

  it('la inversa devuelve el punto original', () => {
    const h = computeHomography(wall, image) as Mat3;
    const hi = invert(h) as Mat3;
    const back = applyHomography(hi, applyHomography(h, { x: 1500, y: 900 }));
    expect(back.x).toBeCloseTo(1500, 6);
    expect(back.y).toBeCloseTo(900, 6);
  });
});

describe('isConvexQuad', () => {
  it('detecta cuadriláteros válidos y cruzados', () => {
    expect(isConvexQuad(image)).toBe(true);
    expect(isConvexQuad([image[0]!, image[2]!, image[1]!, image[3]!])).toBe(false);
  });
});
