import { describe, expect, it } from 'vitest';
import { nextWallLabel, wallLabel } from './walls';

describe('wallLabel', () => {
  it('genera A…Z y continúa con AA', () => {
    expect([0, 1, 25, 26, 27].map(wallLabel)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });
  it('nextWallLabel rellena huecos', () => {
    expect(nextWallLabel(['A', 'C'])).toBe('B');
    expect(nextWallLabel(['A', 'B'])).toBe('C');
  });
});
