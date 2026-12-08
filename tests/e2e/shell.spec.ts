import { expect, test } from '@playwright/test';

test('la aplicación arranca y muestra la navegación principal', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navegación principal' }).filter({ visible: true });
  for (const name of ['Inicio', 'Proyectos', 'Clientes', 'Ajustes']) {
    await expect(nav.getByRole('link', { name })).toBeVisible();
  }
});

test('las pantallas no implementadas indican su fase', async ({ page }) => {
  await page.goto('/presupuestos');
  await expect(page.getByRole('heading', { level: 1, name: 'Presupuestos' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Disponible en la fase 9' })).toBeVisible();
});

test('la navegación lleva a la pantalla correcta', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Navegación principal' }).filter({ visible: true }).getByRole('link', { name: 'Clientes' }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible();
});

test('una ruta desconocida muestra la página de error con salida', async ({ page }) => {
  await page.goto('/no-existe');
  await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('se publica un manifest PWA válido', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe('ITREC Smart Install');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});
