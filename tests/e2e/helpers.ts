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
export const USER_ID = '00000000-0000-4000-8000-000000000001';

export async function mockAuth(page: Page): Promise<RestStore> {
  const userId = USER_ID;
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
  return mockRest(page);
}

type Row = Record<string, unknown>;
export type RestStore = Map<string, Map<string, Row>>;

/**
 * Simula la API REST de Supabase (PostgREST) en memoria, con las reglas que usa la app:
 * versión optimista (version=eq.N), contador de versión y respuesta con la fila guardada.
 * Mientras `blocked` sea true, responde como si no hubiera red.
 */
export async function mockRest(page: Page): Promise<RestStore> {
  const store: RestStore = new Map();
  const table = (name: string) => {
    let t = store.get(name);
    if (!t) store.set(name, (t = new Map()));
    return t;
  };
  const now = () => new Date().toISOString();
  table('profiles').set(USER_ID, {
    id: USER_ID, full_name: null, company_name: null, tax_id: null, phone: null, email: null, address: null, logo_path: null,
    default_vat_rate: 21, created_at: now(), updated_at: now(), version: 1,
  });

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const name = url.pathname.split('/').pop() ?? '';
    const eq = (key: string) => url.searchParams.get(key)?.replace(/^eq\./, '') ?? null;
    const id = eq('id');
    const version = eq('version');
    const rows = table(name);
    const matches = (row: Row) => (id === null || row['id'] === id) && (version === null || String(row['version']) === version);

    switch (request.method()) {
      case 'GET': {
        const offset = Number(url.searchParams.get('offset') ?? 0);
        const limit = Number(url.searchParams.get('limit') ?? 1000);
        const list = [...rows.values()].filter(matches).sort((a, b) => String(a['id']).localeCompare(String(b['id'])));
        return route.fulfill({ json: list.slice(offset, offset + limit) });
      }
      case 'POST': {
        const body = request.postDataJSON() as Row | Row[];
        const inserted: Row[] = [];
        for (const row of Array.isArray(body) ? body : [body]) {
          if (rows.has(String(row['id']))) {
            return route.fulfill({ status: 409, json: { code: '23505', message: `duplicate key value violates unique constraint "${name}_pkey"` } });
          }
          const stored = { ...row, owner_id: USER_ID, created_at: now(), updated_at: now(), ...(name === 'project_versions' ? {} : { version: 1 }) };
          rows.set(String(row['id']), stored);
          inserted.push(stored);
        }
        return route.fulfill({ status: 201, json: inserted });
      }
      case 'PATCH': {
        const patch = request.postDataJSON() as Row;
        const updated: Row[] = [];
        for (const row of rows.values()) {
          if (!matches(row)) continue;
          const next = { ...row, ...patch, updated_at: now(), version: Number(row['version']) + 1 };
          rows.set(String(row['id']), next);
          updated.push(next);
        }
        return route.fulfill({ json: updated });
      }
      case 'DELETE': {
        const removed: Row[] = [];
        for (const row of [...rows.values()]) {
          if (!matches(row)) continue;
          rows.delete(String(row['id']));
          removed.push({ id: row['id'] });
          if (name === 'rooms') for (const [wid, w] of table('walls')) if (w['room_id'] === row['id']) table('walls').delete(wid);
        }
        return route.fulfill({ json: removed });
      }
      default:
        return route.fulfill({ status: 405, json: { message: 'no soportado' } });
    }
  });
  // Storage privado: rutas {bucket}/{owner}/... como en Supabase.
  const files = table('storage.objects');
  await page.route('**/storage/v1/object/**', async (route) => {
    const request = route.request();
    const rest = decodeURIComponent(new URL(request.url()).pathname.split('/storage/v1/object/')[1] ?? '');
    const [bucket, ...pathParts] = rest.split('/');
    const path = pathParts.join('/');
    if (request.method() === 'POST' || request.method() === 'PUT') {
      if (!path.startsWith(`${USER_ID}/`)) return route.fulfill({ status: 403, json: { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' } });
      const key = `${bucket}/${path}`;
      if (files.has(key) && request.method() === 'POST') return route.fulfill({ status: 409, json: { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } });
      files.set(key, { key, size: request.postDataBuffer()?.length ?? 0, body: request.postDataBuffer() });
      return route.fulfill({ json: { Key: key, Id: key } });
    }
    if (request.method() === 'GET') {
      const file = files.get(`${bucket}/${path}`);
      if (!file) return route.fulfill({ status: 400, json: { statusCode: '404', error: 'not_found', message: 'Object not found' } });
      return route.fulfill({ status: 200, body: file['body'] as Buffer, contentType: 'image/jpeg' });
    }
    if (request.method() === 'DELETE') {
      const { prefixes } = request.postDataJSON() as { prefixes: string[] };
      for (const prefix of prefixes) files.delete(`${bucket}/${prefix}`);
      return route.fulfill({ json: prefixes.map((name) => ({ name })) });
    }
    return route.fulfill({ status: 405, json: {} });
  });
  return store;
}

/** Valores de una tabla del servidor simulado. */
export const rowsOf = (store: RestStore, table: string): Row[] => [...(store.get(table)?.values() ?? [])];

export async function login(page: Page, password = 'Correcta2026'): Promise<void> {
  await page.getByLabel('Correo electrónico').fill(TEST_EMAIL);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' }).filter({ visible: true });
