/** Etiquetas por defecto de las paredes de una estancia: A, B, C… Z, AA, AB… */
export function wallLabel(index: number): string {
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

export function nextWallLabel(existing: Iterable<string>): string {
  const used = new Set(existing);
  for (let i = 0; ; i++) {
    const label = wallLabel(i);
    if (!used.has(label)) return label;
  }
}

export const MAX_WALLS_PER_ROOM = 12;
