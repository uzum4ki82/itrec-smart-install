import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './authErrors';

describe('authErrorMessage', () => {
  it('credenciales incorrectas por código', () => {
    expect(authErrorMessage({ code: 'invalid_credentials', status: 400 })).toMatch(/no coinciden/);
  });
  it('credenciales incorrectas por mensaje (versiones antiguas del servidor)', () => {
    expect(authErrorMessage({ status: 400, message: 'Invalid login credentials' })).toMatch(/no coinciden/);
  });
  it('sin red', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conexión/);
    expect(authErrorMessage({ message: 'Failed to fetch' })).toMatch(/conexión/);
  });
  it('límite de intentos', () => {
    expect(authErrorMessage({ code: 'over_request_rate_limit', status: 429 })).toMatch(/Demasiados intentos/);
    expect(authErrorMessage({ status: 429 })).toMatch(/Demasiados intentos/);
  });
  it('error del servidor', () => {
    expect(authErrorMessage({ status: 503 })).toMatch(/servidor no responde/);
  });
  it('error desconocido o ausente da un mensaje genérico con salida', () => {
    expect(authErrorMessage({ status: 418 })).toMatch(/Vuelve a intentarlo/);
    expect(authErrorMessage(null)).toMatch(/Vuelve a intentarlo/);
  });
});
