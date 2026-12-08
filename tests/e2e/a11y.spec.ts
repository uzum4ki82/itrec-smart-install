import { expect, test, type Page } from '@playwright/test';
import { login, mockAuth } from './helpers';

/**
 * Comprobación básica de accesibilidad y uso táctil (FASE 12), sin dependencias:
 * todo control tiene nombre accesible, las imágenes tienen texto alternativo,
 * no hay desbordamiento horizontal y en Android los botones miden al menos 44 px.
 */
async function audit(page: Page, android: boolean) {
  return page.evaluate((checkTargets) => {
    const problems: string[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const name = (el: Element) => {
      const labelled = el.getAttribute('aria-labelledby');
      const byId = labelled ? labelled.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '';
      const labels = 'labels' in el ? Array.from((el as HTMLInputElement).labels ?? []).map((l) => l.textContent ?? '').join(' ') : '';
      return [el.getAttribute('aria-label'), byId, labels, el.textContent, el.getAttribute('title'), el.getAttribute('alt')].join(' ').trim();
    };
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')) {
      if (!visible(el) && !(el instanceof HTMLInputElement && el.type === 'file')) continue;
      if (!name(el)) problems.push(`Sin nombre: <${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}">`);
      if (checkTargets && visible(el) && (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && el.getBoundingClientRect().height < 44)
        problems.push(`Botón de menos de 44 px: «${name(el).slice(0, 40)}»`);
    }
    for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) problems.push(`Imagen sin alt: ${img.src}`);
    if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push(`Desborde horizontal: ${document.documentElement.scrollWidth} > ${window.innerWidth}`);
    if (document.documentElement.lang !== 'es') problems.push('Falta lang="es"');
    return problems;
  }, android);
}

test('las pantallas principales son accesibles y usables con el dedo', async ({ page }, info) => {
  await mockAuth(page);
  await page.goto('/');
  await login(page);
  await page.getByRole('main').getByRole('link', { name: 'Nuevo proyecto' }).click();
  await page.getByLabel('Título').fill('Obra accesible');
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Obra accesible' })).toBeVisible();
  const projectUrl = page.url();
  const android = info.project.name === 'android';
  const results: Record<string, string[]> = {};
  for (const path of ['/', '/proyectos', '/clientes', '/ajustes', '/materiales', '/presupuestos', '/documentos', '/mediciones', new URL(projectUrl).pathname]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const problems = await audit(page, android);
    if (problems.length) results[path] = problems;
  }
  await page.goto(projectUrl);
  await page.getByRole('button', { name: 'Nuevo presupuesto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Presupuesto / })).toBeVisible();
  const estimateProblems = await audit(page, android);
  if (estimateProblems.length) results['presupuesto'] = estimateProblems;
  expect(results).toEqual({});
});

test('la comprobación detecta controles sin nombre, botones pequeños y desbordes', async ({ page }) => {
  await page.goto('/acceso');
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.style.height = '20px';
    b.style.width = '20px';
    document.body.appendChild(b);
    const wide = document.createElement('div');
    wide.style.width = '3000px';
    wide.style.height = '1px';
    document.body.appendChild(wide);
  });
  const problems = await audit(page, true);
  expect(problems.some((p) => p.startsWith('Sin nombre: <button'))).toBe(true);
  expect(problems.some((p) => p.startsWith('Botón de menos de 44 px'))).toBe(true);
  expect(problems.some((p) => p.startsWith('Desborde horizontal'))).toBe(true);
});
