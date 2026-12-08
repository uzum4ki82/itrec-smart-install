import type { RoomLayout } from '@/domain/installation/roomLayout';
import { itcBt21Warnings, tubeDiameterWarning } from '@/domain/installation/normative';
import { surfaceBreakdown, type PathPoint } from '@/domain/installation/routePath';

/**
 * Mediciones del proyecto (FASE 8). Todo sale de la geometría de los elementos y recorridos
 * ACEPTADOS; las propuestas no cuentan. Cada cantidad guarda los elementos o recorridos que
 * la generan. Se distinguen:
 *  - geométrica: lo que mide el dibujo;
 *  - reserva: lo que se deja de más por diseño (p. ej. cable para conexionar en cada caja);
 *  - instalada: geométrica + reserva (lo que queda en la obra);
 *  - desperdicio: porcentaje de pérdida de corte y manipulación (configurable, 0 por defecto);
 *  - compra: instalada + desperdicio, redondeada a la unidad de venta. Sin catálogo (FASE 9)
 *    se redondea al metro o a la unidad entera.
 */

export type Channel = 'embedded_tube' | 'surface_tube' | 'trunking';
export type Category = 'chase' | 'channel' | 'conductor' | 'box' | 'mechanism' | 'accessory';
export type Unit = 'm' | 'ud';

export interface TakeoffRoom {
  readonly id: string;
  readonly name: string;
  readonly layout: RoomLayout;
}
interface Reviewed {
  readonly id: string;
  readonly room_id: string;
  readonly status: 'proposed' | 'accepted' | 'rejected';
  readonly circuit_id: string | null;
}
export interface TakeoffElement extends Reviewed {
  readonly type: string;
  readonly surface: 'wall' | 'ceiling' | 'floor';
  readonly wall_id: string | null;
  readonly u_mm: number | null;
  readonly v_mm: number | null;
}
export interface TakeoffRoute extends Reviewed {
  readonly channel_type: Channel;
  readonly nominal_diameter_mm: number | null;
  readonly path: readonly PathPoint[];
}
export interface TakeoffCircuit {
  readonly id: string;
  readonly code: string;
  readonly conductor_section_mm2: number | null;
  readonly phase_conductors: number;
  readonly has_neutral: boolean;
  readonly has_protective: boolean;
}

export interface TakeoffParams {
  /** Cable que se deja en cada extremo de un recorrido para conexionar (parámetro de diseño). */
  readonly cableEndReserveMm: number;
  /** Desperdicio por categoría, en %. Lo fija el instalador o el catálogo. */
  readonly wastePct: Partial<Record<Category, number>>;
}

/**
 * Valores por defecto. El REBT no fija la reserva de cable para conexionar ni el desperdicio:
 * son parámetros de trabajo de la herramienta (buena práctica), no requisitos reglamentarios.
 */
export const DEFAULT_TAKEOFF_PARAMS: TakeoffParams = { cableEndReserveMm: 200, wastePct: {} };

export interface QuantitySource {
  readonly kind: 'route' | 'element';
  readonly id: string;
  readonly roomId: string;
  /** Cantidad que aporta (en la unidad de la línea, antes de desperdicio). */
  readonly amount: number;
}

export interface QuantityLine {
  readonly key: string;
  readonly category: Category;
  readonly description: string;
  readonly unit: Unit;
  readonly geometric: number;
  readonly reserve: number;
  readonly installed: number;
  readonly waste: number;
  readonly purchase: number;
  readonly sources: readonly QuantitySource[];
  /** Si la línea se deduce por una regla (no está dibujada), cuál. */
  readonly rule?: string;
}

export interface TakeoffWarning {
  readonly code: string;
  readonly message: string;
  readonly refs: readonly string[];
}

export interface Takeoff {
  readonly lines: readonly QuantityLine[];
  readonly warnings: readonly TakeoffWarning[];
  readonly counted: { readonly elements: number; readonly routes: number };
}

export const CATEGORY_LABELS: Record<Category, string> = {
  chase: 'Rozas',
  channel: 'Canalizaciones',
  conductor: 'Conductores',
  box: 'Cajas',
  mechanism: 'Mecanismos y puntos',
  accessory: 'Accesorios',
};

const CHANNEL_LABEL: Record<Channel, string> = {
  embedded_tube: 'Tubo corrugado empotrado',
  surface_tube: 'Tubo en superficie',
  trunking: 'Canaleta',
};

const MECHANISMS: Record<string, string> = {
  socket: 'Enchufe',
  switch: 'Interruptor',
  light_point: 'Punto de luz',
  feed_point: 'Punto de alimentación',
  panel: 'Cuadro eléctrico',
};
const BOXES: Record<string, string> = { junction_box: 'Caja de registro', mechanism_box: 'Caja de mecanismo' };
/** Mecanismos que van sobre su propia caja. */
const NEEDS_BOX = new Set(['socket', 'switch']);
/** Distancia para considerar que una caja dibujada es la del mecanismo. */
const SAME_SPOT_MM = 50;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const section = (mm2: number) => `${String(mm2).replace('.', ',')} mm²`;

class Builder {
  private readonly map = new Map<string, { category: Category; description: string; unit: Unit; geometric: number; reserve: number; sources: QuantitySource[]; rule?: string }>();
  add(key: string, category: Category, description: string, unit: Unit, source: QuantitySource, reserve = 0, rule?: string) {
    let line = this.map.get(key);
    if (!line) {
      line = { category, description, unit, geometric: 0, reserve: 0, sources: [], ...(rule ? { rule } : {}) };
      this.map.set(key, line);
    }
    line.geometric += source.amount - reserve;
    line.reserve += reserve;
    const prev = line.sources.find((s) => s.kind === source.kind && s.id === source.id);
    if (prev) line.sources[line.sources.indexOf(prev)] = { ...prev, amount: prev.amount + source.amount };
    else line.sources.push(source);
  }
  build(params: TakeoffParams): QuantityLine[] {
    const order: Category[] = ['chase', 'channel', 'conductor', 'box', 'mechanism', 'accessory'];
    return [...this.map.entries()]
      .map(([key, l]) => {
        const installed = round3(l.geometric + l.reserve);
        const waste = round3((installed * (params.wastePct[l.category] ?? 0)) / 100);
        return {
          key,
          category: l.category,
          description: l.description,
          unit: l.unit,
          geometric: round3(l.geometric),
          reserve: round3(l.reserve),
          installed,
          waste,
          purchase: Math.ceil(round3(installed + waste) - 1e-9),
          sources: l.sources.map((s) => ({ ...s, amount: round3(s.amount) })),
          ...(l.rule ? { rule: l.rule } : {}),
        };
      })
      .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.description.localeCompare(b.description, 'es'));
  }
}

export function computeTakeoff(
  input: {
    readonly rooms: readonly TakeoffRoom[];
    readonly elements: readonly TakeoffElement[];
    readonly routes: readonly TakeoffRoute[];
    readonly circuits: readonly TakeoffCircuit[];
  },
  params: TakeoffParams = DEFAULT_TAKEOFF_PARAMS,
): Takeoff {
  const b = new Builder();
  const warnings: TakeoffWarning[] = [];
  const warn = (code: string, message: string, refs: string[]) => {
    if (refs.length) warnings.push({ code, message, refs });
  };
  const rooms = new Map(input.rooms.map((r) => [r.id, r]));
  const circuits = new Map(input.circuits.map((c) => [c.id, c]));
  const elements = input.elements.filter((e) => e.status === 'accepted' && rooms.has(e.room_id));
  const routes = input.routes.filter((r) => r.status === 'accepted' && rooms.has(r.room_id));

  warn('proposed', 'Hay propuestas sin revisar: no cuentan hasta aceptarlas.', [...input.elements, ...input.routes].filter((x) => x.status === 'proposed').map((x) => x.id));

  const invalid: string[] = [];
  const noCircuit: string[] = [];
  const noSection: string[] = [];
  const noDiameter: string[] = [];
  const embeddedCeiling: string[] = [];
  const tooManyBends: string[] = [];
  const tooLong: string[] = [];
  const smallTube: string[] = [];
  let countedRoutes = 0;

  for (const r of routes) {
    const room = rooms.get(r.room_id) as TakeoffRoom;
    const m = surfaceBreakdown(room.layout, r.path);
    if (!m.valid) {
      invalid.push(r.id);
      continue;
    }
    countedRoutes++;
    for (const w of itcBt21Warnings(room.layout, r.path, r.channel_type)) {
      if (w.code === 'itc-bt-21-curves') tooManyBends.push(r.id);
      if (w.code === 'itc-bt-21-registers') tooLong.push(r.id);
    }
    const src = (amountMm: number): QuantitySource => ({ kind: 'route', id: r.id, roomId: r.room_id, amount: amountMm / 1000 });
    // Rozas: solo con tubo empotrado, en paredes y suelo.
    if (r.channel_type === 'embedded_tube') {
      if (m.wallMm > 0) b.add('chase:wall', 'chase', 'Roza en pared', 'm', src(m.wallMm));
      if (m.floorMm > 0) b.add('chase:floor', 'chase', 'Roza en suelo', 'm', src(m.floorMm));
      if (m.ceilingMm > 0) embeddedCeiling.push(r.id);
    }
    // Canalización por tipo y diámetro.
    const d = r.nominal_diameter_mm;
    if (d === null && r.channel_type !== 'trunking') noDiameter.push(r.id);
    const channelDesc = `${CHANNEL_LABEL[r.channel_type]}${d !== null ? ` Ø${String(d).replace('.', ',')} mm` : ' (diámetro sin indicar)'}`;
    b.add(`channel:${r.channel_type}:${d ?? '-'}`, 'channel', channelDesc, 'm', src(m.lengthMm));
    // Cambios de dirección en canalización vista: cada vértice intermedio pide una curva o ángulo.
    const bends = Math.max(0, r.path.length - 2);
    if (bends > 0 && r.channel_type !== 'embedded_tube') {
      const kind = r.channel_type === 'trunking' ? 'Ángulo de canaleta' : 'Curva de tubo en superficie';
      b.add(`accessory:bend:${r.channel_type}:${d ?? '-'}`, 'accessory', `${kind}${d !== null && r.channel_type === 'surface_tube' ? ` Ø${String(d).replace('.', ',')} mm` : ''}`, 'ud', { kind: 'route', id: r.id, roomId: r.room_id, amount: bends }, 0, 'Un accesorio por cada cambio de dirección dibujado');
    }
    // Conductores por circuito, sección y función, sobre el recorrido real.
    const c = r.circuit_id ? circuits.get(r.circuit_id) : undefined;
    if (tubeDiameterWarning(r.channel_type, d, c)) smallTube.push(r.id);
    if (!c) {
      noCircuit.push(r.id);
      continue;
    }
    if (c.conductor_section_mm2 === null) {
      noSection.push(c.id);
      continue;
    }
    const reserveMm = 2 * params.cableEndReserveMm;
    const roles: [string, number][] = [
      ['fase', c.phase_conductors],
      ['neutro', c.has_neutral ? 1 : 0],
      ['protección', c.has_protective ? 1 : 0],
    ];
    for (const [role, n] of roles) {
      if (n === 0) continue;
      b.add(
        `conductor:${c.conductor_section_mm2}:${role}`,
        'conductor',
        `Conductor ${section(c.conductor_section_mm2)} · ${role}`,
        'm',
        { kind: 'route', id: r.id, roomId: r.room_id, amount: (n * (m.lengthMm + reserveMm)) / 1000 },
        (n * reserveMm) / 1000,
      );
    }
  }

  for (const e of elements) {
    const src: QuantitySource = { kind: 'element', id: e.id, roomId: e.room_id, amount: 1 };
    const mech = MECHANISMS[e.type];
    if (mech) b.add(`mechanism:${e.type}`, 'mechanism', mech, 'ud', src);
    const box = BOXES[e.type];
    if (box) b.add(`box:${e.type}`, 'box', box, 'ud', src);
    if (NEEDS_BOX.has(e.type) && e.surface === 'wall') {
      const drawn = elements.some(
        (o) => o.type === 'mechanism_box' && o.wall_id === e.wall_id && o.u_mm !== null && o.v_mm !== null && e.u_mm !== null && e.v_mm !== null && Math.hypot(o.u_mm - e.u_mm, o.v_mm - e.v_mm) <= SAME_SPOT_MM,
      );
      if (!drawn) b.add('box:mechanism_box', 'box', BOXES['mechanism_box'] as string, 'ud', src, 0, 'Cada enchufe o interruptor en pared va sobre su caja (se cuenta si no está dibujada)');
    }
  }

  warn('invalid', 'Recorridos con algún tramo que no se apoya en una superficie: no se miden.', invalid);
  warn('no-circuit', 'Recorridos sin circuito: su cable no se calcula.', noCircuit);
  warn('no-section', 'Circuitos sin sección de conductor: su cable no se calcula.', [...new Set(noSection)]);
  warn('no-diameter', 'Tubos sin diámetro: se miden aparte hasta que lo indiques.', noDiameter);
  warn('itc-bt-21-curves', 'ITC-BT-21, 2.1 (obligatorio): tubos con más de 3 curvas sin registro intermedio. Añade cajas de registro en el editor.', tooManyBends);
  warn('itc-bt-21-registers', 'ITC-BT-21, 2.1 (obligatorio): tubos de más de 15 m: comprueba que haya registros intermedios.', tooLong);
  warn('itc-bt-21-diameter', 'ITC-BT-21, tablas 2 y 5 (obligatorio): tubos de diámetro menor que el mínimo para sus conductores. Cámbialos en el editor.', smallTube);
  warn('embedded-ceiling', 'Tubo empotrado por el techo: no se cuenta roza. Confirma que hay falso techo; si no, habría que rozar el forjado y requiere revisión técnica.', embeddedCeiling);

  return { lines: b.build(params), warnings, counted: { elements: elements.length, routes: countedRoutes } };
}
