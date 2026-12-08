import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { login, mockAuth, rowsOf, type RestStore } from './helpers';

let store: RestStore;

test.beforeEach(async ({ page }) => {
  store = await mockAuth(page);
  await page.goto('/');
  await login(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
});

async function fillAndBlur(page: Page, scope: ReturnType<Page['getByRole']>, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
  await expect(field).toHaveValue(value);
}

test('catálogo vacío: añade un material, pone precios y ve el margen; importa CSV con errores por línea', async ({ page }) => {
  await page.goto('/materiales');
  await expect(page.getByText('El catálogo está vacío')).toBeVisible();
  await page.getByLabel('Código').fill('T20');
  await page.getByLabel('Descripción').fill('Tubo corrugado 20 mm');
  await page.getByLabel('Categoría').selectOption('tube');
  await page.getByRole('button', { name: 'Añadir material' }).click();
  const item = page.getByRole('listitem', { name: 'Material T20' });
  await fillAndBlur(page, item, 'Precio de compra (€)', '0,20');
  await fillAndBlur(page, item, 'Precio de venta (€)', '0,50');
  await expect(item.getByTestId('margin')).toHaveText('60 %');

  await page.getByLabel('Importar CSV de materiales').setInputFiles({
    name: 'catalogo.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('codigo;descripcion;categoria;unidad;precio_compra;precio_venta;desperdicio;unidad_venta\nH07-25;Cable 2,5 mm²;conductor;rollo;45,90;69,00;0;100\nMAL;;tubo;m;1;2;;\nT20;Tubo corrugado 20 mm;tubo;m;0,22;0,55;;\n'),
  });
  await expect(page.getByText('1 materiales nuevos y 1 actualizados. 1 líneas no se importaron.')).toBeVisible();
  await expect(page.getByLabel('Errores de importación')).toContainText('Línea 3: falta la descripción');
  await expect(page.getByRole('listitem', { name: 'Material H07-25' })).toBeVisible();
  await expect(item.getByTestId('margin')).toHaveText('60 %');
  await expect(item.getByLabel('Precio de venta (€)')).toHaveValue('0,55');
});

test('presupuesto: partidas con precio del catálogo, totales al céntimo, emisión con versión y revisión', async ({ page }) => {
  await page.goto('/materiales');
  await page.getByLabel('Importar CSV de materiales').setInputFiles({
    name: 'c.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('codigo;descripcion;categoria;unidad;precio_venta\nMEC;Base de enchufe;mecanismo;ud;4,35\n'),
  });
  await expect(page.getByRole('listitem', { name: 'Material MEC' })).toBeVisible();

  await page.goto('/proyectos/nuevo');
  await page.getByLabel('Título').fill('Reforma cocina');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Nuevo presupuesto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Presupuesto P\d{4}-001$/ })).toBeVisible();
  await expect(page.getByLabel('Antes de emitir')).toContainText('no tiene líneas');
  await expect(page.getByRole('button', { name: 'Emitir presupuesto' })).toBeDisabled();

  await page.getByRole('button', { name: 'Añadir partida' }).click();
  const line = page.getByRole('listitem', { name: 'Partida: Partida' });
  await expect(line.getByLabel('Antes de emitir')).toHaveCount(0);
  await expect(page.getByLabel('Antes de emitir')).toContainText('1 líneas sin precio');
  await line.getByLabel('Material del catálogo').selectOption({ label: 'MEC · Base de enchufe' });
  const priced = page.getByRole('listitem', { name: 'Partida: Base de enchufe' });
  await expect(priced.getByLabel('Precio unitario (€)')).toHaveValue('4,35');
  await fillAndBlur(page, priced, 'Cantidad (ud)', '3');
  await expect(priced.getByTestId('line-total')).toHaveText(/^13,05\s€$/);
  await fillAndBlur(page, page.getByRole('main'), 'Mano de obra (€)', '120');
  await fillAndBlur(page, page.getByRole('main'), 'Descuento general (%)', '5');
  // 13,05 + 120 = 133,05; −6,65 = 126,40; IVA 21 % = 26,54; total 152,94
  await expect(page.getByTestId('taxable-base')).toHaveText(/^126,40\s€$/);
  await expect(page.getByTestId('vat')).toHaveText(/^26,54\s€$/);
  await expect(page.getByTestId('total')).toHaveText(/^152,94\s€$/);

  await page.getByRole('button', { name: 'Emitir presupuesto' }).click();
  await expect(page.getByText('Presupuesto emitido. Se ha guardado una versión fija del diseño.')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Añadir partida' })).toHaveCount(0);

  // PDF del presupuesto emitido: se genera en el dispositivo con los mismos totales.
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^Presupuesto P\d{4}-001 - Reforma cocina\.pdf$/);
  const bytes = readFileSync((await pdf.path()) as string).toString('latin1');
  expect(bytes.startsWith('%PDF-1.')).toBe(true);
  expect(bytes).toContain('(TOTAL) Tj');
  expect(bytes).toContain('(152,94 \\200) Tj');
  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  const [estimate] = rowsOf(store, 'estimates');
  expect(estimate).toMatchObject({ status: 'issued', taxable_base_cents: 12640, vat_cents: 2654, total_cents: 15294, revision: 1 });
  expect(rowsOf(store, 'project_versions')).toHaveLength(1);
  expect(estimate?.['project_version_id']).toBe(rowsOf(store, 'project_versions')[0]?.['id']);
  expect(rowsOf(store, 'estimate_items')[0]).toMatchObject({ unit_price_cents: 435, qty_purchase: 3, line_total_cents: 1305 });
  if (process.env['SHOT']) await page.screenshot({ path: `${process.env['SHOT']}/estimate-${test.info().project.name}.png`, fullPage: true });

  await page.getByRole('button', { name: 'Crear revisión' }).click();
  await expect(page.getByText('Revisión 2')).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText(/^152,94\s€$/);
  await expect(page.getByRole('button', { name: 'Emitir presupuesto' })).toBeEnabled();
});

test('las condiciones comerciales de Ajustes se copian en los presupuestos nuevos', async ({ page }) => {
  await page.goto('/ajustes');
  await fillAndBlur(page, page.getByRole('main'), 'Condiciones comerciales por defecto', 'Pago 50 % al inicio y 50 % al terminar.');
  await fillAndBlur(page, page.getByRole('main'), 'Validez de los presupuestos (días)', '30');
  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
  expect(rowsOf(store, 'profiles')[0]).toMatchObject({ default_terms: 'Pago 50 % al inicio y 50 % al terminar.', default_validity_days: 30 });

  await page.goto('/proyectos/nuevo');
  await page.getByLabel('Título').fill('Obra con condiciones');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.getByRole('button', { name: 'Nuevo presupuesto' }).click();
  await expect(page.getByLabel('Condiciones comerciales', { exact: true })).toHaveValue('Pago 50 % al inicio y 50 % al terminar.');
});
