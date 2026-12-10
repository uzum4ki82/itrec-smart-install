import { checkPhotoFile } from '@/domain/measurements/photoFile';
import type { CalibrationResult, ReferenceRect } from '@/domain/measurements/calibration';
import type { Point } from '@/domain/geometry/homography';
import type { MeasurementRow, PhotoRow } from '@/data/model';
import { processImage } from '@/data/photos/imageProcessing';
import { deleteLocal, insertLocal, updateLocal, type RemoteFile } from '@/data/sync/mutations';
import { baseFields, newId, type RepoContext } from './common';

export type AddPhotoResult = { readonly ok: true; readonly photo: PhotoRow } | { readonly ok: false; readonly message: string };

/** Guarda una foto en el dispositivo (original intacto + copia de trabajo) y la deja en cola de subida. */
export async function addPhoto({ db, userId }: RepoContext, input: { wallId: string; projectId: string; file: File }): Promise<AddPhotoResult> {
  const check = checkPhotoFile(input.file);
  if (!check.ok) return check;
  let processed;
  try {
    processed = await processImage(input.file);
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'No se pudo leer la foto.' };
  }
  const id = newId();
  const base = `${userId}/${input.projectId}/${id}`;
  const photo: PhotoRow = {
    ...baseFields(userId),
    id,
    wall_id: input.wallId,
    storage_path_original: `${base}/original.${check.ext}`,
    storage_path_derived: `${base}/trabajo.jpg`,
    mime_type: check.type,
    width_px: processed.width,
    height_px: processed.height,
    rotation_deg: 0,
    crop: null,
    homography: null,
    calibration_points: null,
    calibration_error_mm: null,
    calibration_quality: 'uncalibrated',
    captured_at: input.file.lastModified ? new Date(input.file.lastModified).toISOString() : null,
    notes: null,
  };
  try {
    await db.transaction('rw', db.photos, db.files, db.outbox, async () => {
      await db.files.bulkAdd([
        { path: photo.storage_path_original, bucket: 'photos-original', rowId: id, blob: input.file, contentType: check.type, uploaded: false },
        { path: photo.storage_path_derived as string, bucket: 'photos-derived', rowId: id, blob: processed.derived, contentType: 'image/jpeg', uploaded: false },
      ]);
      await insertLocal(db, 'photos', photo);
    });
  } catch (cause) {
    const quota = cause instanceof Error && /quota/i.test(cause.name + cause.message);
    return { ok: false, message: quota ? 'No queda espacio en el dispositivo para guardar la foto.' : 'No se pudo guardar la foto en el dispositivo.' };
  }
  return { ok: true, photo };
}

export function photoFiles(photo: Pick<PhotoRow, 'storage_path_original' | 'storage_path_derived'>): RemoteFile[] {
  const files: RemoteFile[] = [{ bucket: 'photos-original', path: photo.storage_path_original }];
  if (photo.storage_path_derived) files.push({ bucket: 'photos-derived', path: photo.storage_path_derived });
  return files;
}

export async function deletePhoto({ db }: RepoContext, photo: PhotoRow): Promise<void> {
  const measurementIds = (await db.measurements.where('photo_id').equals(photo.id).primaryKeys()) as string[];
  await deleteLocal(db, 'photos', photo.id, [{ table: 'measurements', ids: measurementIds }], photoFiles(photo));
}

/** Datos de calibración guardados con la foto, en px del original orientado. */
/** Cómo se obtuvo una medida real: cinta/láser escrita a mano o cámara en realidad aumentada. */
export type ManualSource = 'tape' | 'ar';

export interface StoredCalibration {
  readonly reference: ReferenceRect;
  readonly corners: readonly Point[];
  readonly control: { readonly imagePoints: readonly Point[]; readonly measuredMm: number };
  /** Origen de cada medida introducida (ausente en calibraciones anteriores = cinta). */
  readonly sources?: { readonly control: ManualSource; readonly width?: ManualSource; readonly height?: ManualSource };
}

export async function saveCalibration(
  { db, userId }: RepoContext,
  photo: PhotoRow,
  data: StoredCalibration,
  result: Extract<CalibrationResult, { ok: true }>,
): Promise<void> {
  await db.transaction('rw', db.photos, db.measurements, db.outbox, async () => {
    const old = await db.measurements.where('photo_id').equals(photo.id).filter((m) => m.kind === 'control').toArray();
    for (const m of old) await deleteLocal(db, 'measurements', m.id);
    await updateLocal(db, 'photos', photo.id, {
      homography: [...result.homography],
      calibration_points: data as unknown as PhotoRow['calibration_points'],
      calibration_error_mm: result.errorMm,
      calibration_quality: result.quality,
    });
    const control: MeasurementRow = {
      ...baseFields(userId),
      id: newId(),
      wall_id: photo.wall_id,
      photo_id: photo.id,
      kind: 'control',
      value_mm: data.control.measuredMm,
      image_points: data.control.imagePoints as unknown as MeasurementRow['image_points'],
      source: data.sources?.control === 'ar' ? 'ar' : 'tape',
      notes: `${data.sources?.control === 'ar' ? 'Medida con la cámara (RA) y aceptada por el instalador. ' : ''}Calculado sobre la foto: ${result.controlComputedMm} mm`,
    };
    await insertLocal(db, 'measurements', control);
  });
}

export function resetCalibration({ db }: RepoContext, photo: PhotoRow): Promise<void> {
  return updateLocal(db, 'photos', photo.id, { homography: null, calibration_points: null, calibration_error_mm: null, calibration_quality: 'uncalibrated' });
}

/** Guarda una cota medida sobre la foto calibrada (cálculo geométrico, no cinta). */
export async function addPhotoDimension({ db, userId }: RepoContext, photo: PhotoRow, points: readonly [Point, Point], valueMm: number, label: string): Promise<void> {
  const row: MeasurementRow = {
    ...baseFields(userId),
    id: newId(),
    wall_id: photo.wall_id,
    photo_id: photo.id,
    kind: 'dimension',
    value_mm: Math.round(valueMm * 10) / 10,
    image_points: points as unknown as MeasurementRow['image_points'],
    source: 'other',
    notes: label.trim() || 'Medida sobre foto calibrada',
  };
  await insertLocal(db, 'measurements', row);
}

export function deleteMeasurement({ db }: RepoContext, id: string): Promise<void> {
  return deleteLocal(db, 'measurements', id);
}
