import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { applyHomography, invert, type Mat3, type Point } from '@/domain/geometry/homography';
import { calibrate, measureOnWall, MIN_CONTROL_MM, type CalibrationResult, type ReferenceRect } from '@/domain/measurements/calibration';
import { formatLength, parseLength } from '@/domain/units/length';
import { useData } from '@/data/DataProvider';
import type { PhotoRow, WallRow } from '@/data/model';
import { addPhotoDimension, deleteMeasurement, deletePhoto, resetCalibration, saveCalibration, type ManualSource, type StoredCalibration } from '@/data/repositories/photos';
import { useLiveQuery } from '@/data/useLiveQuery';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { ConfirmAction } from '@/ui/ConfirmAction';
import { Card, EmptyState, LoadingRows, Page } from '@/ui/Page';
import { TextField } from '@/ui/TextField';
import { ArMeasureButton } from './ArMeasureButton';
import { QUALITY } from './labels';
import { PhotoCanvas, type Handle, type Polyline } from './PhotoCanvas';
import { usePhotoUrl } from './usePhotoUrl';

const CORNER_NAMES = ['arriba a la izquierda', 'arriba a la derecha', 'abajo a la derecha', 'abajo a la izquierda'];
const CORNER_LABELS = ['1', '2', '3', '4'];
const ELECTRIC = '#148ace';
const CONTROL = '#f59e0b';
const MEASURE = '#22c55e';

export function PhotoScreen() {
  const { projectId = '', roomId = '', wallId = '', photoId = '' } = useParams();
  const { db } = useData();
  const data = useLiveQuery(async () => {
    const photo = await db.photos.get(photoId);
    const wall = await db.walls.get(wallId);
    const measurements = await db.measurements.where('photo_id').equals(photoId).toArray();
    return { photo: photo ?? null, wall: wall ?? null, measurements };
  }, [db, photoId, wallId]);
  const back = { to: `/proyectos/${projectId}/habitaciones/${roomId}/paredes/${wallId}`, label: data?.wall ? `Pared ${data.wall.label}` : 'Pared' };

  if (data === undefined) return <LoadingRows />;
  if (!data.photo || !data.wall) {
    return (
      <Page title="Foto no encontrada" back={back}>
        <EmptyState title="Esta foto no existe o se eliminó en otro dispositivo." />
      </Page>
    );
  }
  return <PhotoWorkspace photo={data.photo} wall={data.wall} measurements={data.measurements} back={back} />;
}

type Mode = 'view' | 'calibrate' | 'measure';

function PhotoWorkspace({
  photo,
  wall,
  measurements,
  back,
}: {
  readonly photo: PhotoRow;
  readonly wall: WallRow;
  readonly measurements: readonly { id: string; kind: string; value_mm: number; notes: string | null; image_points: unknown }[];
  readonly back: { to: string; label: string };
}) {
  const ctx = useData();
  const navigate = useNavigate();
  const url = usePhotoUrl(photo);
  const [mode, setMode] = useState<Mode>(photo.calibration_quality === 'uncalibrated' ? 'calibrate' : 'view');
  const quality = QUALITY[photo.calibration_quality];
  const homography = (photo.homography as Mat3 | null) ?? null;
  const inverse = useMemo(() => (homography ? invert(homography) : null), [homography]);
  const dimensions = measurements.filter((m) => m.kind === 'dimension');
  const controlByAr = (photo.calibration_points as unknown as StoredCalibration | null)?.sources?.control === 'ar';

  const overlay = useMemo<Polyline[]>(() => {
    if (!homography) return [];
    const stored = photo.calibration_points as unknown as StoredCalibration | null;
    const width = wall.length_mm ?? stored?.reference.widthMm;
    const height = wall.height_mm ?? stored?.reference.heightMm;
    if (!width || !height) return [];
    const toImg = (u: number, v: number) => applyHomography(homography, { x: u, y: v });
    const lines: Polyline[] = [{ points: [toImg(0, 0), toImg(width, 0), toImg(width, height), toImg(0, height)], closed: true, color: ELECTRIC, width: 3 }];
    for (let u = 500; u < width; u += 500) lines.push({ points: [toImg(u, 0), toImg(u, height)], color: '#ffffff', dash: true, width: 1 });
    for (let v = 500; v < height; v += 500) lines.push({ points: [toImg(0, v), toImg(width, v)], color: '#ffffff', dash: true, width: 1 });
    return lines;
  }, [homography, photo.calibration_points, wall.length_mm, wall.height_mm]);

  const savedLines: Polyline[] = dimensions
    .map((m) => m.image_points as Point[] | null)
    .filter((p): p is Point[] => Array.isArray(p) && p.length === 2)
    .map((points) => ({ points, color: MEASURE, width: 3 }));

  return (
    <Page
      title={`Foto de la pared ${wall.label}`}
      subtitle={<span className={`font-semibold ${quality.tone}`}>{quality.label}{photo.calibration_error_mm !== null && ` · error de control ${formatLength(photo.calibration_error_mm, 'mm')} mm`}{photo.calibration_error_mm !== null && controlByAr && ' (control medido con la cámara)'}</span>}
      back={back}
    >
      {url.status !== 'ready' ? (
        url.status === 'loading' ? <LoadingRows /> : <Alert tone="error">{url.message}</Alert>
      ) : mode === 'calibrate' ? (
        <CalibrationTool photo={photo} wall={wall} url={url.url} onDone={() => setMode('view')} />
      ) : mode === 'measure' && inverse ? (
        <MeasureTool photo={photo} url={url.url} inverse={inverse} overlay={overlay} saved={savedLines} onDone={() => setMode('view')} />
      ) : (
        <>
          <PhotoCanvas url={url.url} width={photo.width_px} height={photo.height_px} lines={[...overlay, ...savedLines]} ariaLabel="Foto de la pared" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMode('calibrate')} variant={photo.calibration_quality === 'uncalibrated' ? 'primary' : 'secondary'}>
              {photo.calibration_quality === 'uncalibrated' ? 'Calibrar foto' : 'Repetir calibración'}
            </Button>
            {inverse && photo.calibration_quality !== 'invalid' && <Button onClick={() => setMode('measure')}>Medir sobre la foto</Button>}
          </div>
          <p className="text-sm text-itrec-ink-soft">{quality.detail} {homography && 'La cuadrícula blanca marca cada 50 cm sobre la pared: si no encaja con la realidad, repite la calibración.'}</p>
        </>
      )}

      {dimensions.length > 0 && (
        <Card title="Medidas sobre esta foto">
          <ul className="flex flex-col gap-2">
            {dimensions.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-itrec-border px-4 py-2">
                <span>
                  <span className="font-semibold">{formatLength(m.value_mm)} cm</span> · {m.notes}
                </span>
                <Button variant="ghost" onClick={() => void deleteMeasurement(ctx, m.id)}>
                  Borrar
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-itrec-ink-soft">Calculadas sobre la foto calibrada (válidas solo en el plano de la pared). No sustituyen a la medición con cinta para cotas críticas.</p>
        </Card>
      )}

      <Card title="Opciones">
        <div className="flex flex-col gap-2">
          {photo.calibration_quality !== 'uncalibrated' && (
            <ConfirmAction label="Quitar calibración" question="¿Quitar la calibración de esta foto? Las medidas guardadas se conservan." confirmLabel="Quitar calibración" variant="secondary" onConfirm={() => resetCalibration(ctx, photo)} />
          )}
          <ConfirmAction
            label="Eliminar foto"
            question="¿Eliminar esta foto, su original y sus medidas? No se puede deshacer."
            confirmLabel="Eliminar foto"
            onConfirm={async () => {
              await deletePhoto(ctx, photo);
              void navigate(back.to, { replace: true });
            }}
          />
        </div>
      </Card>
    </Page>
  );
}

type RefMode = 'wall' | 'custom';

const AR_HINT = 'Medida con la cámara (RA): revisa el valor; puedes corregirlo a mano.';

function CalibrationTool({ photo, wall, url, onDone }: { readonly photo: PhotoRow; readonly wall: WallRow; readonly url: string; readonly onDone: () => void }) {
  const ctx = useData();
  const stored = photo.calibration_points as unknown as StoredCalibration | null;
  const wallMeasured = wall.length_mm !== null && wall.height_mm !== null;
  const [refMode, setRefMode] = useState<RefMode>(wallMeasured ? 'wall' : 'custom');
  const [refText, setRefText] = useState({
    width: stored && refMode === 'custom' ? formatLength(stored.reference.widthMm) : '',
    height: stored && refMode === 'custom' ? formatLength(stored.reference.heightMm) : '',
    u: stored?.reference.originU ? formatLength(stored.reference.originU) : '',
    v: stored?.reference.originV ? formatLength(stored.reference.originV) : '',
  });
  const [corners, setCorners] = useState<Point[]>(stored ? [...stored.corners] : []);
  const [control, setControl] = useState<Point[]>(stored ? [...stored.control.imagePoints] : []);
  const [controlText, setControlText] = useState(stored ? formatLength(stored.control.measuredMm) : '');
  const [sources, setSources] = useState<{ control: ManualSource; width: ManualSource; height: ManualSource }>({
    control: stored?.sources?.control ?? 'tape',
    width: stored?.sources?.width ?? 'tape',
    height: stored?.sources?.height ?? 'tape',
  });
  const setSource = (key: keyof typeof sources, value: ManualSource) => setSources((s) => ({ ...s, [key]: value }));
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const step = corners.length < 4 ? 'corners' : control.length < 2 ? 'control' : 'ready';
  const instruction =
    step === 'corners'
      ? `Toca la esquina ${CORNER_NAMES[corners.length]} de ${refMode === 'wall' ? 'la pared' : 'la referencia'} (${corners.length + 1} de 4). Amplía para marcar con precisión.`
      : step === 'control'
        ? `Marca ${control.length === 0 ? 'el primer' : 'el segundo'} extremo de una distancia que puedas medir con cinta, láser o la cámara (al menos ${MIN_CONTROL_MM / 10} cm), distinta de la referencia si es posible.`
        : 'Puedes arrastrar los puntos para ajustarlos. Después pulsa «Comprobar calibración».';

  function reference(): ReferenceRect | null {
    if (refMode === 'wall') return wallMeasured ? { widthMm: wall.length_mm as number, heightMm: wall.height_mm as number } : null;
    const w = parseLength(refText.width);
    const h = parseLength(refText.height);
    const u = parseLength(refText.u);
    const v = parseLength(refText.v);
    const next: Record<string, string> = {};
    if (!w.ok || w.mm === null) next['width'] = w.ok ? 'Escribe el ancho real.' : w.message;
    if (!h.ok || h.mm === null) next['height'] = h.ok ? 'Escribe el alto real.' : h.message;
    if (!u.ok) next['u'] = u.message;
    if (!v.ok) next['v'] = v.message;
    setErrors(next);
    if (Object.keys(next).length > 0 || !w.ok || !h.ok || !u.ok || !v.ok) return null;
    return { widthMm: w.mm as number, heightMm: h.mm as number, originU: u.mm ?? 0, originV: v.mm ?? 0 };
  }

  function check() {
    setResult(null);
    const ref = reference();
    const measured = parseLength(controlText);
    if (!measured.ok || measured.mm === null) {
      setErrors((e) => ({ ...e, control: measured.ok ? 'Escribe la distancia real medida.' : measured.message }));
      return;
    }
    if (!ref) return;
    setResult(calibrate({ reference: ref, corners: corners as [Point, Point, Point, Point], control: { imagePoints: control as [Point, Point], measuredMm: measured.mm } }));
  }

  async function save() {
    const ref = reference();
    const measured = parseLength(controlText);
    if (!ref || !result?.ok || !measured.ok || measured.mm === null) return;
    setSaving(true);
    const refSources = refMode === 'custom' ? { width: sources.width, height: sources.height } : {};
    await saveCalibration(ctx, photo, { reference: ref, corners, control: { imagePoints: control, measuredMm: measured.mm }, sources: { control: sources.control, ...refSources } }, result);
    setSaving(false);
    onDone();
  }

  const handles: Handle[] = [
    ...corners.map((p, i) => ({ id: `c${i}`, point: p, label: CORNER_LABELS[i] ?? '', color: ELECTRIC })),
    ...control.map((p, i) => ({ id: `k${i}`, point: p, label: i === 0 ? 'A' : 'B', color: CONTROL })),
  ];
  const lines: Polyline[] = [];
  if (corners.length >= 2) lines.push({ points: corners, closed: corners.length === 4, color: ELECTRIC, width: 2 });
  if (control.length === 2) lines.push({ points: control, color: CONTROL, width: 2 });

  return (
    <>
      <Card title="Referencia de medidas">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">Qué rectángulo vas a marcar</legend>
          <label className="flex min-h-12 items-center gap-3">
            <input type="radio" className="size-5" name="ref" checked={refMode === 'wall'} disabled={!wallMeasured} onChange={() => setRefMode('wall')} />
            <span>
              Pared completa {wallMeasured ? `(${formatLength(wall.length_mm)} × ${formatLength(wall.height_mm)} cm)` : '(mide antes la longitud y la altura de la pared)'}
            </span>
          </label>
          <label className="flex min-h-12 items-center gap-3">
            <input type="radio" className="size-5" name="ref" checked={refMode === 'custom'} onChange={() => setRefMode('custom')} />
            <span>Otro rectángulo de medidas conocidas (puerta, ventana, azulejos…)</span>
          </label>
        </fieldset>
        {refMode === 'custom' && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <TextField
                label="Ancho real (cm)"
                inputMode="decimal"
                value={refText.width}
                error={errors['width']}
                hint={sources.width === 'ar' ? AR_HINT : undefined}
                onChange={(e) => {
                  setSource('width', 'tape');
                  setRefText((t) => ({ ...t, width: e.target.value }));
                }}
              />
              <ArMeasureButton
                what="el ancho de la referencia"
                onMeasured={(mm) => {
                  setResult(null);
                  setSource('width', 'ar');
                  setRefText((t) => ({ ...t, width: formatLength(mm) }));
                }}
              />
            </div>
            <div className="flex flex-col gap-2">
              <TextField
                label="Alto real (cm)"
                inputMode="decimal"
                value={refText.height}
                error={errors['height']}
                hint={sources.height === 'ar' ? AR_HINT : undefined}
                onChange={(e) => {
                  setSource('height', 'tape');
                  setRefText((t) => ({ ...t, height: e.target.value }));
                }}
              />
              <ArMeasureButton
                what="el alto de la referencia"
                onMeasured={(mm) => {
                  setResult(null);
                  setSource('height', 'ar');
                  setRefText((t) => ({ ...t, height: formatLength(mm) }));
                }}
              />
            </div>
            <TextField label="Distancia desde el borde izquierdo de la pared (cm)" inputMode="decimal" hint="Opcional: sitúa las medidas en la pared" value={refText.u} error={errors['u']} onChange={(e) => setRefText((t) => ({ ...t, u: e.target.value }))} />
            <TextField label="Altura desde el suelo (cm)" inputMode="decimal" hint="Opcional; una puerta empieza en 0" value={refText.v} error={errors['v']} onChange={(e) => setRefText((t) => ({ ...t, v: e.target.value }))} />
          </div>
        )}
      </Card>

      <p role="status" className="rounded-lg border border-itrec-electric/40 bg-itrec-surface p-3 text-sm font-medium text-itrec-ink">
        {instruction}
      </p>
      <PhotoCanvas
        url={url}
        width={photo.width_px}
        height={photo.height_px}
        handles={handles}
        lines={lines}
        ariaLabel="Foto para calibrar"
        onTap={(p) => {
          setResult(null);
          if (corners.length < 4) setCorners((c) => [...c, p]);
          else if (control.length < 2) setControl((c) => [...c, p]);
        }}
        onMoveHandle={(id, p) => {
          setResult(null);
          const i = Number(id.slice(1));
          if (id.startsWith('c')) setCorners((c) => c.map((q, j) => (j === i ? p : q)));
          else setControl((c) => c.map((q, j) => (j === i ? p : q)));
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={corners.length + control.length === 0}
          onClick={() => {
            setResult(null);
            if (control.length > 0) setControl((c) => c.slice(0, -1));
            else setCorners((c) => c.slice(0, -1));
          }}
        >
          Deshacer último punto
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
      </div>

      {step === 'ready' && (
        <Card title="Comprobación">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <TextField
              label="Distancia real entre A y B (cm)"
              inputMode="decimal"
              value={controlText}
              error={errors['control']}
              hint={sources.control === 'ar' ? AR_HINT : 'Medida con cinta o láser, o con la cámara si tu móvil lo permite'}
              onChange={(e) => {
                setSource('control', 'tape');
                setResult(null);
                setControlText(e.target.value);
              }}
              className="flex-1"
            />
            <ArMeasureButton
              what="la distancia entre A y B"
              onMeasured={(mm) => {
                setResult(null);
                setSource('control', 'ar');
                setControlText(formatLength(mm));
              }}
            />
            <Button onClick={check}>Comprobar calibración</Button>
          </div>
          {result && !result.ok && (
            <div className="mt-3">
              <Alert tone="error">{result.message}</Alert>
            </div>
          )}
          {result?.ok && (
            <div className="mt-3 flex flex-col gap-3">
              <Alert tone={result.quality === 'good' ? 'success' : 'error'}>
                <span className={`font-semibold ${QUALITY[result.quality].tone}`}>{QUALITY[result.quality].label}.</span> Sobre la foto, A–B mide {formatLength(result.controlComputedMm)} cm; {sources.control === 'ar' ? 'con la cámara' : 'con cinta'}, {controlText} cm. Error: {formatLength(result.errorMm, 'mm')} mm. {QUALITY[result.quality].detail}
              </Alert>
              {sources.control === 'ar' && (
                <Alert tone="warning">
                  La distancia de control se ha medido con la cámara, cuya precisión es orientativa (±1–3 cm). El error indicado compara la foto con esa medida, no con una cinta: para cotas críticas, comprueba con cinta o láser.
                  {refMode === 'custom' && (sources.width === 'ar' || sources.height === 'ar') && ' La referencia también se midió con la cámara, así que la comprobación no es independiente.'}
                </Alert>
              )}
              <Button loading={saving} onClick={() => void save()} className="w-fit">
                Guardar calibración
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

function MeasureTool({
  photo,
  url,
  inverse,
  overlay,
  saved,
  onDone,
}: {
  readonly photo: PhotoRow;
  readonly url: string;
  readonly inverse: Mat3;
  readonly overlay: readonly Polyline[];
  readonly saved: readonly Polyline[];
  readonly onDone: () => void;
}) {
  const ctx = useData();
  const [points, setPoints] = useState<Point[]>([]);
  const [label, setLabel] = useState('');
  const value = points.length === 2 ? measureOnWall(inverse, points[0] as Point, points[1] as Point) : null;

  return (
    <>
      <p role="status" className="rounded-lg border border-itrec-electric/40 bg-itrec-surface p-3 text-sm font-medium">
        {value === null ? `Toca ${points.length === 0 ? 'el primer' : 'el segundo'} punto de la medida. Solo es válida sobre el plano de la pared.` : `Medida: ${formatLength(value)} cm. Arrastra los puntos para ajustarla.`}
      </p>
      <PhotoCanvas
        url={url}
        width={photo.width_px}
        height={photo.height_px}
        ariaLabel="Foto para medir"
        lines={[...overlay, ...saved, ...(points.length === 2 ? [{ points, color: MEASURE, width: 3 }] : [])]}
        handles={points.map((p, i) => ({ id: String(i), point: p, label: i === 0 ? 'A' : 'B', color: MEASURE }))}
        onTap={(p) => setPoints((ps) => (ps.length >= 2 ? [p] : [...ps, p]))}
        onMoveHandle={(id, p) => setPoints((ps) => ps.map((q, i) => (String(i) === id ? p : q)))}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField label="Qué mides" value={label} onChange={(e) => setLabel(e.target.value)} hint="Por ejemplo: ancho del hueco de la ventana" className="flex-1" />
        <Button
          disabled={value === null}
          onClick={async () => {
            if (value === null) return;
            await addPhotoDimension(ctx, photo, points as [Point, Point], value, label);
            setPoints([]);
            setLabel('');
          }}
        >
          Guardar medida
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Terminar
        </Button>
      </div>
    </>
  );
}
