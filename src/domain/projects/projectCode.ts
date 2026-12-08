/**
 * Código legible de proyecto: AAAA-NNN (por ejemplo 2026-007), único por usuario.
 * Se genera en el dispositivo para poder crear proyectos sin conexión; si otro
 * dispositivo usó el mismo número, la sincronización asigna el siguiente libre.
 */
const CODE = /^(\d{4})-(\d{3,})$/;

export function nextProjectCode(existing: Iterable<string>, year: number): string {
  let max = 0;
  for (const code of existing) {
    const match = CODE.exec(code.trim());
    if (match && Number(match[1]) === year) max = Math.max(max, Number(match[2]));
  }
  return `${year}-${String(max + 1).padStart(3, '0')}`;
}
