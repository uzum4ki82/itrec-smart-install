import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { arStartErrorMessage, detectArSupport, getXr, startArMeasure, type ArMeasureController, type ArState, type ArSupport } from '@/data/ar/webxrMeasure';
import { formatLength } from '@/domain/units/length';
import { Button } from '@/ui/Button';

/** Comprueba una sola vez por carga si el navegador admite RA. */
let supportPromise: Promise<ArSupport> | null = null;
export function useArSupport(): ArSupport | 'checking' {
  const [support, setSupport] = useState<ArSupport | 'checking'>('checking');
  useEffect(() => {
    let alive = true;
    supportPromise ??= detectArSupport();
    void supportPromise.then((s) => alive && setSupport(s));
    return () => {
      alive = false;
    };
  }, []);
  return support;
}

const SURFACE: Record<NonNullable<ArState['hit']>['surface'], string> = {
  vertical: 'pared',
  horizontal: 'suelo o techo',
  inclined: 'superficie inclinada',
};

/**
 * Botón «Medir con la cámara». Solo aparece si el móvil admite RA (Chrome Android + ARCore).
 * La medida se propone al instalador, que la acepta o la repite; nunca se guarda sola.
 */
export function ArMeasureButton({ what, onMeasured }: { readonly what: string; readonly onMeasured: (valueMm: number) => void }) {
  const support = useArSupport();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const controller = useRef<ArMeasureController | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ArState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => void controller.current?.end(), []);

  if (support !== 'supported') return null;

  function start() {
    const root = rootRef.current;
    const xr = getXr();
    if (!root || !xr) return;
    setError(null);
    setState(null);
    setOpen(true);
    // requestSession debe ejecutarse dentro de la pulsación: no esperar a un efecto.
    startArMeasure({
      xr,
      overlayRoot: root,
      onState: setState,
      onEnd: () => {
        controller.current = null;
        setOpen(false);
      },
    })
      .then((c) => {
        controller.current = c;
      })
      .catch((e: unknown) => {
        setOpen(false);
        setError(arStartErrorMessage(e));
      });
  }

  function close() {
    void controller.current?.end();
    setOpen(false);
  }

  const result = state?.result ?? null;
  const pointsCount = state?.points.length ?? 0;

  return (
    <>
      <Button variant="secondary" onClick={start} aria-label={`Medir ${what} con la cámara`}>
        Medir con la cámara
      </Button>
      {error && (
        <p role="alert" className="text-sm font-medium text-state-error">
          {error}
        </p>
      )}
      {createPortal(
        <div
          ref={rootRef}
          className="fixed inset-0 z-50 text-white"
          style={{ display: open ? 'block' : 'none', background: 'transparent' }}
          data-testid="ar-overlay"
        >
          <BeforeXrSelectGuard rootRef={rootRef} />
          {/* Punto de mira fijo en el centro: el hit-test sale de aquí. */}
          {!result && (
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2">
              <div className={`absolute inset-0 rounded-full border-2 ${state?.hit ? 'border-itrec-electric-300' : 'border-white/60'}`} />
              <div className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
            </div>
          )}
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
            {state && state.screenPoints.length === 2 && state.screenPoints.every((p) => p.visible) && (
              <line x1={state.screenPoints[0]?.x} y1={state.screenPoints[0]?.y} x2={state.screenPoints[1]?.x} y2={state.screenPoints[1]?.y} stroke="#f59e0b" strokeWidth="3" />
            )}
            {state?.screenPoints.map((p, i) =>
              p.visible ? (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r="9" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
                  <text x={p.x + 12} y={p.y - 12} fill="#fff" fontSize="16" fontWeight="700">
                    {i === 0 ? 'A' : 'B'}
                  </text>
                </g>
              ) : null,
            )}
          </svg>

          <div className="absolute inset-x-0 top-0 bg-itrec-navy/85 p-4 pt-[max(1rem,env(safe-area-inset-top))]" role="status">
            <p className="text-base font-semibold">Medir {what}</p>
            <p className="text-sm">
              {!state || state.phase === 'starting'
                ? 'Iniciando la cámara…'
                : state.phase === 'searching'
                  ? 'Mueve el móvil despacio delante de la pared hasta que el círculo se ilumine. Las paredes lisas y blancas cuestan más: busca zonas con textura o buena luz.'
                  : result
                    ? 'Revisa la medida.'
                    : `Apunta con el círculo al ${pointsCount === 0 ? 'primer' : 'segundo'} extremo y pulsa «Fijar punto ${pointsCount === 0 ? 'A' : 'B'}». Mantén el móvil quieto.`}
            </p>
            {state?.hit && !result && (
              <p className="text-xs text-itrec-electric-300">
                Superficie: {SURFACE[state.hit.surface]} · a {formatLength(state.hit.cameraDistanceMm)} cm
              </p>
            )}
            {state?.liveMm != null && !result && <p className="mt-1 text-2xl font-bold">{formatLength(state.liveMm)} cm</p>}
          </div>

          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-itrec-navy/85 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {result ? (
              result.ok ? (
                <>
                  <p className="text-3xl font-bold">{formatLength(result.valueMm)} cm</p>
                  <p className="text-sm">Medida con la cámara (RA). Precisión orientativa ±1–3 cm: compruébala si la cota es crítica.</p>
                  {result.warnings.map((w) => (
                    <p key={w} className="text-sm font-medium text-amber-300">
                      {w}
                    </p>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => {
                        onMeasured(result.valueMm);
                        close();
                      }}
                    >
                      Usar esta medida
                    </Button>
                    <Button variant="secondary" onClick={() => controller.current?.undo()}>
                      Repetir punto B
                    </Button>
                    <Button variant="ghost" className="text-white" onClick={close}>
                      Cancelar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-amber-300">{result.message}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => controller.current?.undo()}>
                      Repetir punto B
                    </Button>
                    <Button variant="ghost" className="text-white" onClick={close}>
                      Cancelar
                    </Button>
                  </div>
                </>
              )
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button disabled={!state?.hit?.stable} onClick={() => controller.current?.fixPoint()} className="flex-1">
                  Fijar punto {pointsCount === 0 ? 'A' : 'B'}
                </Button>
                {pointsCount > 0 && (
                  <Button variant="secondary" onClick={() => controller.current?.undo()}>
                    Deshacer
                  </Button>
                )}
                <Button variant="ghost" className="text-white" onClick={close}>
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** Evita que tocar la capa de botones dispare también una selección en la escena de RA. */
function BeforeXrSelectGuard({ rootRef }: { readonly rootRef: React.RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const stop = (e: Event) => e.preventDefault();
    root.addEventListener('beforexrselect', stop);
    return () => root.removeEventListener('beforexrselect', stop);
  }, [rootRef]);
  return null;
}
