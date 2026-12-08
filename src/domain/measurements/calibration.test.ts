import { describe, expect, it } from 'vitest';
import { applyHomography, invert, type Mat3, type Point } from '@/domain/geometry/homography';
import { calibrate, measureOnWall, qualityFor, referenceCornersOnWall } from './calibration';

/** Cámara sintética: pared de 4 m × 2,6 m vista en perspectiva en una foto de 4000 × 3000 px. */
const camera: Mat3 = [0.78, 0.05, 420, 0.03, -0.82, 2650, 0.00004, 0.000012, 1];
const toImage = (p: Point) => applyHomography(camera, p);
const reference = { widthMm: 4000, heightMm: 2600 };
const corners = referenceCornersOnWall(reference).map(toImage) as [Point, Point, Point, Point];

/** Puerta de 825 mm de ancho situada a 1200 mm del borde izquierdo: control realista. */
const doorA = { x: 1200, y: 0 };
const doorB = { x: 2025, y: 0 };

describe('calibrate', () => {
  it('con marcas exactas el error de control es 0 y la calidad buena', () => {
    const r = calibrate({ reference, corners, control: { imagePoints: [toImage(doorA), toImage(doorB)], measuredMm: 825 } });
    expect(r.ok && r.quality).toBe('good');
    expect(r.ok && r.errorMm).toBe(0);
  });

  it('con errores de marcado de ±2 px se cumple el objetivo de 2 cm', () => {
    const jitter = [
      { x: 2, y: -2 },
      { x: -2, y: 2 },
      { x: 2, y: 2 },
      { x: -2, y: -2 },
    ];
    const noisy = corners.map((p, i) => ({ x: p.x + jitter[i]!.x, y: p.y + jitter[i]!.y })) as unknown as [Point, Point, Point, Point];
    const r = calibrate({ reference, corners: noisy, control: { imagePoints: [toImage(doorA), toImage(doorB)], measuredMm: 825 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.errorMm).toBeLessThanOrEqual(20);
    // Medidas libres en toda la pared también dentro de 2 cm.
    const inv = invert(r.homography) as Mat3;
    const len = measureOnWall(inv, toImage({ x: 300, y: 1100 }), toImage({ x: 3700, y: 1100 }));
    expect(Math.abs(len - 3400)).toBeLessThanOrEqual(20);
  });

  it('una referencia mal medida se detecta en el control', () => {
    const r = calibrate({ reference: { widthMm: 3800, heightMm: 2600 }, corners, control: { imagePoints: [toImage(doorA), toImage(doorB)], measuredMm: 825 } });
    expect(r.ok && r.quality).not.toBe('good');
  });

  it('valida las entradas', () => {
    const control = { imagePoints: [toImage(doorA), toImage(doorB)] as [Point, Point], measuredMm: 825 };
    expect(calibrate({ reference: { widthMm: 0, heightMm: 2600 }, corners, control }).ok).toBe(false);
    expect(calibrate({ reference, corners: [corners[0], corners[2], corners[1], corners[3]], control }).ok).toBe(false);
    expect(calibrate({ reference, corners, control: { ...control, measuredMm: 200 } }).ok).toBe(false);
  });

  it('admite una referencia que no es la pared entera (puerta)', () => {
    const door = { widthMm: 825, heightMm: 2030, originU: 1200, originV: 0 };
    const doorCorners = referenceCornersOnWall(door).map(toImage) as [Point, Point, Point, Point];
    const r = calibrate({ reference: door, corners: doorCorners, control: { imagePoints: [toImage({ x: 0, y: 1000 }), toImage({ x: 4000, y: 1000 })], measuredMm: 4000 } });
    expect(r.ok && r.errorMm).toBeLessThan(1);
  });
});

describe('qualityFor', () => {
  it('aplica los umbrales de 2 y 5 cm', () => {
    expect(qualityFor(20)).toBe('good');
    expect(qualityFor(20.1)).toBe('review');
    expect(qualityFor(50.1)).toBe('invalid');
  });
});
