import { expect, test, type Page } from '@playwright/test';
import { login, mockAuth, rowsOf, type RestStore } from './helpers';

let store: RestStore;

/**
 * Foto sintética de 1600 × 1200 px: una pared de 400 × 300 cm vista de frente
 * ocupa el rectángulo (200,150)–(1400,1050): 3 px por cada 1 cm.
 */
async function wallImage(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 1200;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#555';
    g.fillRect(0, 0, 1600, 1200);
    g.fillStyle = '#e8e4da';
    g.fillRect(200, 150, 1200, 900);
    return c.toDataURL('image/jpeg', 0.9);
  });
  return Buffer.from(dataUrl.split(',')[1] as string, 'base64');
}

/** Pulsa sobre un punto de la foto (px del original) teniendo en cuenta el encaje del visor. */
async function tapImage(page: Page, x: number, y: number) {
  const viewer = page.getByRole('application').first();
  await viewer.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = await viewer.boundingBox();
  if (!box) throw new Error('sin visor');
  const scale = Math.min(box.width / 1600, box.height / 1200);
  const ox = (box.width - 1600 * scale) / 2;
  const oy = (box.height - 1200 * scale) / 2;
  await page.mouse.click(box.x + ox + x * scale, box.y + oy + y * scale);
}

test.beforeEach(async ({ page }) => {
  store = await mockAuth(page);
  await page.goto('/');
  await login(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
});

test('sube una foto, la calibra con la pared y mide sobre ella', async ({ page }) => {
  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Título').fill('Obra con fotos');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Añadir habitación' }).click();
  await page.getByLabel('Nombre').fill('Salón');
  await page.getByLabel('Altura del techo (cm)').fill('300');
  await page.getByLabel('Número de paredes').fill('1');
  await page.getByRole('button', { name: 'Crear habitación' }).click();
  const wallA = page.getByRole('listitem', { name: 'Pared A' });
  await wallA.getByLabel('Longitud (cm)').fill('400');
  await wallA.getByLabel('Longitud (cm)').blur();
  await expect(wallA.getByText('Medida', { exact: true })).toBeVisible();
  await wallA.getByRole('link', { name: /Fotos/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pared A' })).toBeVisible();

  const image = await wallImage(page);
  await page.getByLabel('Importar fotos').setInputFiles({ name: 'pared.jpg', mimeType: 'image/jpeg', buffer: image });
  await expect(page.getByRole('heading', { level: 1, name: 'Foto de la pared A' })).toBeVisible();
  await expect(page.getByText('Toca la esquina arriba a la izquierda de la pared')).toBeVisible();

  for (const [x, y] of [[200, 150], [1400, 150], [1400, 1050], [200, 1050]] as const) await tapImage(page, x, y);
  // Control: 200 cm a lo largo del zócalo (600 px), sin empezar sobre una esquina ya marcada.
  await tapImage(page, 350, 1050);
  await tapImage(page, 950, 1050);
  await page.getByLabel('Distancia real entre A y B (cm)').fill('200');
  await page.getByRole('button', { name: 'Comprobar calibración' }).click();
  await expect(page.getByText('Calibración buena.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar calibración' }).click();
  await expect(page.getByText(/Calibración buena · error de control/)).toBeVisible();

  await page.getByRole('button', { name: 'Medir sobre la foto' }).click();
  await tapImage(page, 500, 600);
  await tapImage(page, 1100, 600);
  await expect(page.getByText(/Medida: (199|200|201)(,\d+)? cm/)).toBeVisible();
  await page.getByLabel('Qué mides').fill('Ancho entre enchufes');
  await page.getByRole('button', { name: 'Guardar medida' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByText('Ancho entre enchufes')).toBeVisible();

  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const [photo] = rowsOf(store, 'photos');
  expect(photo).toMatchObject({ width_px: 1600, height_px: 1200, calibration_quality: 'good', mime_type: 'image/jpeg' });
  expect(Number(photo?.['calibration_error_mm'])).toBeLessThanOrEqual(20);
  const kinds = rowsOf(store, 'measurements').map((m) => m['kind']).sort();
  expect(kinds).toEqual(['control', 'dimension']);
  const objects = rowsOf(store, 'storage.objects').map((o) => String(o['key']));
  expect(objects.some((k) => k.startsWith('photos-original/') && k.endsWith('/original.jpg'))).toBe(true);
  expect(objects.some((k) => k.startsWith('photos-derived/'))).toBe(true);
});

test('rechaza archivos que no son fotos', async ({ page }) => {
  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Título').fill('Obra');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Añadir habitación' }).click();
  await page.getByLabel('Nombre').fill('Baño');
  await page.getByRole('button', { name: 'Crear habitación' }).click();
  await page.getByRole('listitem', { name: 'Pared A' }).getByRole('link', { name: /Fotos/ }).click();
  await page.getByLabel('Importar fotos').setInputFiles({ name: 'plano.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(page.getByRole('alert')).toContainText('Formato no admitido');
});
