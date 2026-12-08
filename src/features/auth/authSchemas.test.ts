import { describe, expect, it } from 'vitest';
import { fieldErrors, loginSchema, newPasswordSchema } from './authSchemas';

describe('loginSchema', () => {
  it('acepta un correo válido con espacios alrededor', () => {
    const r = loginSchema.safeParse({ email: '  oscar@itrec.es ', password: 'x' });
    expect(r.success && r.data.email).toBe('oscar@itrec.es');
  });
  it('pide correo y contraseña', () => {
    expect(fieldErrors(loginSchema.safeParse({ email: '', password: '' }))).toEqual({
      email: 'Escribe tu correo.',
      password: 'Escribe tu contraseña.',
    });
  });
  it('rechaza un correo mal formado', () => {
    expect(fieldErrors(loginSchema.safeParse({ email: 'oscar@', password: 'x' })).email).toBe('El correo no tiene un formato válido.');
  });
});

describe('newPasswordSchema', () => {
  it('exige longitud, letra y número', () => {
    expect(fieldErrors(newPasswordSchema.safeParse({ password: 'corta1', confirm: 'corta1' })).password).toMatch(/10 caracteres/);
    expect(fieldErrors(newPasswordSchema.safeParse({ password: 'sololetrasaqui', confirm: 'sololetrasaqui' })).password).toMatch(/número/);
    expect(fieldErrors(newPasswordSchema.safeParse({ password: '1234567890', confirm: '1234567890' })).password).toMatch(/letra/);
  });
  it('exige que coincidan', () => {
    expect(fieldErrors(newPasswordSchema.safeParse({ password: 'Instalacion2026', confirm: 'Instalacion2025' })).confirm).toBe(
      'Las contraseñas no coinciden.',
    );
  });
  it('acepta una contraseña válida', () => {
    expect(newPasswordSchema.safeParse({ password: 'Instalacion2026', confirm: 'Instalacion2026' }).success).toBe(true);
  });
});
