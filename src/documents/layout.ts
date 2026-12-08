import { MM, PdfDocument, textWidth, wrapText, type Font } from './pdf/writer';

/**
 * Maquetación común de los documentos ITREC: cabecera con logotipo y datos de empresa,
 * pie con aviso y número de página, títulos, párrafos y tablas que saltan de página.
 */

export const BRAND = { navy: '#183250', electric: '#148ace', electricText: '#0e6ba3', ink: '#0f1b2b', soft: '#4a5a6e', line: '#d5dde8', muted: '#f3f6fa' } as const;

export interface Company {
  readonly name: string;
  readonly taxId: string | null;
  readonly address: string | null;
  readonly phone: string | null;
  readonly email: string | null;
}

export interface DocContext {
  readonly title: string;
  readonly subtitle: string;
  readonly company: Company;
  /** Logotipo en JPEG sobre fondo azul corporativo (opcional). */
  readonly logoJpeg?: Uint8Array | null;
  readonly logoAspect?: number;
  readonly generatedAt: Date;
}

export const DISCLAIMER = 'Documento generado con ITREC Smart Install. No certifica el cumplimiento del REBT: el diseño debe revisarlo y validarlo un instalador habilitado.';

const MARGIN = 18 * MM;
const HEADER_H = 26 * MM;
const FOOTER_H = 14 * MM;

export interface Column {
  readonly title: string;
  readonly width: number; // fracción del ancho útil
  readonly align?: 'left' | 'right';
}

export class DocBuilder {
  readonly pdf: PdfDocument;
  y = 0;
  readonly left = MARGIN;
  readonly right: number;
  readonly contentWidth: number;

  constructor(private readonly ctx: DocContext) {
    this.pdf = new PdfDocument({ title: `${ctx.title} · ${ctx.subtitle}`, author: ctx.company.name });
    this.right = this.pdf.width - MARGIN;
    this.contentWidth = this.right - this.left;
    this.newPage();
  }

  get bottom(): number {
    return this.pdf.height - FOOTER_H - 4 * MM;
  }

  newPage(): void {
    this.pdf.addPage();
    const { pdf, ctx } = this;
    pdf.rect(0, 0, pdf.width, HEADER_H, { fill: BRAND.navy });
    pdf.rect(0, HEADER_H, pdf.width, 1.2 * MM, { fill: BRAND.electric });
    let textLeft = this.left;
    if (ctx.logoJpeg && ctx.logoAspect) {
      const h = 14 * MM;
      const w = h * ctx.logoAspect;
      if (pdf.image(ctx.logoJpeg, this.left, (HEADER_H - h) / 2, w, h)) textLeft = this.left + w + 6 * MM;
    } else {
      pdf.text(this.left, 15 * MM, 'ITREC', { size: 20, font: 'bold', color: '#ffffff' });
      textLeft = this.left + textWidth('ITREC', 20, 'bold') + 6 * MM;
    }
    pdf.text(textLeft, 11 * MM, ctx.title, { size: 14, font: 'bold', color: '#ffffff' });
    pdf.text(textLeft, 17.5 * MM, ctx.subtitle, { size: 9, color: '#7cc3ee' });
    const c = ctx.company;
    const lines = [c.name, [c.taxId && `NIF ${c.taxId}`, c.phone].filter(Boolean).join(' · '), c.email ?? ''].filter(Boolean);
    lines.forEach((l, i) => pdf.text(this.right, (8 + i * 4.5) * MM, l, { size: i === 0 ? 9 : 7.5, font: i === 0 ? 'bold' : 'regular', color: '#ffffff', align: 'right' }));
    this.y = HEADER_H + 10 * MM;
  }

  /** Pie en todas las páginas, con «Página x de n». Se llama al terminar. */
  finish(): Uint8Array {
    const { pdf, ctx } = this;
    const total = pdf.pageCount;
    const date = ctx.generatedAt.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
    for (let i = 0; i < total; i++) {
      pdf.onPage(i, () => {
        const top = pdf.height - FOOTER_H;
        pdf.line(this.left, top, this.right, top, { color: BRAND.line, width: 0.5 });
        const lines = wrapText(DISCLAIMER, this.contentWidth - 40 * MM, 7);
        lines.forEach((l, k) => pdf.text(this.left, top + (4 + k * 3.2) * MM, l, { size: 7, color: BRAND.soft }));
        pdf.text(this.right, top + 4 * MM, `Página ${i + 1} de ${total}`, { size: 7.5, color: BRAND.soft, align: 'right' });
        pdf.text(this.right, top + 7.2 * MM, date, { size: 7, color: BRAND.soft, align: 'right' });
      });
    }
    return pdf.save();
  }

  ensure(height: number): void {
    if (this.y + height > this.bottom) this.newPage();
  }

  heading(text: string): void {
    this.ensure(14 * MM);
    this.y += 2 * MM;
    this.pdf.text(this.left, this.y + 4 * MM, text, { size: 13, font: 'bold', color: BRAND.navy });
    this.y += 6 * MM;
    this.pdf.rect(this.left, this.y, 14 * MM, 0.8 * MM, { fill: BRAND.electric });
    this.y += 4 * MM;
  }

  subheading(text: string): void {
    this.ensure(10 * MM);
    this.pdf.text(this.left, this.y + 3.5 * MM, text, { size: 10.5, font: 'bold', color: BRAND.ink });
    this.y += 6 * MM;
  }

  paragraph(text: string, o: { size?: number; color?: string; font?: Font } = {}): void {
    const size = o.size ?? 9.5;
    const lh = size * 1.4;
    for (const line of wrapText(text, this.contentWidth, size, o.font)) {
      this.ensure(lh);
      this.pdf.text(this.left, this.y + size, line, { size, color: o.color ?? BRAND.ink, ...(o.font ? { font: o.font } : {}) });
      this.y += lh;
    }
    this.y += 2 * MM;
  }

  /** Pares etiqueta/valor en dos columnas. */
  facts(rows: readonly (readonly [string, string])[]): void {
    const labelW = this.contentWidth * 0.3;
    for (const [label, value] of rows) {
      const lines = wrapText(value || '—', this.contentWidth - labelW, 9.5);
      this.ensure(lines.length * 13 + 2);
      this.pdf.text(this.left, this.y + 9.5, label, { size: 9, color: BRAND.soft });
      lines.forEach((l, i) => this.pdf.text(this.left + labelW, this.y + 9.5 + i * 13, l, { size: 9.5 }));
      this.y += lines.length * 13 + 3;
    }
    this.y += 2 * MM;
  }

  table(columns: readonly Column[], rows: readonly (readonly string[])[], o: { boldLast?: boolean } = {}): void {
    const size = 8.5;
    const lh = size * 1.35;
    const widths = columns.map((c) => c.width * this.contentWidth);
    const pad = 1.6 * MM;
    const drawHeader = () => {
      this.ensure(8 * MM);
      this.pdf.rect(this.left, this.y, this.contentWidth, 7 * MM, { fill: BRAND.navy });
      let x = this.left;
      columns.forEach((c, i) => {
        const w = widths[i] as number;
        this.pdf.text(c.align === 'right' ? x + w - pad : x + pad, this.y + 4.8 * MM, c.title, { size: 8, font: 'bold', color: '#ffffff', align: c.align === 'right' ? 'right' : 'left' });
        x += w;
      });
      this.y += 7 * MM;
    };
    drawHeader();
    rows.forEach((row, r) => {
      const bold = o.boldLast && r === rows.length - 1;
      const cells = row.map((v, i) => wrapText(v, (widths[i] as number) - 2 * pad, size, bold ? 'bold' : 'regular'));
      const h = Math.max(...cells.map((c) => c.length)) * lh + 2 * pad;
      if (this.y + h > this.bottom) {
        this.newPage();
        drawHeader();
      }
      if (r % 2 === 1) this.pdf.rect(this.left, this.y, this.contentWidth, h, { fill: BRAND.muted });
      let x = this.left;
      cells.forEach((lines, i) => {
        const w = widths[i] as number;
        const right = columns[i]?.align === 'right';
        lines.forEach((l, k) => this.pdf.text(right ? x + w - pad : x + pad, this.y + pad + size + k * lh, l, { size, font: bold ? 'bold' : 'regular', align: right ? 'right' : 'left' }));
        x += w;
      });
      this.y += h;
      this.pdf.line(this.left, this.y, this.right, this.y, { color: BRAND.line, width: 0.4 });
    });
    this.y += 4 * MM;
  }

  /** Reserva un recuadro para un dibujo y devuelve su posición. */
  box(height: number): { x: number; y: number; w: number; h: number } {
    this.ensure(height);
    const b = { x: this.left, y: this.y, w: this.contentWidth, h: height };
    this.y += height + 4 * MM;
    return b;
  }
}
