import { describe, expect, it } from 'vitest';
import { PdfDocument, jpegInfo, textWidth, winAnsi, wrapText } from './writer';

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');

/** JPEG mínimo: SOI + SOF0 (alto 2, ancho 3, 3 componentes) + EOI. */
const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x03, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);

describe('winAnsi', () => {
  it('codifica €, ñ, tildes y sustituye lo no representable', () => {
    expect(winAnsi('€ñÁ·')).toEqual([0x80, 0xf1, 0xc1, 0xb7]);
    expect(winAnsi('✓')).toEqual([0x3f]);
  });
});

describe('métricas y ajuste de línea', () => {
  it('mide con las anchuras de Helvetica', () => {
    // Helvetica: «H» = 722/1000 em.
    expect(textWidth('H', 10)).toBeCloseTo(7.22, 2);
    expect(textWidth('H', 10, 'bold')).toBeCloseTo(7.22, 2);
    expect(textWidth('ii', 10)).toBeLessThan(textWidth('MM', 10));
  });
  it('parte en palabras sin superar el ancho', () => {
    const lines = wrapText('Caja de registro empotrada con tapa en pared de ladrillo', 80, 10);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(textWidth(l, 10)).toBeLessThanOrEqual(80);
    expect(lines.join(' ')).toBe('Caja de registro empotrada con tapa en pared de ladrillo');
  });
});

describe('jpegInfo', () => {
  it('lee tamaño y componentes del SOF', () => {
    expect(jpegInfo(tinyJpeg)).toMatchObject({ width: 3, height: 2, components: 3 });
    expect(jpegInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
});

describe('PdfDocument', () => {
  it('genera un PDF con xref cuyos desplazamientos apuntan a cada objeto', () => {
    const pdf = new PdfDocument({ title: 'Prueba', author: 'ITREC' });
    pdf.addPage();
    pdf.text(50, 50, 'Presupuesto 1.234,56 €', { size: 12 });
    pdf.rect(40, 40, 100, 20, { fill: '#183250' });
    pdf.circle(100, 100, 5, { stroke: '#148ace' });
    expect(pdf.image(tinyJpeg, 10, 10, 30, 20)).toBe(true);
    pdf.addPage();
    pdf.polyline([{ x: 0, y: 0 }, { x: 10, y: 10 }], { color: '#ff0000' });
    const bytes = pdf.save();
    const s = latin1(bytes);
    expect(s.startsWith('%PDF-1.')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    const startxref = Number(/startxref\s+(\d+)/.exec(s)?.[1]);
    expect(s.slice(startxref, startxref + 4)).toBe('xref');
    const entries = [...s.slice(startxref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(entries.length).toBeGreaterThan(5);
    entries.forEach((off, i) => expect(s.slice(off, off + 12)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
    expect(s).toContain('/Count 2');
    expect(s).toContain('/DCTDecode');
    expect(s).toContain('/WinAnsiEncoding');
  });
  it('rechaza imágenes que no son JPEG', () => {
    const pdf = new PdfDocument({ title: 'x', author: 'y' });
    pdf.addPage();
    expect(pdf.image(new Uint8Array([1, 2, 3]), 0, 0, 1, 1)).toBe(false);
  });
});
