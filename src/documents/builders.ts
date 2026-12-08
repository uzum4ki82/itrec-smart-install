import type { Mat3 } from '@/domain/geometry/homography';
import type { RoomLayout } from '@/domain/installation/roomLayout';
import type { PathPoint } from '@/domain/installation/routePath';
import { CATEGORY_LABELS, type QuantityLine, type Takeoff } from '@/domain/quantities/takeoff';
import { formatCents } from '@/domain/units/money';
import type { EstimateTotals } from '@/domain/estimates/totals';
import type { ChannelType, ElementType, EstimateStatus } from '@/data/model';
import { CHANNELS, ELEMENT_TYPES } from '@/features/editor/labels';
import { drawAnnotatedPhoto, drawElevations, drawPlan, type DrawElement, type DrawRoute } from './drawings';
import { BRAND, DocBuilder, type Column, type Company } from './layout';
import { MM } from './pdf/writer';

/**
 * Documentos PDF de ITREC Smart Install (FASE 10). Funciones puras: reciben los datos ya
 * reunidos y devuelven los bytes del PDF. No calculan nada nuevo: las cantidades salen de
 * las mediciones (FASE 8) y los importes de los totales del presupuesto (FASE 9).
 */

export interface DocProject {
  readonly title: string;
  readonly code: string | null;
  readonly siteAddress: string | null;
  readonly installationType: string;
  readonly notes: string | null;
}
export interface DocClient {
  readonly name: string;
  readonly nif: string | null;
  readonly address: string | null;
  readonly phone: string | null;
  readonly email: string | null;
}
export interface DocElement {
  readonly id: string;
  readonly type: ElementType;
  readonly point: PathPoint;
}
export interface DocRoute {
  readonly id: string;
  readonly channel: ChannelType;
  readonly path: readonly PathPoint[];
}
export interface DocPhoto {
  readonly wallId: string;
  readonly jpeg: Uint8Array | null;
  readonly width: number;
  readonly height: number;
  readonly homography: Mat3;
  readonly errorMm: number | null;
}
export interface DocRoom {
  readonly name: string;
  readonly layout: RoomLayout;
  readonly ceilingHeightMm: number | null;
  /** Solo lo aceptado por el instalador: las propuestas no van a los documentos. */
  readonly elements: readonly DocElement[];
  readonly routes: readonly DocRoute[];
  readonly photos: readonly DocPhoto[];
  readonly proposedCount: number;
}
export interface DocCircuit {
  readonly code: string;
  readonly description: string | null;
  readonly sectionMm2: number | null;
  readonly breakerA: number | null;
  readonly rcdMa: number | null;
}
export interface DocEstimateItem {
  readonly description: string;
  readonly unit: string;
  readonly qtyPurchase: number;
  readonly unitPriceCents: number;
  readonly discountPct: number;
  readonly code: string | null;
}
export interface DocEstimate {
  readonly number: string;
  readonly revision: number;
  readonly status: EstimateStatus;
  readonly issueDate: string | null;
  readonly validUntil: string | null;
  readonly labourCents: number;
  readonly travelCents: number;
  readonly extrasCents: number;
  readonly discountPct: number;
  readonly vatRate: number;
  readonly notes: string | null;
  readonly terms: string | null;
  readonly items: readonly DocEstimateItem[];
  readonly totals: EstimateTotals;
}
export interface DocBranding {
  readonly company: Company;
  readonly logoJpeg?: Uint8Array | null;
  readonly logoAspect?: number;
  readonly generatedAt: Date;
}

const STATUS_LABEL: Record<EstimateStatus, string> = { draft: 'Borrador', issued: 'Emitido', accepted: 'Aceptado', rejected: 'Rechazado', superseded: 'Sustituido' };
const num2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numMax2 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const num0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
const qtyText = (n: number, unit: string) => (unit === 'm' ? num2.format(n) : Number.isInteger(n) ? num0.format(n) : num2.format(n));
const dateText = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const pct = (n: number) => `${numMax2.format(n)} %`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function builder(b: DocBranding, title: string, subtitle: string): DocBuilder {
  return new DocBuilder({ title, subtitle, company: b.company, generatedAt: b.generatedAt, ...(b.logoJpeg && b.logoAspect ? { logoJpeg: b.logoJpeg, logoAspect: b.logoAspect } : {}) });
}

function projectFacts(doc: DocBuilder, project: DocProject, client: DocClient | null): void {
  doc.facts([
    ['Proyecto', [project.code, project.title].filter(Boolean).join(' · ')],
    ['Dirección de la obra', project.siteAddress ?? ''],
    ['Cliente', client ? [client.name, client.nif && `NIF ${client.nif}`].filter(Boolean).join(' · ') : 'Sin cliente asignado'],
    ...(client?.address ? [['Dirección del cliente', client.address] as const] : []),
    ...(client && (client.phone || client.email) ? [['Contacto', [client.phone, client.email].filter(Boolean).join(' · ')] as const] : []),
  ]);
}

// ── Presupuesto ──────────────────────────────────────────────────────────────

export function buildEstimatePdf(b: DocBranding, project: DocProject, client: DocClient | null, e: DocEstimate): Uint8Array {
  const draft = e.status === 'draft';
  const doc = builder(b, `Presupuesto ${e.number}${e.revision > 1 ? ` rev. ${e.revision}` : ''}`, draft ? 'BORRADOR · sin validez comercial' : `${STATUS_LABEL[e.status]} · ${project.title}`);
  projectFacts(doc, project, client);
  doc.facts([
    ['Fecha de emisión', draft ? 'Pendiente de emitir' : dateText(e.issueDate)],
    ['Válido hasta', dateText(e.validUntil)],
  ]);

  doc.heading('Partidas');
  const cols: Column[] = [
    { title: 'Descripción', width: 0.44 },
    { title: 'Cantidad', width: 0.12, align: 'right' },
    { title: 'Ud.', width: 0.07 },
    { title: 'Precio', width: 0.13, align: 'right' },
    { title: 'Dto.', width: 0.09, align: 'right' },
    { title: 'Importe', width: 0.15, align: 'right' },
  ];
  doc.table(
    cols,
    e.items.map((i, k) => [
      i.code ? `${i.code} · ${i.description}` : i.description,
      qtyText(i.qtyPurchase, i.unit),
      i.unit,
      formatCents(i.unitPriceCents),
      i.discountPct ? pct(i.discountPct) : '',
      formatCents(e.totals.lineTotals[k] ?? 0),
    ]),
  );

  doc.heading('Resumen económico');
  const t = e.totals;
  const rows: string[][] = [
    ['Materiales', formatCents(t.materialsCents)],
    ['Mano de obra', formatCents(e.labourCents)],
    ['Desplazamientos', formatCents(e.travelCents)],
    ['Gastos adicionales', formatCents(e.extrasCents)],
    ['Subtotal', formatCents(t.subtotalCents)],
    ...(t.discountCents ? [[`Descuento (${pct(e.discountPct)})`, `−${formatCents(t.discountCents)}`]] : []),
    ['Base imponible', formatCents(t.taxableBaseCents)],
    [`IVA (${pct(e.vatRate)})`, formatCents(t.vatCents)],
    ['TOTAL', formatCents(t.totalCents)],
  ];
  doc.table([{ title: 'Concepto', width: 0.7 }, { title: 'Importe', width: 0.3, align: 'right' }], rows, { boldLast: true });

  if (e.notes) {
    doc.subheading('Observaciones');
    doc.paragraph(e.notes);
  }
  if (e.terms) {
    doc.subheading('Condiciones comerciales');
    doc.paragraph(e.terms);
  }
  doc.subheading('Alcance');
  doc.paragraph(
    'Las cantidades proceden de la medición del diseño validado por el instalador. Antes de abrir rozas se inspeccionarán las paredes: una fotografía no muestra lo que hay dentro (estructura, tuberías u otras instalaciones).',
    { size: 8.5, color: BRAND.soft },
  );
  return doc.finish();
}

// ── Mediciones ───────────────────────────────────────────────────────────────

export function buildQuantitiesPdf(b: DocBranding, project: DocProject, client: DocClient | null, takeoff: Takeoff): Uint8Array {
  const doc = builder(b, 'Mediciones', project.title);
  projectFacts(doc, project, client);
  doc.paragraph(
    `Calculadas con geometría determinista sobre ${plural(takeoff.counted.elements, 'elemento', 'elementos')} y ${plural(takeoff.counted.routes, 'recorrido', 'recorridos')} aceptados. Las propuestas pendientes de revisar no cuentan. Instalada = geométrica + reserva; compra = instalada + desperdicio, redondeada a la unidad de venta.`,
    { size: 8.5, color: BRAND.soft },
  );
  const cols: Column[] = [
    { title: 'Concepto', width: 0.4 },
    { title: 'Geométrica', width: 0.12, align: 'right' },
    { title: 'Reserva', width: 0.11, align: 'right' },
    { title: 'Instalada', width: 0.12, align: 'right' },
    { title: 'Desperd.', width: 0.11, align: 'right' },
    { title: 'Compra', width: 0.14, align: 'right' },
  ];
  const byCategory = new Map<string, QuantityLine[]>();
  for (const l of takeoff.lines) byCategory.set(l.category, [...(byCategory.get(l.category) ?? []), l]);
  if (!takeoff.lines.length) doc.paragraph('Todavía no hay nada que medir: dibuja y acepta elementos y recorridos en el editor.');
  for (const [category, lines] of byCategory) {
    doc.heading(CATEGORY_LABELS[category as QuantityLine['category']]);
    doc.table(
      cols,
      lines.map((l) => [
        l.rule ? `${l.description}. ${l.rule}` : l.description,
        `${qtyText(l.geometric, l.unit)} ${l.unit}`,
        l.reserve ? `${qtyText(l.reserve, l.unit)} ${l.unit}` : '',
        `${qtyText(l.installed, l.unit)} ${l.unit}`,
        l.waste ? `${qtyText(l.waste, l.unit)} ${l.unit}` : '',
        `${num0.format(l.purchase)} ${l.unit}`,
      ]),
    );
  }
  warningsSection(doc, takeoff);
  return doc.finish();
}

function warningsSection(doc: DocBuilder, takeoff: Takeoff): void {
  if (!takeoff.warnings.length) return;
  doc.heading('Datos que faltan y avisos');
  for (const w of takeoff.warnings) doc.paragraph(`• ${w.message} (${w.refs.length})`, { size: 9 });
}

// ── Listado de materiales ────────────────────────────────────────────────────

export interface MaterialListRow {
  readonly code: string | null;
  readonly description: string;
  readonly unit: string;
  readonly quantity: number;
}

/** Lista de compra: del presupuesto (con códigos del catálogo) o, si no hay, de las mediciones. */
export function materialRowsFromTakeoff(takeoff: Takeoff): MaterialListRow[] {
  return takeoff.lines.filter((l) => l.category !== 'chase').map((l) => ({ code: null, description: l.description, unit: l.unit, quantity: l.purchase }));
}
export function materialRowsFromEstimate(e: DocEstimate): MaterialListRow[] {
  return e.items.map((i) => ({ code: i.code, description: i.description, unit: i.unit, quantity: i.qtyPurchase }));
}

export function buildMaterialsListPdf(b: DocBranding, project: DocProject, source: string, rows: readonly MaterialListRow[]): Uint8Array {
  const doc = builder(b, 'Listado de materiales', project.title);
  doc.facts([
    ['Proyecto', [project.code, project.title].filter(Boolean).join(' · ')],
    ['Origen de las cantidades', source],
  ]);
  if (!rows.length) doc.paragraph('No hay materiales que listar.');
  else
    doc.table(
      [
        { title: 'Código', width: 0.16 },
        { title: 'Descripción', width: 0.54 },
        { title: 'Cantidad', width: 0.18, align: 'right' },
        { title: 'Ud.', width: 0.12 },
      ],
      rows.map((r) => [r.code ?? '', r.description, qtyText(r.quantity, r.unit), r.unit]),
    );
  doc.paragraph('Cantidades de compra (ya redondeadas a la unidad de venta). Comprueba existencias y formatos con el proveedor.', { size: 8.5, color: BRAND.soft });
  return doc.finish();
}

// ── Planos ───────────────────────────────────────────────────────────────────

function drawData(room: DocRoom): { elements: DrawElement[]; routes: DrawRoute[] } {
  return {
    elements: room.elements.map((e) => ({ id: e.id, short: ELEMENT_TYPES[e.type].short, color: ELEMENT_TYPES[e.type].color, surface: e.point.surface, point: e.point })),
    routes: room.routes.map((r) => ({ id: r.id, color: CHANNELS[r.channel].color, path: r.path })),
  };
}

function legend(doc: DocBuilder, room: DocRoom): void {
  const types = [...new Set(room.elements.map((e) => e.type))];
  const channels = [...new Set(room.routes.map((r) => r.channel))];
  const items = [
    ...types.map((t) => ({ mark: ELEMENT_TYPES[t].short, color: ELEMENT_TYPES[t].color, label: ELEMENT_TYPES[t].label, line: false })),
    ...channels.map((c) => ({ mark: '', color: CHANNELS[c].color, label: CHANNELS[c].label, line: true })),
  ];
  if (!items.length) return;
  const colW = doc.contentWidth / 3;
  const rows = Math.ceil(items.length / 3);
  doc.ensure(rows * 5 * MM + 2 * MM);
  items.forEach((it, i) => {
    const x = doc.left + (i % 3) * colW;
    const y = doc.y + Math.floor(i / 3) * 5 * MM + 2 * MM;
    if (it.line) doc.pdf.line(x, y, x + 6 * MM, y, { color: it.color, width: 2 });
    else {
      doc.pdf.circle(x + 2 * MM, y, 2 * MM, { fill: '#ffffff', stroke: it.color, width: 1 });
      doc.pdf.text(x + 2 * MM, y + 2, it.mark, { size: 6, font: 'bold', color: it.color, align: 'center' });
    }
    doc.pdf.text(x + 8 * MM, y + 2.5, it.label, { size: 7.5, color: BRAND.ink });
  });
  doc.y += rows * 5 * MM + 3 * MM;
}

function roomDrawings(doc: DocBuilder, room: DocRoom, withPhotos: boolean): void {
  doc.heading(room.name);
  if (room.layout.missing.length) {
    doc.paragraph(`No se puede dibujar a escala: faltan las longitudes de las paredes ${room.layout.missing.join(', ')}.`, { color: '#b45309' });
    return;
  }
  if (room.proposedCount) doc.paragraph(room.proposedCount === 1 ? 'Hay 1 propuesta sin revisar que no aparece en los planos.' : `Hay ${room.proposedCount} propuestas sin revisar que no aparecen en los planos.`, { size: 8.5, color: '#b45309' });
  const { elements, routes } = drawData(room);
  legend(doc, room);
  doc.subheading('Planta');
  drawPlan(doc.pdf, doc.box(80 * MM), room.layout, elements, routes);
  doc.subheading('Alzados desarrollados');
  drawElevations(doc.pdf, doc.box(55 * MM), room.layout, elements, routes);
  if (!withPhotos) return;
  for (const photo of room.photos) {
    const wall = room.layout.walls.find((w) => w.id === photo.wallId);
    if (!wall) continue;
    const h = Math.min(110 * MM, (doc.contentWidth * photo.height) / photo.width);
    doc.ensure(h + 12 * MM);
    doc.subheading(`Fotografía anotada · pared ${wall.label}${photo.errorMm !== null ? ` (error de calibración ${num0.format(photo.errorMm)} mm)` : ''}`);
    const box = doc.box(h);
    if (!photo.jpeg || !drawAnnotatedPhoto(doc.pdf, box, { jpeg: photo.jpeg, width: photo.width, height: photo.height, homography: photo.homography }, wall, elements, routes)) {
      doc.pdf.rect(box.x, box.y, box.w, box.h, { stroke: BRAND.line });
      doc.pdf.text(box.x + box.w / 2, box.y + box.h / 2, 'Foto no disponible en este dispositivo', { size: 9, color: BRAND.soft, align: 'center' });
    }
  }
}

export function buildPlansPdf(b: DocBranding, project: DocProject, rooms: readonly DocRoom[]): Uint8Array {
  const doc = builder(b, 'Planos de la instalación', project.title);
  doc.paragraph('Planta y alzados a escala a partir de las medidas de las paredes. Las fotografías anotadas proyectan el diseño con la calibración de cada foto. Escala aproximada: depende del tamaño de impresión.', { size: 8.5, color: BRAND.soft });
  rooms.forEach((room, i) => {
    if (i > 0) doc.newPage();
    roomDrawings(doc, room, true);
  });
  if (!rooms.length) doc.paragraph('El proyecto no tiene habitaciones.');
  return doc.finish();
}

// ── Informe del proyecto ─────────────────────────────────────────────────────

export function buildProjectReportPdf(
  b: DocBranding,
  data: { project: DocProject; client: DocClient | null; rooms: readonly DocRoom[]; circuits: readonly DocCircuit[]; takeoff: Takeoff; estimates: readonly Pick<DocEstimate, 'number' | 'revision' | 'status' | 'totals'>[] },
): Uint8Array {
  const { project, client, rooms, circuits, takeoff, estimates } = data;
  const doc = builder(b, 'Informe del proyecto', project.title);
  doc.heading('Datos generales');
  projectFacts(doc, project, client);
  doc.facts([['Tipo de instalación', project.installationType], ...(project.notes ? [['Observaciones', project.notes] as const] : [])]);

  doc.heading('Habitaciones');
  doc.table(
    [
      { title: 'Habitación', width: 0.34 },
      { title: 'Paredes', width: 0.12, align: 'right' },
      { title: 'Perímetro', width: 0.16, align: 'right' },
      { title: 'Altura', width: 0.12, align: 'right' },
      { title: 'Elementos', width: 0.13, align: 'right' },
      { title: 'Recorridos', width: 0.13, align: 'right' },
    ],
    rooms.map((r) => [
      r.name,
      String(r.layout.walls.length),
      r.layout.missing.length ? 'incompleto' : `${num2.format(r.layout.perimeter / 1000)} m`,
      r.ceilingHeightMm ? `${num2.format(r.ceilingHeightMm / 1000)} m` : '—',
      String(r.elements.length),
      String(r.routes.length),
    ]),
  );

  doc.heading('Circuitos');
  if (!circuits.length) doc.paragraph('No hay circuitos definidos.');
  else
    doc.table(
      [
        { title: 'Circuito', width: 0.14 },
        { title: 'Descripción', width: 0.38 },
        { title: 'Sección', width: 0.16, align: 'right' },
        { title: 'Magnetotérmico', width: 0.17, align: 'right' },
        { title: 'Diferencial', width: 0.15, align: 'right' },
      ],
      circuits.map((c) => [
        c.code,
        c.description ?? '',
        c.sectionMm2 ? `${numMax2.format(c.sectionMm2)} mm²` : 'sin indicar',
        c.breakerA ? `${c.breakerA} A` : 'sin indicar',
        c.rcdMa ? `${c.rcdMa} mA` : 'sin indicar',
      ]),
    );
  doc.paragraph('Las secciones y protecciones las fija el instalador. La herramienta no dimensiona circuitos ni comprueba intensidades admisibles o caídas de tensión.', { size: 8.5, color: BRAND.soft });

  doc.heading('Resumen de mediciones');
  doc.table(
    [
      { title: 'Concepto', width: 0.7 },
      { title: 'Compra', width: 0.3, align: 'right' },
    ],
    takeoff.lines.map((l) => [l.description, `${num0.format(l.purchase)} ${l.unit}`]),
  );
  warningsSection(doc, takeoff);

  if (estimates.length) {
    doc.heading('Presupuestos');
    doc.table(
      [
        { title: 'Número', width: 0.3 },
        { title: 'Estado', width: 0.3 },
        { title: 'Total', width: 0.4, align: 'right' },
      ],
      estimates.map((e) => [`${e.number}${e.revision > 1 ? ` rev. ${e.revision}` : ''}`, STATUS_LABEL[e.status], formatCents(e.totals.totalCents)]),
    );
  }

  doc.heading('Normativa y responsabilidades');
  doc.paragraph(
    'Referencia: Reglamento Electrotécnico para Baja Tensión (RD 842/2002) y sus ITC. Las comprobaciones automáticas se limitan a ITC-BT-21 (número de curvas y distancia entre registros, obligatorias; franjas horizontales y verticales, recomendación). Su ausencia de avisos no implica que la instalación cumpla el REBT.',
    { size: 9 },
  );
  doc.paragraph('Antes de cualquier trabajo destructivo se inspeccionarán las zonas afectadas: las fotografías no muestran pilares, vigas ni instalaciones ocultas.', { size: 9 });

  for (const room of rooms) {
    doc.newPage();
    roomDrawings(doc, room, false);
  }
  return doc.finish();
}
