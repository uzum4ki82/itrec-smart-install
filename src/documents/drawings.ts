import { applyHomography, type Mat3, type Point } from '@/domain/geometry/homography';
import type { RoomLayout, WallGeometry } from '@/domain/installation/roomLayout';
import type { PathPoint } from '@/domain/installation/routePath';
import { developedPoint, elevationFrame, elevationRuns, planFrame, planPoint, type Frame } from '@/domain/installation/views';
import { BRAND } from './layout';
import type { PdfDocument } from './pdf/writer';

/**
 * Dibujos a escala para los documentos: planta, alzados desarrollados y foto anotada.
 * Usan las mismas proyecciones que el editor; solo cambia el destino (PDF).
 */

export interface DrawElement {
  readonly id: string;
  readonly short: string;
  readonly color: string;
  readonly surface: 'wall' | 'ceiling' | 'floor';
  readonly point: PathPoint;
}
export interface DrawRoute {
  readonly id: string;
  readonly color: string;
  readonly path: readonly PathPoint[];
}
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Ajusta un marco (mm) a un recuadro (pt) manteniendo la proporción. Devuelve la escala 1:N. */
function fit(frame: Frame, box: Box): { map: (p: Point) => Point; scale: number; mmToPt: number } {
  const k = Math.min(box.w / frame.width, box.h / frame.height);
  const ox = box.x + (box.w - frame.width * k) / 2;
  const oy = box.y + (box.h - frame.height * k) / 2;
  // 1 mm de papel = 72/25,4 pt; 1 mm real = k pt → escala 1:(72/25,4/k).
  return { map: (p) => ({ x: ox + p.x * k, y: oy + p.y * k }), scale: 72 / 25.4 / k, mmToPt: k };
}

function marker(pdf: PdfDocument, p: Point, e: Pick<DrawElement, 'short' | 'color'>, r = 5): void {
  pdf.circle(p.x, p.y, r, { fill: '#ffffff', stroke: e.color, width: 1.2 });
  pdf.text(p.x, p.y + 2.4, e.short, { size: 6.5, font: 'bold', color: e.color, align: 'center' });
}

function scaleNote(pdf: PdfDocument, box: Box, scale: number, mmToPt: number): void {
  const bar = 1000 * mmToPt; // 1 m
  const y = box.y + box.h - 4;
  pdf.line(box.x, y, box.x + bar, y, { color: BRAND.ink, width: 1.2 });
  pdf.line(box.x, y - 3, box.x, y + 3, { color: BRAND.ink, width: 0.8 });
  pdf.line(box.x + bar, y - 3, box.x + bar, y + 3, { color: BRAND.ink, width: 0.8 });
  pdf.text(box.x + bar + 4, y + 3, `1 m · escala aprox. 1:${Math.round(scale)}`, { size: 7, color: BRAND.soft });
}

export function drawPlan(pdf: PdfDocument, box: Box, layout: RoomLayout, elements: readonly DrawElement[], routes: readonly DrawRoute[]): void {
  const frame = planFrame(layout);
  const { map, scale, mmToPt } = fit(frame, { ...box, h: box.h - 12 });
  const at = (p: Point) => map(frame.toCanvas(p));
  for (const w of layout.walls) {
    pdf.line(at(w.start).x, at(w.start).y, at(w.end).x, at(w.end).y, { color: BRAND.navy, width: 2.2 });
    const mid = at({ x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 });
    pdf.text(mid.x, mid.y - 5, `${w.label} · ${(w.length / 1000).toFixed(2).replace('.', ',')} m`, { size: 7, color: BRAND.soft, align: 'center' });
  }
  for (const r of routes) {
    const pts = r.path.map((p) => planPoint(layout, p)).filter((p): p is Point => p !== null);
    pdf.polyline(pts.map(at), { color: r.color, width: 1.4, ...(r.path.every((p) => p.surface === 'wall') ? { dash: [3, 2] } : {}) });
  }
  for (const e of elements) {
    const p = planPoint(layout, e.point);
    if (p) marker(pdf, at(p), e, e.surface === 'wall' ? 4 : 5.5);
  }
  scaleNote(pdf, box, scale, mmToPt);
}

export function drawElevations(pdf: PdfDocument, box: Box, layout: RoomLayout, elements: readonly DrawElement[], routes: readonly DrawRoute[]): void {
  const frame = elevationFrame(layout);
  const { map, scale, mmToPt } = fit(frame, { ...box, h: box.h - 12 });
  const at = (p: Point) => map(frame.toCanvas(p));
  for (const w of layout.walls) {
    const tl = at({ x: w.offset, y: w.height });
    const br = at({ x: w.offset + w.length, y: 0 });
    pdf.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y, { stroke: BRAND.navy, width: 1 });
    pdf.text((tl.x + br.x) / 2, br.y + 9, `Pared ${w.label}`, { size: 7, color: BRAND.soft, align: 'center' });
  }
  for (const r of routes) for (const run of elevationRuns(layout, r.path)) pdf.polyline(run.map(at), { color: r.color, width: 1.4 });
  for (const e of elements) {
    if (e.point.surface !== 'wall') continue;
    const p = developedPoint(layout, e.point);
    if (p) marker(pdf, at(p), e, 4);
  }
  scaleNote(pdf, box, scale, mmToPt);
}

/** Foto calibrada con lo dibujado en esa pared, proyectado con su homografía (pared → foto). */
export function drawAnnotatedPhoto(
  pdf: PdfDocument,
  box: Box,
  photo: { readonly jpeg: Uint8Array; readonly width: number; readonly height: number; readonly homography: Mat3 },
  wall: WallGeometry,
  elements: readonly DrawElement[],
  routes: readonly DrawRoute[],
): boolean {
  const k = Math.min(box.w / photo.width, box.h / photo.height);
  const w = photo.width * k;
  const h = photo.height * k;
  const ox = box.x + (box.w - w) / 2;
  const oy = box.y;
  if (!pdf.image(photo.jpeg, ox, oy, w, h)) return false;
  const at = (p: PathPoint): Point | null => {
    if (p.surface !== 'wall' || p.wall_id !== wall.id) return null;
    const q = applyHomography(photo.homography, { x: p.u, y: p.v });
    return { x: ox + q.x * k, y: oy + q.y * k };
  };
  for (const r of routes) {
    let run: Point[] = [];
    for (const p of r.path) {
      const q = at(p);
      if (q) run.push(q);
      else {
        pdf.polyline(run, { color: r.color, width: 2 });
        run = [];
      }
    }
    pdf.polyline(run, { color: r.color, width: 2 });
  }
  for (const e of elements) {
    const q = at(e.point);
    if (q) marker(pdf, q, e, 6);
  }
  return true;
}
