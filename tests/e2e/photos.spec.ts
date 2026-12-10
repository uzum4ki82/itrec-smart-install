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

/** Crea proyecto, habitación con pared de 400 × 300 cm, sube la foto y marca esquinas y control. */
async function photoReadyForControl(page: Page) {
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
}

test('sube una foto, la calibra con la pared y mide sobre ella', async ({ page }) => {
  await photoReadyForControl(page);
  // Sin WebXR (Chromium de escritorio) no se ofrece medir con la cámara.
  await expect(page.getByRole('button', { name: /con la cámara/ })).toHaveCount(0);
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

/**
 * WebXR simulado (no hay ARCore en el contenedor): sesión «immersive-ar» con hit-test sobre una
 * pared vertical a 1,5 m. `window.__arAim` decide hacia dónde apunta el punto de mira.
 */
function fakeWebXr() {
  const w = window as unknown as Record<string, unknown>;
  w['__arAim'] = { x: 0, y: 1, z: -1.5 };
  const h = Math.SQRT1_2;
  const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const P = new Float32Array([1, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, -1.002, -1, 0, 0, -0.2002, 0]);
  const pose = (position: unknown, orientation: unknown) => ({ transform: { position, orientation, inverse: { matrix: I } } });
  class FakeLayer {
    framebuffer = null;
  }
  w['XRWebGLLayer'] = FakeLayer;
  const listeners: (() => void)[] = [];
  let timer: number | undefined;
  const session = {
    requestReferenceSpace: () => Promise.resolve({}),
    requestHitTestSource: () => Promise.resolve({ cancel() {} }),
    requestAnimationFrame(cb: (t: number, f: unknown) => void) {
      timer = window.setTimeout(() =>
        cb(performance.now(), {
          getViewerPose: () => ({ ...pose({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), views: [{ projectionMatrix: P, ...pose({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }) }] }),
          getHitTestResults: () => [{ getPose: () => pose(w['__arAim'], { x: h, y: 0, z: 0, w: h }) }],
        }),
        16,
      );
      return 1;
    },
    updateRenderState: () => undefined,
    addEventListener: (_t: string, l: () => void) => listeners.push(l),
    end() {
      window.clearTimeout(timer);
      listeners.forEach((l) => l());
      return Promise.resolve();
    },
  };
  Object.defineProperty(navigator, 'xr', {
    value: { isSessionSupported: (m: string) => Promise.resolve(m === 'immersive-ar'), requestSession: () => Promise.resolve(session) },
  });
}

test('calibra con la distancia de control medida con la cámara (RA simulada)', async ({ page }) => {
  await page.addInitScript(fakeWebXr);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
  await photoReadyForControl(page);

  await page.getByRole('button', { name: 'Medir la distancia entre A y B con la cámara' }).click();
  const overlay = page.getByTestId('ar-overlay');
  await expect(overlay.getByText(/Superficie: pared · a 150 cm/)).toBeVisible();
  await overlay.getByRole('button', { name: 'Fijar punto A' }).click();
  await page.evaluate(() => ((window as unknown as Record<string, unknown>)['__arAim'] = { x: 2.0004, y: 1, z: -1.5 }));
  await expect(overlay.getByText('200 cm', { exact: true })).toBeVisible();
  await overlay.getByRole('button', { name: 'Fijar punto B' }).click();
  await expect(overlay.getByText(/Medida con la cámara \(RA\)/)).toBeVisible();
  await overlay.getByRole('button', { name: 'Usar esta medida' }).click();
  await expect(overlay).toBeHidden();

  // La medida queda propuesta en el campo, editable, y marcada como de la cámara.
  await expect(page.getByLabel('Distancia real entre A y B (cm)')).toHaveValue('200');
  await expect(page.getByText(/Medida con la cámara \(RA\): revisa el valor/)).toBeVisible();
  await page.getByRole('button', { name: 'Comprobar calibración' }).click();
  await expect(page.getByText('Calibración buena.')).toBeVisible();
  await expect(page.getByText(/precisión es orientativa/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar calibración' }).click();
  await expect(page.getByText(/control medido con la cámara/)).toBeVisible();

  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const control = rowsOf(store, 'measurements').find((m) => m['kind'] === 'control');
  expect(control).toMatchObject({ source: 'ar', value_mm: 2000 });
  expect(rowsOf(store, 'photos')[0]?.['calibration_points']).toMatchObject({ sources: { control: 'ar' } });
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
