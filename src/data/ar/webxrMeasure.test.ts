import { afterEach, describe, expect, it, vi } from 'vitest';
import { arStartErrorMessage, detectArSupport, startArMeasure, type ArState, type XrFrameLike, type XrSessionLike, type XrSystemLike } from './webxrMeasure';

const h = Math.SQRT1_2;
const WALL = { x: h, y: 0, z: 0, w: h }; // normal horizontal → pared
const IDENTITY_MATRIX = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const PROJECTION = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.002, -1, 0, 0, -0.2002, 0];

/** Sesión de RA simulada: cada llamada a step() entrega un fotograma con el punto de mira en `aim`. */
function fakeXr() {
  let frameCb: ((t: number, f: XrFrameLike) => void) | null = null;
  let endListener: (() => void) | null = null;
  let aim: { x: number; y: number; z: number } | null = null;
  const requested: unknown[] = [];
  const session: XrSessionLike = {
    requestReferenceSpace: (type) => Promise.resolve({ type }),
    requestHitTestSource: () => Promise.resolve({ cancel: vi.fn() }),
    requestAnimationFrame: (cb) => {
      frameCb = cb;
      return 1;
    },
    updateRenderState: () => undefined,
    addEventListener: (_type, l) => {
      endListener = l;
    },
    end: vi.fn(() => {
      endListener?.();
      return Promise.resolve();
    }),
  };
  const xr: XrSystemLike = {
    isSessionSupported: () => Promise.resolve(true),
    requestSession: (mode, init) => {
      requested.push({ mode, init });
      return Promise.resolve(session);
    },
  };
  const frame: XrFrameLike = {
    getViewerPose: () => ({
      transform: { position: { x: 0, y: 1, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 }, inverse: { matrix: IDENTITY_MATRIX } },
      views: [{ projectionMatrix: PROJECTION, transform: { position: { x: 0, y: 1, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 }, inverse: { matrix: IDENTITY_MATRIX } } }],
    }),
    getHitTestResults: () =>
      aim ? [{ getPose: () => ({ transform: { position: aim as { x: number; y: number; z: number }, orientation: WALL, inverse: { matrix: IDENTITY_MATRIX } } }) }] : [],
  };
  return {
    xr,
    session,
    requested,
    aimAt: (p: { x: number; y: number; z: number } | null) => {
      aim = p;
    },
    step: (n = 1) => {
      for (let i = 0; i < n; i++) frameCb?.(0, frame);
    },
  };
}

const overlayRoot = { clientWidth: 400, clientHeight: 800 } as HTMLElement;
const renderer = () => ({ layer: {}, clear: vi.fn() });

afterEach(() => vi.restoreAllMocks());

describe('detectArSupport', () => {
  it('detecta soporte, falta de soporte, errores y contexto inseguro', async () => {
    expect(await detectArSupport(fakeXr().xr, true)).toBe('supported');
    expect(await detectArSupport(undefined, true)).toBe('unsupported');
    expect(await detectArSupport({ isSessionSupported: () => Promise.reject(new Error('x')), requestSession: () => Promise.reject(new Error('x')) }, true)).toBe('unsupported');
    expect(await detectArSupport(fakeXr().xr, false)).toBe('insecure');
  });
});

describe('startArMeasure', () => {
  it('pide hit-test y dom-overlay, mide entre dos puntos fijados y permite repetir B', async () => {
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 100));
    const fake = fakeXr();
    const states: ArState[] = [];
    const c = await startArMeasure({ xr: fake.xr, overlayRoot, onState: (s) => states.push(s), onEnd: vi.fn(), createRenderer: renderer });
    expect(fake.requested[0]).toMatchObject({ mode: 'immersive-ar', init: { requiredFeatures: ['hit-test', 'local', 'dom-overlay'], domOverlay: { root: overlayRoot } } });

    fake.step();
    expect(states.at(-1)?.phase).toBe('searching');
    expect(c.fixPoint()).toBe(false);

    fake.aimAt({ x: 0, y: 1, z: -1.5 });
    fake.step(10);
    expect(states.at(-1)?.phase).toBe('aiming');
    expect(states.at(-1)?.hit).toEqual({ surface: 'vertical', cameraDistanceMm: 1500, stable: true });
    expect(c.fixPoint()).toBe(true);

    fake.aimAt({ x: 0.6, y: 1, z: -1.5 });
    fake.step(2);
    expect(states.at(-1)?.hit?.stable).toBe(false);
    expect(c.fixPoint()).toBe(false);
    fake.step(3);
    expect(states.at(-1)?.liveMm).toBe(600);
    expect(states.at(-1)?.screenPoints[0]?.visible).toBe(true);
    expect(c.fixPoint()).toBe(true);
    expect(states.at(-1)?.phase).toBe('review');
    expect(states.at(-1)?.result).toEqual({ ok: true, valueMm: 600, warnings: [] });

    c.undo();
    expect(states.at(-1)?.points).toHaveLength(1);
    expect(states.at(-1)?.result).toBeNull();
  });

  it('cierra la sesión al terminar y avisa', async () => {
    const fake = fakeXr();
    const onEnd = vi.fn();
    const c = await startArMeasure({ xr: fake.xr, overlayRoot, onState: vi.fn(), onEnd, createRenderer: renderer });
    await c.end();
    expect(fake.session.end).toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalled();
  });

  it('cierra la sesión si el móvil no ofrece hit-test', async () => {
    const fake = fakeXr();
    delete (fake.session as { requestHitTestSource?: unknown }).requestHitTestSource;
    await expect(startArMeasure({ xr: fake.xr, overlayRoot, onState: vi.fn(), onEnd: vi.fn(), createRenderer: renderer })).rejects.toThrow();
    expect(fake.session.end).toHaveBeenCalled();
  });
});

describe('arStartErrorMessage', () => {
  it('explica permisos denegados y falta de soporte', () => {
    expect(arStartErrorMessage(Object.assign(new Error(''), { name: 'NotAllowedError' }))).toMatch(/permiso/);
    expect(arStartErrorMessage(Object.assign(new Error(''), { name: 'NotSupportedError' }))).toMatch(/cinta/);
    expect(arStartErrorMessage(new Error('x'))).toMatch(/Google Play para RA/);
  });
});
