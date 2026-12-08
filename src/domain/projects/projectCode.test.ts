import { describe, expect, it } from 'vitest';
import { nextProjectCode } from './projectCode';

describe('nextProjectCode', () => {
  it('empieza en 001', () => {
    expect(nextProjectCode([], 2026)).toBe('2026-001');
  });
  it('sigue al mayor del año e ignora otros años y códigos manuales', () => {
    expect(nextProjectCode(['2026-001', '2026-007', '2025-050', 'OBRA-PEREZ'], 2026)).toBe('2026-008');
  });
  it('supera 999 sin truncar', () => {
    expect(nextProjectCode(['2026-999'], 2026)).toBe('2026-1000');
  });
});
