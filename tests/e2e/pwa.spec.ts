import { expect, test } from '@playwright/test';

test('se publica un manifest PWA válido con los iconos de ITREC', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe('ITREC Smart Install');
  expect(manifest.display).toBe('standalone');
  expect(manifest.theme_color).toBe('#183250');
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons as Array<{ src: string }>) {
    expect((await request.get(`/${icon.src}`)).ok()).toBe(true);
  }
});
