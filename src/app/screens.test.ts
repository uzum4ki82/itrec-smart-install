import { describe, expect, it } from 'vitest';
import { SCREENS, isScreenAvailable } from './screens';

describe('registro de pantallas', () => {
  it('contiene las 14 pantallas del MVP, restablecer contraseña, las fichas de proyecto, cliente, pared y foto, las mediciones y el presupuesto', () => {
    expect(SCREENS).toHaveLength(22);
  });

  it('las pantallas de la fase 3 ya están disponibles', () => {
    for (const s of SCREENS.filter((x) => x.phase <= 3)) expect(isScreenAvailable(s)).toBe(true);
  });

  it('no repite identificadores ni rutas', () => {
    expect(new Set(SCREENS.map((s) => s.id)).size).toBe(SCREENS.length);
    expect(new Set(SCREENS.map((s) => s.path)).size).toBe(SCREENS.length);
  });

  it('tiene 4 destinos en la navegación principal (barra inferior en Android)', () => {
    expect(SCREENS.filter((s) => s.nav === 'primary')).toHaveLength(4);
  });

  it('marca como pendiente una pantalla de una fase futura', () => {
    const docs = SCREENS.find((s) => s.id === 'documents');
    expect(docs && isScreenAvailable(docs, 1)).toBe(false);
    expect(docs && isScreenAvailable(docs, 10)).toBe(true);
  });
});
