import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { login, mockAuth, rowsOf, type RestStore } from './helpers';

let store: RestStore;

// Estancia de 400 × 300 cm y techo a 250 cm: el desarrollo mide 1400 cm.
// Alzados: lienzo de (14000 + 600) × (2500 + 600) mm; un punto (s, v) está en (s + 300, 2800 − v).
const ELEV = { w: 14_600, h: 3_100 };
const elev = (s: number, v: number) => ({ x: s + 300, y: 2800 - v });

async function tapCanvas(page: Page, world: { w: number; h: number }, p: { x: number; y: number }) {
  const viewer = page.getByRole('application').first();
  await viewer.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = await viewer.boundingBox();
  if (!box) throw new Error('sin lienzo');
  const scale = Math.min(box.width / world.w, box.height / world.h);
  const ox = (box.width - world.w * scale) / 2;
  const oy = (box.height - world.h * scale) / 2;
  await page.mouse.click(box.x + ox + p.x * scale, box.y + oy + p.y * scale);
}

test.beforeEach(async ({ page }) => {
  store = await mockAuth(page);
  await page.goto('/');
  await login(page);
  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Título').fill('Obra con diseño');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Añadir habitación' }).click();
  await page.getByLabel('Nombre').fill('Dormitorio');
  await page.getByLabel('Altura del techo (cm)').fill('250');
  await page.getByLabel('Número de paredes').fill('4');
  await page.getByRole('button', { name: 'Crear habitación' }).click();
  for (const [label, length] of [['A', '400'], ['B', '300'], ['C', '400'], ['D', '300']] as const) {
    const field = page.getByRole('listitem', { name: `Pared ${label}` }).getByLabel('Longitud (cm)');
    await field.fill(length);
    await field.blur();
  }
  await page.getByRole('link', { name: 'Abrir editor' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editor · Dormitorio' })).toBeVisible();
});

test('coloca un enchufe, traza su recorrido, deshace y rehace, y lo sincroniza', async ({ page }) => {
  await page.getByRole('button', { name: 'Añadir elemento' }).click();
  await tapCanvas(page, ELEV, elev(1000, 300));
  const panel = page.getByLabel('Propiedades del elemento');
  await expect(panel.getByRole('heading', { name: 'Enchufe' })).toBeVisible();
  // A escala de habitación entera, un píxel son ~2 cm: el toque se aproxima y la medida exacta se escribe.
  await expect(panel.getByLabel('Desde el inicio de la pared A (cm)')).toHaveValue(/^(9\d|10\d)$/);
  await expect(panel.getByLabel('Altura desde el suelo (cm)')).toHaveValue(/^(2\d|3\d)$/);
  await panel.getByLabel('Desde el inicio de la pared A (cm)').fill('120');
  await panel.getByLabel('Desde el inicio de la pared A (cm)').blur();
  await panel.getByLabel('Altura desde el suelo (cm)').fill('30');
  await panel.getByLabel('Altura desde el suelo (cm)').blur();
  await expect(panel.getByLabel('Altura desde el suelo (cm)')).toHaveValue('30');

  await page.getByRole('button', { name: 'Trazar recorrido' }).click();
  await tapCanvas(page, ELEV, elev(1200, 300)); // sobre el enchufe: el recorrido queda conectado
  await tapCanvas(page, ELEV, elev(1230, 2560)); // casi vertical y algo por encima: se endereza y se lleva al techo
  await expect(page.getByTestId('draft-length')).toHaveText('220 cm');
  await page.getByRole('button', { name: 'Terminar recorrido' }).click();
  await expect(page.getByTestId('route-length')).toHaveText('220 cm');
  await expect(page.getByLabel('Avisos del recorrido')).toContainText('No se sabe si la pared A es estructural');

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByTestId('route-length')).toBeHidden();
  await expect(page.getByLabel('Resumen de la habitación')).not.toContainText('Tubo empotrado');
  await page.getByRole('button', { name: 'Rehacer' }).click();
  await expect(page.getByLabel('Resumen de la habitación')).toContainText('Tubo empotrado (roza): 2,2 m');
  if (process.env['SHOT']) await page.screenshot({ path: `${process.env['SHOT']}/editor-${test.info().project.name}.png`, fullPage: true });

  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const [element] = rowsOf(store, 'elements');
  expect(element).toMatchObject({ type: 'socket', surface: 'wall', u_mm: 1200, v_mm: 300, origin: 'user_created', status: 'accepted' });
  const [route] = rowsOf(store, 'routes');
  expect(route).toMatchObject({ channel_type: 'embedded_tube', nominal_diameter_mm: 20, from_element_id: element?.['id'] });
  expect((route?.['path'] as { u: number }[]).map((p) => p.u)).toEqual([1200, 1200]);
});

test('en planta coloca un punto de luz en el techo y baja por una pared', async ({ page }) => {
  await page.getByRole('button', { name: 'Planta', exact: true }).click();
  // Planta: lienzo de (4000 + 600) × (3000 + 600) mm; (x, y) está en (x + 300, y + 300).
  const PLAN = { w: 4_600, h: 3_600 };
  await page.getByRole('button', { name: 'Añadir elemento' }).click();
  await page.getByLabel('Elemento', { exact: true }).selectOption('light_point');
  await tapCanvas(page, PLAN, { x: 2300, y: 1800 });
  await expect(page.getByLabel('Propiedades del elemento')).toContainText(/En el techo: x = (19\d|20\d) cm, y = (14\d|15\d) cm/);

  await page.getByRole('button', { name: 'Trazar recorrido' }).click();
  await page.getByLabel('Canalización').selectOption('surface_tube');
  await tapCanvas(page, PLAN, { x: 2300, y: 1800 }); // el punto de luz
  await tapCanvas(page, PLAN, { x: 2300, y: 320 }); // junto a la pared A: baja por ella
  await page.getByRole('button', { name: 'Terminar recorrido' }).click();
  // Del punto de luz a la pared A en línea recta (enderezada): su distancia a la pared.
  await expect(page.getByTestId('route-length')).toHaveText(/^1(4\d|5\d)(,\d+)? cm$/);

  await page.getByRole('button', { name: 'Alzados', exact: true }).click();
  await expect(page.getByLabel('Resumen de la habitación')).toContainText('Punto de luz: 1');
  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const light = rowsOf(store, 'elements')[0];
  expect(light).toMatchObject({ type: 'light_point', surface: 'ceiling' });
  const path = rowsOf(store, 'routes')[0]?.['path'] as { surface: string; v?: number; u?: number; x?: number }[];
  expect(path.map((p) => p.surface)).toEqual(['ceiling', 'wall']);
  expect(path[1]?.v).toBe(2500);
  expect(path[1]?.u).toBe(light?.['x_mm']); // bajada perpendicular a la pared
});

test('propone alternativas de recorrido entre dos elementos y usa la elegida', async ({ page }) => {
  const place = async (type: string, s: number, v: number) => {
    await page.getByRole('button', { name: 'Añadir elemento' }).click();
    await page.getByLabel('Elemento', { exact: true }).selectOption(type);
    await tapCanvas(page, ELEV, elev(s, v));
    const panel = page.getByLabel('Propiedades del elemento');
    await panel.getByLabel('Desde el inicio de la pared A (cm)').fill(String(s / 10));
    await panel.getByLabel('Desde el inicio de la pared A (cm)').blur();
    await panel.getByLabel('Altura desde el suelo (cm)').fill(String(v / 10));
    await panel.getByLabel('Altura desde el suelo (cm)').blur();
    await expect(panel.getByLabel('Altura desde el suelo (cm)')).toHaveValue(String(v / 10));
  };
  await place('socket', 1000, 300);
  await place('switch', 3000, 1100);

  const options = page.getByLabel('Alternativas de recorrido');
  await expect(options.getByLabel('Hasta')).toContainText('Enchufe (pared A, 100 cm)');
  const lShape = options.getByRole('listitem', { name: 'Alternativa: En L: vertical y luego horizontal' });
  await expect(lShape).toContainText('Canalización280 cm');
  await expect(lShape.getByLabel('Mejor en')).toContainText('Menos roza');
  // Por el techo sin falso techo: rozaría el forjado y no se puede usar.
  const ceiling = options.getByRole('listitem', { name: 'Alternativa: Por el techo' });
  await expect(ceiling).toContainText('No viable sin revisión');
  await expect(ceiling.getByRole('button', { name: 'Usar esta' })).toBeDisabled();
  await options.getByLabel('Hay falso techo registrable').check();
  await expect(ceiling.getByRole('button', { name: 'Usar esta' })).toBeEnabled();
  await expect(ceiling.getByLabel('Mejor en')).toContainText('Más accesible para mantenimiento');
  if (process.env['SHOT']) await page.screenshot({ path: `${process.env['SHOT']}/route-options-${test.info().project.name}.png`, fullPage: true });

  await lShape.getByRole('button', { name: 'Usar esta' }).click();
  await expect(page.getByTestId('route-length')).toHaveText('280 cm');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByTestId('route-length')).toBeHidden();
  await page.getByRole('button', { name: 'Rehacer' }).click();
  await expect(page.getByTestId('route-length')).toHaveText('280 cm');

  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const els = rowsOf(store, 'elements');
  const sw = els.find((e) => e['type'] === 'switch');
  const so = els.find((e) => e['type'] === 'socket');
  const [route] = rowsOf(store, 'routes');
  expect(route).toMatchObject({ from_element_id: sw?.['id'], to_element_id: so?.['id'], channel_type: 'embedded_tube' });
  expect((route?.['path'] as { u: number; v: number }[]).map((p) => [p.u, p.v])).toEqual([[3000, 1100], [3000, 300], [1000, 300]]);
});

test('calcula las mediciones del proyecto con su origen', async ({ page }) => {
  await page.getByRole('button', { name: 'Añadir elemento' }).click();
  await tapCanvas(page, ELEV, elev(1200, 300));
  const panel = page.getByLabel('Propiedades del elemento');
  await panel.getByLabel('Desde el inicio de la pared A (cm)').fill('120');
  await panel.getByLabel('Desde el inicio de la pared A (cm)').blur();
  await panel.getByLabel('Altura desde el suelo (cm)').fill('30');
  await panel.getByLabel('Altura desde el suelo (cm)').blur();
  await expect(panel.getByLabel('Altura desde el suelo (cm)')).toHaveValue('30');

  await page.getByRole('button', { name: 'Trazar recorrido' }).click();
  await page.getByRole('button', { name: 'Nuevo circuito' }).click();
  await expect(page.getByLabel('Circuito', { exact: true })).toHaveValue(/.+/);
  await tapCanvas(page, ELEV, elev(1200, 300));
  await tapCanvas(page, ELEV, elev(1230, 2560));
  await page.getByRole('button', { name: 'Terminar recorrido' }).click();
  await expect(page.getByTestId('route-length')).toHaveText('220 cm');

  // Sin sección, el cable no se calcula y se avisa.
  await page.getByRole('link', { name: 'Dormitorio' }).click();
  await page.getByRole('link', { name: 'Obra con diseño' }).click();
  await page.getByRole('link', { name: 'Ver mediciones' }).click();
  await expect(page.getByLabel('Datos que faltan')).toContainText('Circuitos sin sección');
  await expect(page.getByRole('listitem', { name: 'Roza en pared' }).getByTestId('purchase')).toHaveText('3 m');
  await expect(page.getByRole('listitem', { name: 'Roza en pared' }).getByTestId('breakdown')).toContainText('Geométrica 2,20 m');

  await page.getByRole('link', { name: 'Obra con diseño' }).click();
  await page.getByRole('listitem', { name: 'Circuito C1' }).getByLabel('Sección').selectOption('2.5');
  await page.getByRole('link', { name: 'Ver mediciones' }).click();
  await expect(page.getByLabel('Datos que faltan')).toBeHidden();
  const phase = page.getByRole('listitem', { name: 'Conductor 2,5 mm² · fase' });
  await expect(phase.getByTestId('breakdown')).toHaveText('Geométrica 2,20 m · Reserva 0,40 m · Instalada 2,60 m · Desperdicio 0,00 m');
  await expect(page.getByRole('listitem', { name: 'Conductor 2,5 mm² · protección' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Tubo corrugado empotrado Ø20 mm' }).getByTestId('purchase')).toHaveText('3 m');
  await expect(page.getByRole('listitem', { name: 'Enchufe', exact: true }).getByTestId('purchase')).toHaveText('1 ud');
  const box = page.getByRole('listitem', { name: 'Caja de mecanismo' });
  await expect(box).toContainText('Deducido');
  await phase.getByText('Origen (1)').click();
  await expect(phase.getByRole('link')).toHaveText('Dormitorio · recorrido de tubo empotrado (roza) (enchufe), 2,20 m');
  if (process.env['SHOT']) await page.screenshot({ path: `${process.env['SHOT']}/quantities-${test.info().project.name}.png`, fullPage: true });
  await phase.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editor · Dormitorio' })).toBeVisible();
});

async function openCalibratedPhoto(page: Page) {
  // Foto sintética 1600 × 1200: la pared A (400 × 250 cm) ocupa (200,150)–(1400,1050).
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
  await page.getByRole('link', { name: 'Dormitorio' }).click();
  await page.getByRole('listitem', { name: 'Pared A' }).getByRole('link', { name: /Fotos/ }).click();
  await page.getByLabel('Importar fotos').setInputFiles({ name: 'pared.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dataUrl.split(',')[1] as string, 'base64') });
  for (const p of [{ x: 200, y: 150 }, { x: 1400, y: 150 }, { x: 1400, y: 1050 }, { x: 200, y: 1050 }, { x: 350, y: 1050 }, { x: 950, y: 1050 }]) await tapCanvas(page, PHOTO, p);
  await page.getByLabel('Distancia real entre A y B (cm)').fill('200');
  await page.getByRole('button', { name: 'Comprobar calibración' }).click();
  await page.getByRole('button', { name: 'Guardar calibración' }).click();
  await expect(page.getByText(/Calibración buena · error de control/)).toBeVisible();

  await page.getByRole('link', { name: 'Pared A' }).click();
  await page.getByRole('link', { name: 'Dormitorio' }).click();
  await page.getByRole('link', { name: 'Abrir editor' }).click();
  await page.getByRole('button', { name: 'Foto', exact: true }).click();
}

const PHOTO = { w: 1600, h: 1200 };

test('dibuja sobre la foto calibrada y aparece en los alzados', async ({ page }) => {
  await openCalibratedPhoto(page);
  await page.getByRole('button', { name: 'Añadir elemento' }).click();
  await page.getByLabel('Elemento', { exact: true }).selectOption('switch');
  // u = 200 cm → x = 200 + 2000 × 0,3 = 800; v = 110 cm → y = 1050 − 1100 × 0,36 = 654.
  await tapCanvas(page, PHOTO, { x: 800, y: 654 });
  const panel = page.getByLabel('Propiedades del elemento');
  await expect(panel.getByRole('heading', { name: 'Interruptor' })).toBeVisible();
  await expect(panel.getByLabel('Desde el inicio de la pared A (cm)')).toHaveValue(/^(19\d|20\d)$/);
  await expect(panel.getByLabel('Altura desde el suelo (cm)')).toHaveValue(/^1(0\d|1\d)$/);
  await page.getByRole('button', { name: 'Alzados', exact: true }).click();
  await expect(page.getByLabel('Resumen de la habitación')).toContainText('Interruptor: 1');
  if (process.env['SHOT']) {
    await page.getByRole('button', { name: 'Foto', exact: true }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${process.env['SHOT']}/editor-foto-${test.info().project.name}.png` });
    await page.getByRole('button', { name: 'Alzados', exact: true }).click();
  }
  await expect(page.getByLabel('Propiedades del elemento').getByRole('heading', { name: 'Interruptor' })).toBeVisible();
});

test('la IA propone, el instalador valida (y sin IA activada se avisa)', async ({ page }) => {
  let configured = false;
  await page.route('**/functions/v1/analyze-photo', async (route) => {
    if (!configured) return route.fulfill({ status: 503, json: { code: 'provider_not_configured', message: 'El análisis con IA no está activado.' } });
    // Enchufe visible en u ≈ 200 cm, v ≈ 30 cm; interruptor propuesto; una ventana fuera de la pared.
    return route.fulfill({
      json: {
        analysis_id: '11111111-1111-4111-8111-111111111111',
        valid: true,
        errors: null,
        analysis: {
          items: [
            { type: 'socket', x: 0.5, y: (1050 - 108) / 1200, certainty: 'visible', confidence: 0.92, note: 'Enchufe doble' },
            { type: 'window', x: 0.02, y: 0.5, certainty: 'visible', confidence: 0.8, note: 'Ventana' },
          ],
          suggestions: [{ type: 'switch', x: 0.25, y: (1050 - 396) / 1200, confidence: 0.6, reason: 'Junto a la puerta' }],
          questions: ['¿Dónde está el cuadro general?'],
          limitations: ['No se ve el interior de la pared'],
        },
      },
    });
  });
  await openCalibratedPhoto(page);
  await page.getByRole('button', { name: 'Analizar foto con IA' }).click();
  await expect(page.getByText('El análisis con IA todavía no está activado')).toBeVisible();

  configured = true;
  await page.getByRole('button', { name: 'Analizar foto con IA' }).click();
  const result = page.getByLabel('Resultado del análisis');
  await expect(result).toContainText('2 propuestas · 1 fuera de la pared calibrada');
  await expect(result).toContainText('¿Dónde está el cuadro general?');
  const summary = page.getByLabel('Resumen de la habitación', { exact: true }).first();
  await expect(page.getByText('2 propuestas de IA sin validar (no cuentan).')).toBeVisible();
  await expect(page.getByText('Aún no hay nada dibujado.')).toBeVisible();

  await page.getByRole('button', { name: 'Aceptar las 2 propuestas' }).click();
  await expect(summary).toContainText('Enchufe: 1');
  await expect(summary).toContainText('Interruptor: 1');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('2 propuestas de IA sin validar (no cuentan).')).toBeVisible();
  await page.getByRole('button', { name: 'Rehacer' }).click();
  await expect(summary).toContainText('Enchufe: 1');

  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const rows = rowsOf(store, 'elements');
  expect(rows).toHaveLength(2);
  const socket = rows.find((r) => r['type'] === 'socket');
  expect(socket).toMatchObject({ origin: 'ai_detected', status: 'accepted', source_analysis_id: '11111111-1111-4111-8111-111111111111', confidence: 0.92 });
  expect(Math.abs(Number(socket?.['u_mm']) - 2000)).toBeLessThan(30);
  expect(Math.abs(Number(socket?.['v_mm']) - 300)).toBeLessThan(30);
  expect(rows.find((r) => r['type'] === 'switch')).toMatchObject({ origin: 'ai_estimated', status: 'accepted' });
});

test('descarga los planos con la foto anotada y el informe del proyecto en PDF', async ({ page }) => {
  await page.getByRole('button', { name: 'Añadir elemento' }).click();
  await tapCanvas(page, ELEV, elev(1000, 300));
  await expect(page.getByLabel('Propiedades del elemento').getByRole('heading', { name: 'Enchufe' })).toBeVisible();
  await openCalibratedPhoto(page);
  await page.getByRole('link', { name: 'Dormitorio' }).click();
  await page.getByRole('link', { name: 'Obra con diseño' }).click();

  const docs = page.getByRole('list', { name: 'Documentos del proyecto' });
  const [plans] = await Promise.all([page.waitForEvent('download'), docs.getByRole('button', { name: 'Descargar Planos y fotos anotadas' }).click()]);
  expect(plans.suggestedFilename()).toMatch(/^Planos - [\w-]+ - Obra con diseno\.pdf$/);
  const planBytes = readFileSync((await plans.path()) as string).toString('latin1');
  if (process.env['SHOT']) await plans.saveAs(`${process.env['SHOT']}/planos-${test.info().project.name}.pdf`);
  expect(planBytes.startsWith('%PDF-1.')).toBe(true);
  expect(planBytes).toContain('(Planta) Tj');
  expect(planBytes).toContain('/DCTDecode'); // logotipo y foto incrustados
  expect(planBytes).toMatch(/\(Fotograf\\355a anotada \\267 pared A/);
  await expect(page.getByText(/^Descargado: Planos - .* - Obra con diseno\.pdf$/)).toBeVisible();

  const [report] = await Promise.all([page.waitForEvent('download'), docs.getByRole('button', { name: 'Descargar Informe del proyecto' }).click()]);
  const reportBytes = readFileSync((await report.path()) as string).toString('latin1');
  expect(reportBytes).toContain('(Habitaciones) Tj');
  expect(reportBytes).toContain('(Dormitorio) Tj');

  await page.goto('/documentos');
  await expect(page.getByLabel('Proyecto', { exact: true })).toHaveValue(/.+/);
  await expect(page.getByRole('button', { name: 'Descargar Mediciones' })).toBeVisible();
});
