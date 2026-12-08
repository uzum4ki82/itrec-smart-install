import type { Page } from '@playwright/test';

export const TEST_EMAIL = 'instalador@itrec.test';

function b64url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

/** Token con forma de JWT (no firmado): solo se usa contra el servidor simulado. */
function fakeJwt(sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub, role: 'authenticated', aud: 'authenticated', email: TEST_EMAIL, exp: now + 3600, iat: now })}.firma`;
}

/**
 * Simula Supabase Auth: acepta TEST_EMAIL con la contraseña "Correcta2026" y rechaza el resto
 * con la misma respuesta que da el servidor real (400 invalid_credentials).
 */
export async function mockAuth(page: Page): Promise<void> {
  const userId = '00000000-0000-4000-8000-000000000001';
  const user = {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    email: TEST_EMAIL,
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  await page.route('**/auth/v1/token?grant_type=password', async (route) => {
    const body = route.request().postDataJSON() as { email: string; password: string };
    if (body.email === TEST_EMAIL && body.password === 'Correcta2026') {
      const now = Math.floor(Date.now() / 1000);
      await route.fulfill({
        json: { access_token: fakeJwt(userId), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'refresco', user },
      });
    } else {
      await route.fulfill({ status: 400, json: { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' } });
    }
  });
  await page.route('**/auth/v1/logout**', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/auth/v1/recover**', (route) => route.fulfill({ json: {} }));
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));
}

export async function login(page: Page, password = 'Correcta2026'): Promise<void> {
  await page.getByLabel('Correo electrónico').fill(TEST_EMAIL);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' }).filter({ visible: true });
