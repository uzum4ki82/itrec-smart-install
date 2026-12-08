import { HELVETICA, HELVETICA_BOLD } from './metrics';

/**
 * Generador mínimo de PDF 1.4, sin dependencias: texto con las fuentes estándar Helvetica
 * (codificación WinAnsi, que incluye tildes, ñ y €), líneas, rectángulos, círculos e
 * imágenes JPEG. Coordenadas en puntos (1/72"), con origen arriba a la izquierda.
 * Se ha preferido a una biblioteca de PDF para no añadir dependencias pesadas (ADR 0013).
 */

export const A4 = { width: 595.28, height: 841.89 } as const;
export const MM = 72 / 25.4;

export type Font = 'regular' | 'bold';
export interface TextOptions {
  readonly size?: number;
  readonly font?: Font;
  readonly color?: string;
  readonly align?: 'left' | 'right' | 'center';
}
export interface StrokeOptions {
  readonly color?: string;
  readonly width?: number;
  readonly dash?: readonly number[];
}

/** Unicode → byte WinAnsi (cp1252). Lo que no existe se sustituye por «?». */
const CP1252_EXTRA: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89,
  0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
  0x2212: 0x2d, 0x00a0: 0x20, 0x202f: 0x20, 0x2009: 0x20,
};

export function winAnsi(text: string): number[] {
  const out: number[] = [];
  for (const ch of text.normalize('NFC')) {
    const c = ch.codePointAt(0) ?? 63;
    if (CP1252_EXTRA[c] !== undefined) out.push(CP1252_EXTRA[c]);
    else if ((c >= 32 && c < 127) || (c >= 160 && c <= 255)) out.push(c);
    else out.push(63);
  }
  return out;
}

export function textWidth(text: string, size: number, font: Font = 'regular'): number {
  const table = font === 'bold' ? HELVETICA_BOLD : HELVETICA;
  return (winAnsi(text).reduce((s, b) => s + (b >= 32 ? (table[b - 32] ?? 556) : 0), 0) * size) / 1000;
}

/** Parte un texto en líneas que caben en un ancho. */
export function wrapText(text: string, maxWidth: number, size: number, font: Font = 'regular'): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, font) <= maxWidth || !line) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function pdfString(text: string): string {
  return winAnsi(text)
    .map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : String.fromCharCode(b)))
    .join('');
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

function rgb(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const v = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return v.map((x) => n(x)).join(' ');
}

export interface JpegInfo {
  readonly width: number;
  readonly height: number;
  readonly components: number;
}

/** Lee el tamaño de un JPEG (marcadores SOF). */
export function jpegInfo(bytes: Uint8Array): JpegInfo | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1] as number;
    const len = ((bytes[i + 2] as number) << 8) | (bytes[i + 3] as number);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        height: ((bytes[i + 5] as number) << 8) | (bytes[i + 6] as number),
        width: ((bytes[i + 7] as number) << 8) | (bytes[i + 8] as number),
        components: bytes[i + 9] as number,
      };
    }
    i += 2 + len;
  }
  return null;
}

interface ImageRef {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly info: JpegInfo;
}

export class PdfDocument {
  private readonly pages: string[][] = [];
  private readonly images: ImageRef[] = [];
  readonly width: number;
  readonly height: number;

  constructor(
    private readonly meta: { readonly title: string; readonly author?: string },
    size: { width: number; height: number } = A4,
  ) {
    this.width = size.width;
    this.height = size.height;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  addPage(): void {
    this.pages.push([]);
  }

  /** Permite escribir en una página anterior (p. ej. «Página 1 de N» al final). */
  onPage(index: number, draw: () => void): void {
    const saved = this.current;
    this.current = index;
    draw();
    this.current = saved;
  }

  private current = -1;

  private get ops(): string[] {
    const idx = this.current >= 0 ? this.current : this.pages.length - 1;
    const page = this.pages[idx];
    if (!page) throw new Error('Añade una página antes de dibujar.');
    return page;
  }

  private y(v: number): number {
    return this.height - v;
  }

  text(x: number, y: number, value: string, o: TextOptions = {}): void {
    const size = o.size ?? 10;
    const font = o.font ?? 'regular';
    const w = textWidth(value, size, font);
    const left = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
    this.ops.push(`BT /${font === 'bold' ? 'F2' : 'F1'} ${n(size)} Tf ${rgb(o.color ?? '#0f1b2b')} rg ${n(left)} ${n(this.y(y))} Td (${pdfString(value)}) Tj ET`);
  }

  rect(x: number, y: number, w: number, h: number, o: { fill?: string; stroke?: string; width?: number } = {}): void {
    const parts = [`${n(x)} ${n(this.y(y + h))} ${n(w)} ${n(h)} re`];
    if (o.fill) parts.unshift(`${rgb(o.fill)} rg`);
    if (o.stroke) parts.unshift(`${rgb(o.stroke)} RG ${n(o.width ?? 0.5)} w`);
    parts.push(o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S');
    this.ops.push(`q ${parts.join(' ')} Q`);
  }

  polyline(points: readonly { x: number; y: number }[], o: StrokeOptions = {}, closed = false): void {
    if (points.length < 2) return;
    const [first, ...rest] = points as [{ x: number; y: number }, ...{ x: number; y: number }[]];
    const path = [`${n(first.x)} ${n(this.y(first.y))} m`, ...rest.map((p) => `${n(p.x)} ${n(this.y(p.y))} l`)].join(' ');
    const dash = o.dash?.length ? `[${o.dash.map(n).join(' ')}] 0 d ` : '';
    this.ops.push(`q ${rgb(o.color ?? '#0f1b2b')} RG ${n(o.width ?? 0.75)} w 1 J 1 j ${dash}${path}${closed ? ' h' : ''} S Q`);
  }

  line(x1: number, y1: number, x2: number, y2: number, o: StrokeOptions = {}): void {
    this.polyline([{ x: x1, y: y1 }, { x: x2, y: y2 }], o);
  }

  circle(cx: number, cy: number, r: number, o: { fill?: string; stroke?: string; width?: number } = {}): void {
    const k = 0.5523 * r;
    const y = this.y(cy);
    const path = [
      `${n(cx + r)} ${n(y)} m`,
      `${n(cx + r)} ${n(y + k)} ${n(cx + k)} ${n(y + r)} ${n(cx)} ${n(y + r)} c`,
      `${n(cx - k)} ${n(y + r)} ${n(cx - r)} ${n(y + k)} ${n(cx - r)} ${n(y)} c`,
      `${n(cx - r)} ${n(y - k)} ${n(cx - k)} ${n(y - r)} ${n(cx)} ${n(y - r)} c`,
      `${n(cx + k)} ${n(y - r)} ${n(cx + r)} ${n(y - k)} ${n(cx + r)} ${n(y)} c`,
    ].join(' ');
    const paint = o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S';
    this.ops.push(`q ${o.fill ? `${rgb(o.fill)} rg ` : ''}${o.stroke ? `${rgb(o.stroke)} RG ${n(o.width ?? 0.5)} w ` : ''}${path} ${paint} Q`);
  }

  /** Dibuja un JPEG en el rectángulo dado. Devuelve false si los bytes no son un JPEG. */
  image(bytes: Uint8Array, x: number, y: number, w: number, h: number): boolean {
    const info = jpegInfo(bytes);
    if (!info) return false;
    let ref = this.images.find((i) => i.bytes === bytes);
    if (!ref) {
      ref = { name: `Im${this.images.length + 1}`, bytes, info };
      this.images.push(ref);
    }
    this.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(this.y(y + h))} cm /${ref.name} Do Q`);
    return true;
  }

  save(): Uint8Array {
    const chunks: Uint8Array[] = [];
    const enc = new TextEncoder();
    let length = 0;
    const offsets: number[] = [];
    const push = (part: string | Uint8Array) => {
      const bytes = typeof part === 'string' ? enc.encode(part) : part;
      chunks.push(bytes);
      length += bytes.length;
    };
    const obj = (id: number, body: string | (string | Uint8Array)[]) => {
      offsets[id] = length;
      push(`${id} 0 obj\n`);
      for (const p of Array.isArray(body) ? body : [body]) push(p);
      push('\nendobj\n');
    };

    // 1 catálogo, 2 páginas, 3-4 fuentes, 5 info, imágenes y después cada página con su contenido.
    const firstImage = 6;
    const firstPage = firstImage + this.images.length;
    const pageIds = this.pages.map((_, i) => firstPage + i * 2);
    push('%PDF-1.4\n%âãÏÓ\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(5, `<< /Title (${pdfString(this.meta.title)}) /Author (${pdfString(this.meta.author ?? 'ITREC Smart Install')}) /Producer (ITREC Smart Install) >>`);
    this.images.forEach((img, i) => {
      const cs = img.info.components === 1 ? '/DeviceGray' : img.info.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
      obj(firstImage + i, [
        `<< /Type /XObject /Subtype /Image /Width ${img.info.width} /Height ${img.info.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode${img.info.components === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : ''} /Length ${img.bytes.length} >>\nstream\n`,
        img.bytes,
        '\nendstream',
      ]);
    });
    const xobjects = this.images.length ? ` /XObject << ${this.images.map((img, i) => `/${img.name} ${firstImage + i} 0 R`).join(' ')} >>` : '';
    this.pages.forEach((ops, i) => {
      const pageId = pageIds[i] as number;
      const content = ops.join('\n');
      obj(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(this.width)} ${n(this.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjects} >> /Contents ${pageId + 1} 0 R >>`);
      obj(pageId + 1, `<< /Length ${enc.encode(content).length} >>\nstream\n${content}\nendstream`);
    });
    const total = firstPage + this.pages.length * 2;
    const xref = length;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let id = 1; id < total; id++) push(`${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }
}
