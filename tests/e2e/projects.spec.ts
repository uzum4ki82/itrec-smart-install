import { expect, test, type Page } from '@playwright/test';
import { login, mainNav, mockAuth, rowsOf, type RestStore } from './helpers';

let store: RestStore;

test.beforeEach(async ({ page }) => {
  store = await mockAuth(page);
  await page.goto('/');
  await login(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
});

async function waitSynced(page: Page) {
  await expect(page.getByRole('status').filter({ hasText: 'Todo sincronizado' }).first()).toBeVisible({ timeout: 10_000 });
}

async function createProject(page: Page, title: string) {
  // Navegación dentro de la app (también funciona sin red).
  await mainNav(page).getByRole('link', { name: 'Inicio' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Título').fill(title);
  await expect(page.getByLabel('Código')).toHaveValue(/^\d{4}-\d{3}$/);
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('crea cliente, proyecto, habitación y mide una pared; todo llega al servidor', async ({ page }) => {
  await mainNav(page).getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('button', { name: 'Nuevo cliente' }).first().click();
  await page.getByLabel('Nombre o razón social').fill('Comunidad Calle Mayor 5');
  await page.getByLabel('Teléfono').fill('600123123');
  await page.getByRole('button', { name: 'Crear cliente' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Comunidad Calle Mayor 5' })).toBeVisible();

  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await expect(page.getByLabel('Cliente')).toHaveValue(/.+/);
  await page.getByLabel('Título').fill('Reforma portal');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reforma portal' })).toBeVisible();

  await page.getByRole('button', { name: 'Añadir habitación' }).click();
  await page.getByLabel('Nombre').fill('Portal');
  await page.getByLabel('Altura del techo (cm)').fill('2,7 m');
  await page.getByRole('button', { name: 'Crear habitación' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Portal' })).toBeVisible();
  await expect(page.getByRole('listitem', { name: /^Pared / })).toHaveCount(4);

  const wallA = page.getByRole('listitem', { name: 'Pared A' });
  await expect(wallA.getByLabel('Altura (cm)')).toHaveValue('270');
  await wallA.getByLabel('Longitud (cm)').fill('abc');
  await wallA.getByLabel('Longitud (cm)').blur();
  await expect(wallA.getByText('Escribe un número')).toBeVisible();
  await wallA.getByLabel('Longitud (cm)').fill('245,5');
  await wallA.getByLabel('Longitud (cm)').blur();
  await expect(wallA.getByText('Medida', { exact: true })).toBeVisible();

  await waitSynced(page);
  const client = rowsOf(store, 'clients')[0];
  expect(client).toMatchObject({ name: 'Comunidad Calle Mayor 5', phone: '600123123' });
  expect(rowsOf(store, 'projects')[0]).toMatchObject({ title: 'Reforma portal', client_id: client?.['id'] });
  const walls = rowsOf(store, 'walls');
  expect(walls).toHaveLength(4);
  expect(walls.find((w) => w['label'] === 'A')).toMatchObject({ length_mm: 2455, height_mm: 2700 });

  await page.getByRole('link', { name: /Reforma portal/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Portal' }).getByText('1 de 4 paredes medidas')).toBeVisible();
});

test('sin conexión guarda en el dispositivo y sincroniza al volver la red', async ({ page, context }) => {
  // La app descarga sus pantallas en segundo plano tras arrancar; después se corta la red.
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await createProject(page, 'Obra sin cobertura');
  await expect(page.getByRole('status').filter({ hasText: 'Sin conexión · 1 cambio pendiente' }).first()).toBeVisible();
  expect(rowsOf(store, 'projects')).toHaveLength(0);

  await mainNav(page).getByRole('link', { name: 'Proyectos' }).click();
  await expect(page.getByRole('link', { name: /Obra sin cobertura/ })).toBeVisible();

  await context.setOffline(false);
  await waitSynced(page);
  expect(rowsOf(store, 'projects')).toEqual([expect.objectContaining({ title: 'Obra sin cobertura' })]);
});

test('guarda versiones inmutables del proyecto', async ({ page }) => {
  await createProject(page, 'Proyecto con versiones');
  await page.getByLabel('Motivo de la versión').fill('Toma de datos inicial');
  await page.getByRole('button', { name: 'Guardar versión' }).click();
  await expect(page.getByText('Versión 1 guardada.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Historial de versiones' })).toContainText('Versión 1 · Toma de datos inicial');
  const [version] = rowsOf(store, 'project_versions');
  expect(version).toMatchObject({ version_number: 1, reason: 'Toma de datos inicial' });
  expect(version?.['snapshot']).toMatchObject({ schema: 2, project: { title: 'Proyecto con versiones' } });
});

test('archiva un proyecto y lo recupera desde Ver archivados', async ({ page }) => {
  await createProject(page, 'Obra terminada');
  await page.getByRole('button', { name: 'Archivar proyecto' }).click();
  await expect(page.getByText('Proyecto archivado')).toBeVisible();
  await page.goto('/proyectos');
  await expect(page.getByText('Todavía no hay proyectos')).toBeVisible();
  await page.getByLabel('Ver archivados').check();
  await page.getByRole('link', { name: /Obra terminada/ }).click();
  await page.getByRole('button', { name: 'Recuperar proyecto' }).click();
  await expect(page.getByText('Proyecto archivado')).toBeHidden();
});

test('elimina una pared solo tras confirmar nombrándola', async ({ page }) => {
  await createProject(page, 'Obra paredes');
  await page.getByRole('button', { name: 'Añadir habitación' }).click();
  await page.getByLabel('Nombre').fill('Cocina');
  await page.getByLabel('Número de paredes').fill('2');
  await page.getByRole('button', { name: 'Crear habitación' }).click();
  const wallB = page.getByRole('listitem', { name: 'Pared B' });
  await wallB.getByRole('button', { name: 'Eliminar pared' }).click();
  await wallB.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('listitem', { name: /^Pared / })).toHaveCount(2);
  await wallB.getByRole('button', { name: 'Eliminar pared' }).click();
  await wallB.getByRole('button', { name: 'Eliminar pared B' }).click();
  await expect(page.getByRole('listitem', { name: /^Pared / })).toHaveCount(1);
  await waitSynced(page);
  expect(rowsOf(store, 'walls').map((w) => w['label'])).toEqual(['A']);
});

test('guarda los datos de empresa en Ajustes', async ({ page }) => {
  await mainNav(page).getByRole('link', { name: 'Ajustes' }).click();
  await page.getByLabel('Nombre de la empresa').fill('ITREC Instalaciones');
  await page.getByLabel('Nombre de la empresa').blur();
  await page.getByLabel('IVA por defecto (%)').fill('150');
  await page.getByLabel('IVA por defecto (%)').blur();
  await expect(page.getByText('El IVA debe estar entre 0 y 100 %.')).toBeVisible();
  await waitSynced(page);
  expect(rowsOf(store, 'profiles')[0]).toMatchObject({ company_name: 'ITREC Instalaciones', default_vat_rate: 21 });
});
