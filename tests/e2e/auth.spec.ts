import { expect, test } from '@playwright/test';
import { login, mainNav, mockAuth, TEST_EMAIL } from './helpers';

test.describe('con servidor de autenticación simulado', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page);
  });

  test('sin sesión, cualquier ruta lleva al acceso y vuelve a ella tras entrar', async ({ page }) => {
    await page.goto('/presupuestos');
    await expect(page).toHaveURL(/\/acceso\?volver=%2Fpresupuestos$/);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await login(page);
    await expect(page).toHaveURL(/\/presupuestos$/);
  });

  test('valida los campos antes de llamar al servidor', async ({ page }) => {
    let calls = 0;
    page.on('request', (r) => {
      if (r.url().includes('/auth/v1/token')) calls += 1;
    });
    await page.goto('/acceso');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Escribe tu correo.')).toBeVisible();
    await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
    await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
    expect(calls).toBe(0);
  });

  test('sin red, explica que no hay conexión', async ({ page }) => {
    await page.route('**/auth/v1/token?grant_type=password', (route) => route.abort('internetdisconnected'));
    await page.goto('/acceso');
    await login(page);
    await expect(page.getByRole('alert')).toContainText('No hay conexión con el servidor');
  });

  test('muestra un error claro si la contraseña es incorrecta', async ({ page }) => {
    await page.goto('/acceso');
    await login(page, 'Incorrecta1');
    await expect(page.getByRole('alert')).toContainText('El correo o la contraseña no coinciden');
    await expect(page).toHaveURL(/\/acceso/);
  });

  test('cierra sesión desde Ajustes', async ({ page }) => {
    await page.goto('/acceso');
    await login(page);
    await mainNav(page).getByRole('link', { name: 'Ajustes' }).click();
    await expect(page.getByText(TEST_EMAIL)).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/acceso$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/acceso$/);
  });

  test('solicita el enlace para restablecer la contraseña', async ({ page }) => {
    await page.goto('/acceso');
    await page.getByRole('button', { name: 'He olvidado mi contraseña' }).click();
    await expect(page.getByRole('heading', { name: 'Restablecer contraseña' })).toBeVisible();
    await page.getByLabel('Correo electrónico').fill(TEST_EMAIL);
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'recibirás un enlace' })).toBeVisible();
  });

  test('sin enlace válido, restablecer no permite cambiar la contraseña', async ({ page }) => {
    await page.goto('/restablecer');
    await expect(page.getByRole('heading', { name: 'Enlace no válido' })).toBeVisible();
  });

  test('una redirección externa en ?volver se ignora', async ({ page }) => {
    await page.goto('/acceso?volver=%2F%2Fevil.example');
    await login(page);
    await expect(page).toHaveURL(/localhost:\d+\/$/);
  });
});

// Requiere red hacia Supabase: E2E_REAL_SUPABASE=1 npm run test:e2e
test('contra el Supabase real: credenciales inexistentes se rechazan con mensaje en español', async ({ page }) => {
  test.skip(!process.env.E2E_REAL_SUPABASE, 'Define E2E_REAL_SUPABASE=1 para probar contra el servidor real');
  await page.goto('/acceso');
  await page.getByLabel('Correo electrónico').fill('no-existe@itrec.test');
  await page.getByLabel('Contraseña').fill('NoEsValida2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('El correo o la contraseña no coinciden', { timeout: 15_000 });
});
