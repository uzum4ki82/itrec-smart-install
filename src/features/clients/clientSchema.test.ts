import { describe, expect, it } from 'vitest';
import { clientSchema } from './clientSchema';

describe('clientSchema', () => {
  it('exige nombre y normaliza vacíos a null', () => {
    const ok = clientSchema.safeParse({ name: ' Ana ', phone: '', email: '', nif: '  ', address: '' });
    expect(ok.success && ok.data).toEqual({ name: 'Ana', phone: null, email: null, nif: null, address: null });
    expect(clientSchema.safeParse({ name: ' ', phone: '', email: '', nif: '', address: '' }).success).toBe(false);
  });
  it('valida el correo solo si se escribe', () => {
    expect(clientSchema.safeParse({ name: 'A', phone: '', email: 'no-es-correo', nif: '', address: '' }).success).toBe(false);
    expect(clientSchema.safeParse({ name: 'A', phone: '', email: 'a@b.es', nif: '', address: '' }).success).toBe(true);
  });
});
