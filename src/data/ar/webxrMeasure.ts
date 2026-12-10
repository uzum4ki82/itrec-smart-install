import {
  averagePoint,
  checkArMeasurement,
  distance3,
  projectToScreen,
  spreadMm,
  STABLE_SAMPLES,
  surfaceKind,
  type ArMeasurementCheck,
  type ArPointInfo,
  type Quat,
  type Vec3,
} from '@/domain/measurements/arMeasure';

/**
 * Servicio de medición con la cámara (WebXR «immersive-ar» + «hit-test» + «dom-overlay»).
 * Disponible en Chrome para Android con ARCore (Servicios de Google Play para RA).
 *
 * Solo se usa un subconjunto mínimo de WebXR; los tipos se declaran aquí para no añadir
 * la dependencia @types/webxr. El seguimiento lo hace ARCore; este módulo recoge los puntos
 * del hit-test y delega todo el cálculo en el dominio (arMeasure.ts).
 */

interface XrRigidTransformLike {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly inverse: { readonly matrix: ArrayLike<number> };
}
interface XrPoseLike {
  readonly transform: XrRigidTransformLike;
}
interface XrViewLike {
  readonly projectionMatrix: ArrayLike<number>;
  readonly transform: XrRigidTransformLike;
}
interface XrViewerPoseLike extends XrPoseLike {
  readonly views: readonly XrViewLike[];
}
type XrSpaceLike = object;
type XrHitTestSourceLike = { cancel?: () => void };
interface XrHitTestResultLike {
  getPose(base: XrSpaceLike): XrPoseLike | null | undefined;
}
export interface XrFrameLike {
  getViewerPose(space: XrSpaceLike): XrViewerPoseLike | null | undefined;
  getHitTestResults(source: XrHitTestSourceLike): readonly XrHitTestResultLike[];
}
export interface XrSessionLike {
  requestReferenceSpace(type: 'local' | 'viewer'): Promise<XrSpaceLike>;
  requestHitTestSource?(options: { space: XrSpaceLike }): Promise<XrHitTestSourceLike> | undefined;
  requestAnimationFrame(callback: (time: number, frame: XrFrameLike) => void): number;
  updateRenderState(state: { baseLayer: unknown }): unknown;
  addEventListener(type: 'end', listener: () => void): void;
  end(): Promise<void>;
}
export interface XrSystemLike {
  isSessionSupported(mode: 'immersive-ar'): Promise<boolean>;
  requestSession(
    mode: 'immersive-ar',
    init: { requiredFeatures: string[]; optionalFeatures?: string[]; domOverlay?: { root: Element } },
  ): Promise<XrSessionLike>;
}

/** Capa de dibujo: la cámara la compone el navegador; solo hay que limpiar a transparente. */
export interface ArRenderer {
  readonly layer: unknown;
  clear(): void;
}

export type ArSupport = 'supported' | 'unsupported' | 'insecure';

export function getXr(): XrSystemLike | undefined {
  return (globalThis.navigator as unknown as { xr?: XrSystemLike } | undefined)?.xr;
}

/** Detecta si este navegador puede abrir una sesión de RA. Nunca lanza error. */
export async function detectArSupport(xr: XrSystemLike | undefined = getXr(), secure = globalThis.isSecureContext !== false): Promise<ArSupport> {
  if (!secure) return 'insecure';
  if (!xr) return 'unsupported';
  try {
    return (await xr.isSessionSupported('immersive-ar')) ? 'supported' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export type ArPhase = 'starting' | 'searching' | 'aiming' | 'review' | 'ended';

export interface ArScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface ArState {
  readonly phase: ArPhase;
  /** Hay superficie bajo el punto de mira. */
  readonly hit: { readonly surface: ArPointInfo['surface']; readonly cameraDistanceMm: number; readonly stable: boolean } | null;
  readonly points: readonly ArPointInfo[];
  /** Distancia en vivo de A al punto de mira (mm), mientras se busca B. */
  readonly liveMm: number | null;
  readonly screenPoints: readonly ArScreenPoint[];
  readonly result: ArMeasurementCheck | null;
}

export interface ArMeasureController {
  /** Fija el punto bajo el punto de mira (promediando las últimas muestras). Devuelve false si no hay superficie. */
  fixPoint(): boolean;
  undo(): void;
  end(): Promise<void>;
}

export interface StartOptions {
  readonly xr: XrSystemLike;
  readonly overlayRoot: HTMLElement;
  readonly onState: (state: ArState) => void;
  readonly onEnd: () => void;
  readonly createRenderer?: (session: XrSessionLike) => ArRenderer;
}

/** Muestras mínimas para fijar un punto y salto (mm) entre fotogramas que reinicia el promedio. */
const MIN_SAMPLES = 5;
const JUMP_MM = 30;

const INITIAL: ArState = { phase: 'starting', hit: null, points: [], liveMm: null, screenPoints: [], result: null };

/** Inicia la sesión de RA. Debe llamarse dentro del gesto del usuario (pulsación). */
export async function startArMeasure(options: StartOptions): Promise<ArMeasureController> {
  const { xr, overlayRoot, onState, onEnd } = options;
  const session = await xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test', 'local', 'dom-overlay'],
    domOverlay: { root: overlayRoot },
  });
  let ended = false;
  session.addEventListener('end', () => {
    ended = true;
    hitSource?.cancel?.();
    onEnd();
  });
  let hitSource: XrHitTestSourceLike | undefined;
  try {
    const renderer = (options.createRenderer ?? createWebGlRenderer)(session);
    await session.updateRenderState({ baseLayer: renderer.layer });
    const local = await session.requestReferenceSpace('local');
    const viewer = await session.requestReferenceSpace('viewer');
    hitSource = await session.requestHitTestSource?.({ space: viewer });
    if (!hitSource) throw new Error('hit-test no disponible');
    const source = hitSource;

    let state: ArState = { ...INITIAL, phase: 'searching' };
    let samples: Vec3[] = [];
    let current: { position: Vec3; surface: ArPointInfo['surface']; cameraDistanceMm: number } | null = null;
    let lastEmit = 0;

    const emit = (next: ArState, force = false) => {
      state = next;
      const now = performance.now();
      if (force || now - lastEmit > 50) {
        lastEmit = now;
        onState(state);
      }
    };
    emit(state, true);

    const onFrame = (_time: number, frame: XrFrameLike) => {
      if (ended) return;
      session.requestAnimationFrame(onFrame);
      renderer.clear();
      const pose = frame.getViewerPose(local);
      const hitPose = frame.getHitTestResults(source)[0]?.getPose(local) ?? null;
      if (pose && hitPose) {
        const position = hitPose.transform.position;
        current = {
          position: { x: position.x, y: position.y, z: position.z },
          surface: surfaceKind(hitPose.transform.orientation),
          cameraDistanceMm: Math.round(distance3(position, pose.transform.position) * 1000),
        };
        // Si el punto de mira salta (el usuario ha movido el móvil), se empieza a promediar de nuevo.
        const last = samples.at(-1);
        if (last && distance3(last, current.position) * 1000 > JUMP_MM) samples = [];
        samples = [...samples, current.position].slice(-STABLE_SAMPLES);
      } else {
        current = null;
        samples = [];
      }
      const view = pose?.views[0];
      const viewport = { width: overlayRoot.clientWidth || window.innerWidth, height: overlayRoot.clientHeight || window.innerHeight };
      const screenPoints = view ? state.points.map((p) => projectToScreen(p.position, view.transform.inverse.matrix, view.projectionMatrix, viewport)) : [];
      const first = state.points[0];
      const liveMm = state.points.length === 1 && first && current ? Math.round(distance3(first.position, current.position) * 1000) : null;
      const phase: ArPhase = state.points.length >= 2 ? 'review' : current ? 'aiming' : 'searching';
      const hit = current ? { surface: current.surface, cameraDistanceMm: current.cameraDistanceMm, stable: samples.length >= MIN_SAMPLES } : null;
      emit({ ...state, phase, hit, liveMm, screenPoints });
    };
    session.requestAnimationFrame(onFrame);

    return {
      fixPoint() {
        if (!current || samples.length < MIN_SAMPLES || state.points.length >= 2) return false;
        const position = averagePoint(samples) ?? current.position;
        const point: ArPointInfo = { position, surface: current.surface, cameraDistanceMm: current.cameraDistanceMm, spreadMm: spreadMm(samples) };
        const points = [...state.points, point];
        const [a, b] = points;
        const result = a && b ? checkArMeasurement(a, b) : null;
        emit({ ...state, points, result, phase: points.length >= 2 ? 'review' : state.phase }, true);
        return true;
      },
      undo() {
        emit({ ...state, points: state.points.slice(0, -1), result: null, phase: 'aiming' }, true);
      },
      async end() {
        if (!ended) await session.end().catch(() => undefined);
      },
    };
  } catch (error) {
    await session.end().catch(() => undefined);
    throw error;
  }
}

function createWebGlRenderer(session: XrSessionLike): ArRenderer {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { xrCompatible: true, alpha: true }) as WebGLRenderingContext | null;
  const Layer = (globalThis as unknown as { XRWebGLLayer?: new (s: XrSessionLike, g: WebGLRenderingContext) => { framebuffer: WebGLFramebuffer | null } }).XRWebGLLayer;
  if (!gl || !Layer) throw new Error('WebGL para RA no disponible');
  const layer = new Layer(session, gl);
  return {
    layer,
    clear() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}

/** Mensaje legible cuando no se puede abrir la cámara en modo RA. */
export function arStartErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'No se ha dado permiso para usar la cámara en modo realidad aumentada.';
  if (name === 'NotSupportedError') return 'Este móvil o navegador no permite medir con la cámara. Usa la cinta o el láser.';
  return 'No se pudo iniciar la medición con la cámara. Comprueba que «Servicios de Google Play para RA» está instalado y actualizado, o usa la cinta.';
}
