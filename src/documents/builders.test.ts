import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTotals } from '@/domain/estimates/totals';
import { buildRoomLayout, type WallInput } from '@/domain/installation/roomLayout';
import { computeTakeoff } from '@/domain/quantities/takeoff';
import type { Mat3 } from '@/domain/geometry/homography';
import {
  buildEstimatePdf,
  buildMaterialsListPdf,
  buildPlansPdf,
  buildProjectReportPdf,
  buildQuantitiesPdf,
  materialRowsFromTakeoff,
  type DocBranding,
  type DocEstimate,
  type DocRoom,
} from './builders';

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
/** Texto visible de las páginas (operadores Tj, sin comprimir), decodificado de WinAnsi. */
const shown = (bytes: Uint8Array) =>
  [...latin1(bytes).matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => (m[1] ?? '').replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, '$1').replace(/\x80/g, '€')).join('\n');

const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAMABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDp6KKKwND/2Q=='), (c) => c.charCodeAt(0));
const wall = (id: string, order: number, length: number): WallInput => ({ id, label: id, order_index: order, length_mm: length, height_mm: null, start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null });
const layout = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);
// Pared A (4000 × 2500 mm) → foto 16 × 12 px, sin perspectiva.
const H: Mat3 = [16 / 4000, 0, 0, 0, -12 / 2500, 12, 0, 0, 1];

const room: DocRoom = {
  name: 'Dormitorio',
  layout,
  ceilingHeightMm: 2500,
  elements: [
    { id: 'e1', type: 'socket', point: { surface: 'wall', wall_id: 'A', u: 1000, v: 300 } },
    { id: 'e2', type: 'junction_box', point: { surface: 'wall', wall_id: 'A', u: 3000, v: 2200 } },
    { id: 'e3', type: 'light_point', point: { surface: 'ceiling', x: 2000, y: 1500 } },
  ],
  routes: [{ id: 'r1', channel: 'embedded_tube', path: [{ surface: 'wall', wall_id: 'A', u: 3000, v: 2200 }, { surface: 'wall', wall_id: 'A', u: 1000, v: 2200 }, { surface: 'wall', wall_id: 'A', u: 1000, v: 300 }] }],
  photos: [{ wallId: 'A', jpeg, width: 16, height: 12, homography: H, errorMm: 8 }],
  proposedCount: 1,
};
const takeoff = computeTakeoff({
  rooms: [{ id: 'room', name: 'Dormitorio', layout }],
  elements: room.elements.map((e) => ({ id: e.id, room_id: 'room', status: 'accepted' as const, circuit_id: 'c1', type: e.type, surface: e.point.surface, wall_id: e.point.surface === 'wall' ? e.point.wall_id : null, u_mm: e.point.surface === 'wall' ? e.point.u : null, v_mm: e.point.surface === 'wall' ? e.point.v : null })),
  routes: room.routes.map((r) => ({ id: r.id, room_id: 'room', status: 'accepted' as const, circuit_id: 'c1', channel_type: r.channel, nominal_diameter_mm: 20, path: r.path })),
  circuits: [{ id: 'c1', code: 'C2', conductor_section_mm2: 2.5, phase_conductors: 1, has_neutral: true, has_protective: true }],
});
const branding: DocBranding = { company: { name: 'ITREC', taxId: 'B00000000', address: null, phone: '600 000 000', email: 'info@itrec.es' }, generatedAt: new Date('2026-12-08T10:00:00Z') };
const project = { title: 'Reforma piso Centro', code: 'OB-001', siteAddress: 'Calle Mayor 1', installationType: 'Vivienda', notes: null };
const client = { name: 'Ana Pérez', nif: '12345678Z', address: null, phone: null, email: 'ana@example.com' };
const items = [
  { description: 'Tubo corrugado 20 mm', unit: 'm', qtyPurchase: 5, unitPriceCents: 45, discountPct: 0, code: 'TC20' },
  { description: 'Base de enchufe', unit: 'ud', qtyPurchase: 1, unitPriceCents: 650, discountPct: 10, code: null },
];
const totals = computeTotals({ lines: items, labourCents: 12000, travelCents: 2000, extrasCents: 0, discountPct: 0, vatRate: 21 });
const estimate: DocEstimate = { number: 'P2026-001', revision: 1, status: 'issued', issueDate: '2026-12-08', validUntil: '2027-01-07', labourCents: 12000, travelCents: 2000, extrasCents: 0, discountPct: 0, vatRate: 21, notes: 'Incluye ayudas de albañilería.', terms: 'Pago a 30 días.', items, totals };

const save = (name: string, bytes: Uint8Array) => {
  if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${name}.pdf`, bytes);
  return bytes;
};

describe('documentos PDF', () => {
  it('presupuesto: partidas, totales que cuadran y aviso', () => {
    const text = shown(save('presupuesto', buildEstimatePdf(branding, project, client, estimate)));
    expect(text).toContain('Presupuesto P2026-001');
    expect(text).toContain('TC20 · Tubo corrugado 20 mm');
    expect(text).toContain('Ana Pérez · NIF 12345678Z');
    // 5 × 0,45 = 2,25; 6,50 − 10 % = 5,85; + 120 + 20 = 148,10; IVA 31,10; total 179,20.
    expect(totals.totalCents).toBe(17920);
    expect(text).toMatch(/179,20.€/);
    expect(text).toContain('Pago a 30 días.');
    expect(text).toContain('No certifica el cumplimiento del REBT');
  });
  it('un borrador lo dice en la cabecera', () => {
    expect(shown(buildEstimatePdf(branding, project, client, { ...estimate, status: 'draft' }))).toContain('BORRADOR');
  });
  it('mediciones: categorías y cantidades de las mediciones', () => {
    const text = shown(save('mediciones', buildQuantitiesPdf(branding, project, client, takeoff)));
    expect(text).toContain('Rozas');
    expect(text).toContain('Conductores');
    for (const l of takeoff.lines) expect(text).toContain(l.description.slice(0, 20));
  });
  it('materiales: lista de compra sin las rozas', () => {
    const rows = materialRowsFromTakeoff(takeoff);
    expect(rows.some((r) => /roza/i.test(r.description))).toBe(false);
    const text = shown(save('materiales', buildMaterialsListPdf(branding, project, 'Mediciones del diseño', rows)));
    expect(text).toContain('Listado de materiales');
  });
  it('planos: planta, alzados, leyenda y foto anotada', () => {
    const bytes = save('planos', buildPlansPdf(branding, project, [room]));
    const text = shown(bytes);
    expect(text).toContain('Planta');
    expect(text).toContain('Alzados desarrollados');
    expect(text).toContain('Fotografía anotada · pared A');
    expect(text).toContain('propuesta sin revisar');
    expect(text).toMatch(/escala aprox\. 1:\d+/);
    expect(latin1(bytes)).toContain('/DCTDecode');
  });
  it('una habitación sin medidas no se dibuja y lo explica', () => {
    const incomplete = { ...room, layout: buildRoomLayout([wall('A', 0, 4000), { ...wall('B', 1, 0), length_mm: null }], 2500) };
    expect(shown(buildPlansPdf(branding, project, [incomplete]))).toContain('faltan las longitudes de las paredes B');
  });
  it('informe: datos, circuitos, mediciones, presupuestos y normativa', () => {
    const text = shown(
      save('informe', buildProjectReportPdf(branding, { project, client, rooms: [room], circuits: [{ code: 'C2', description: 'Enchufes', sectionMm2: 2.5, breakerA: 16, rcdMa: 30 }], takeoff, estimates: [estimate] })),
    );
    expect(text).toContain('Informe del proyecto');
    expect(text).toContain('2,5 mm²');
    expect(text).toContain('P2026-001');
    expect(text).toContain('RD 842/2002');
    expect(text).toMatch(/Página 1 de \d/);
  });
});
