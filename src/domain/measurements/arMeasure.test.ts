import { describe, expect, it } from 'vitest';
import { averagePoint, checkArMeasurement, distanceMm, projectToScreen, rotate, spreadMm, surfaceKind, type ArPointInfo, type Quat } from './arMeasure';

const wallNormalQuat = (): Quat => {
  // Rota Y (normal por defecto) 90° alrededor de X: la normal pasa a ser +Z (horizontal) → pared.
  const h = Math.SQRT1_2;
  return { x: h, y: 0, z: 0, w: h };
};
const identity: Quat = { x: 0, y: 0, z: 0, w: 1 };

const point = (x: number, y: number, z: number, extra: Partial<ArPointInfo> = {}): ArPointInfo => ({
  position: { x, y, z },
  surface: 'vertical',
  cameraDistanceMm: 1500,
  spreadMm: 3,
  ...extra,
});

describe('geometría 3D', () => {
  it('mide en mm a partir de metros', () => {
    expect(distanceMm({ x: 0, y: 0, z: 0 }, { x: 0.825, y: 0, z: 0 })).toBe(825);
    expect(distanceMm({ x: 0, y: 1, z: -1 }, { x: 0.3, y: 1.4, z: -1 })).toBe(500);
  });

  it('rota vectores con cuaterniones', () => {
    const n = rotate(wallNormalQuat(), { x: 0, y: 1, z: 0 });
    expect(n.x).toBeCloseTo(0);
    expect(n.y).toBeCloseTo(0);
    expect(n.z).toBeCloseTo(1);
  });

  it('distingue pared, suelo y superficie inclinada por la normal', () => {
    expect(surfaceKind(wallNormalQuat())).toBe('vertical');
    expect(surfaceKind(identity)).toBe('horizontal');
    const s = Math.sin(Math.PI / 8); // 45° alrededor de X
    expect(surfaceKind({ x: s, y: 0, z: 0, w: Math.cos(Math.PI / 8) })).toBe('inclined');
  });

  it('promedia muestras y mide su dispersión', () => {
    const samples = [
      { x: 1, y: 1, z: -2 },
      { x: 1.004, y: 1, z: -2 },
      { x: 0.996, y: 1, z: -2 },
    ];
    const mean = averagePoint(samples);
    expect(mean?.x).toBeCloseTo(1);
    expect(spreadMm(samples)).toBe(4);
    expect(averagePoint([])).toBeNull();
  });
});

describe('proyección a pantalla', () => {
  // Vista identidad y proyección en perspectiva simétrica de 90°: (0,0,-1) cae en el centro.
  const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const near = 0.1;
  const far = 100;
  const projection = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0];
  const viewport = { width: 400, height: 800 };

  it('proyecta el punto de enfrente al centro', () => {
    const p = projectToScreen({ x: 0, y: 0, z: -1 }, view, projection, viewport);
    expect(p).toEqual({ x: 200, y: 400, visible: true });
  });

  it('marca como no visible lo que está detrás de la cámara o fuera del encuadre', () => {
    expect(projectToScreen({ x: 0, y: 0, z: 1 }, view, projection, viewport).visible).toBe(false);
    expect(projectToScreen({ x: 3, y: 0, z: -1 }, view, projection, viewport).visible).toBe(false);
  });

  it('respeta la orientación de pantalla (Y hacia abajo)', () => {
    const p = projectToScreen({ x: 0.5, y: 0.5, z: -1 }, view, projection, viewport);
    expect(p.x).toBeCloseTo(300);
    expect(p.y).toBeCloseTo(200);
  });
});

describe('checkArMeasurement', () => {
  it('propone la medida redondeada al milímetro sin avisos en buenas condiciones', () => {
    const r = checkArMeasurement(point(0, 1, -1.5), point(0.8254, 1, -1.5));
    expect(r).toEqual({ ok: true, valueMm: 825, warnings: [] });
  });

  it('rechaza distancias demasiado cortas o largas', () => {
    expect(checkArMeasurement(point(0, 1, -1), point(0.05, 1, -1)).ok).toBe(false);
    expect(checkArMeasurement(point(0, 1, -1), point(9, 1, -1)).ok).toBe(false);
  });

  it('avisa si no se apuntó a una pared, se midió lejos o el punto se movía', () => {
    const r = checkArMeasurement(point(0, 1, -1, { surface: 'horizontal' }), point(1, 1, -1, { cameraDistanceMm: 3500, spreadMm: 25 }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.warnings).toHaveLength(3);
  });
});
