import { expect, test } from '@playwright/test';
import { login, mockAuth } from './helpers';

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

test('el manifest ofrece accesos directos a nuevo proyecto, proyectos y presupuestos', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.id).toBe('/');
  expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual(['/proyectos/nuevo', '/proyectos', '/presupuestos']);
});

test.describe('con sesión', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page);
    await page.goto('/');
    await login(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  });

  test('ofrece instalar la app desde Ajustes cuando el navegador lo permite', async ({ page }) => {
    await page.goto('/ajustes');
    const card = page.getByLabel('Estado de la aplicación');
    await expect(card.getByTestId('app-version')).toHaveText(/^\d+\.\d+\.\d+$/);
    await expect(card.getByTestId('install-state')).toHaveText('Abierta en el navegador');
    await expect(card.getByTestId('storage-usage')).toContainText('disponibles');
    await expect(page.getByText('Para instalarla: en Android')).toBeVisible();

    // Simula el aviso de instalación de Chrome/Edge.
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      e.prompt = async () => {
        (window as unknown as { prompted: boolean }).prompted = true;
      };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await page.getByRole('button', { name: 'Instalar en este dispositivo' }).click();
    expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
    await expect(page.getByRole('button', { name: 'Instalar en este dispositivo' })).toHaveCount(0);
  });

  test('tras la primera visita, la app abre sin conexión con los datos del dispositivo', async ({ page, context }) => {
    await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
    await page.getByLabel('Título').fill('Obra en sótano');
    await page.getByRole('button', { name: 'Crear proyecto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Obra en sótano' })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);
    await page.goto('/proyectos');
    await expect(page.getByRole('heading', { level: 1, name: 'Proyectos' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Obra en sótano/ })).toBeVisible();
    await page.getByRole('link', { name: /Obra en sótano/ }).click();
    await expect(page.getByRole('button', { name: 'Descargar Informe del proyecto' })).toBeVisible();
    await context.setOffline(false);
  });
});
