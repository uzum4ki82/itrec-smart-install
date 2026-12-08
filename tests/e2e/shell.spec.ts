import { expect, test } from '@playwright/test';
import { login, mainNav, mockAuth } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockAuth(page);
  await page.goto('/');
  await login(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible();
});

test('muestra la navegación principal con identidad ITREC', async ({ page }) => {
  await expect(page.getByRole('img', { name: /ITREC/ }).filter({ visible: true }).first()).toBeVisible();
  for (const name of ['Inicio', 'Proyectos', 'Clientes', 'Ajustes']) {
    await expect(mainNav(page).getByRole('link', { name })).toBeVisible();
  }
});

test('las pantallas no implementadas indican su fase', async ({ page }) => {
  await page.goto('/presupuestos');
  await expect(page.getByRole('heading', { level: 1, name: 'Presupuestos' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Disponible en la fase 9' })).toBeVisible();
});

test('la navegación lleva a la pantalla correcta', async ({ page }) => {
  await mainNav(page).getByRole('link', { name: 'Clientes' }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible();
});

test('una ruta desconocida muestra la página de error con salida', async ({ page }) => {
  await page.goto('/no-existe');
  await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(page).toHaveURL(/\/$/);
});
