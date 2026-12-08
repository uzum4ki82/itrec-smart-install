import { describe, expect, it } from 'vitest';
import { pdfFileName } from './browser';

describe('pdfFileName', () => {
  it('quita tildes, «ñ» y caracteres no válidos', () => {
    expect(pdfFileName('Planos', null, 'Reforma baño: 1º/2º')).toBe('Planos - Reforma bano- 1-2.pdf');
    expect(pdfFileName('', undefined)).toBe('documento.pdf');
  });
});
