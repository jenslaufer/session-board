import { test, expect } from '@playwright/test';

test('11 rows fit one screen at 390x844', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-row]')).toHaveCount(11);
  const { sh, ih } = await page.evaluate(() => ({ sh: document.scrollingElement.scrollHeight, ih: innerHeight }));
  expect(sh).toBeLessThanOrEqual(ih);
});

test('no horizontal overflow at 360x800, light and dark', async ({ page }) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    await expect(page.locator('[data-row]')).toHaveCount(11);
    const { sw, cw } = await page.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, cw: document.scrollingElement.clientWidth }));
    expect(sw).toBeLessThanOrEqual(cw);
  }
});

test('tap opens sheet with todos', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-row="d01"]').click();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#sheet')).toContainText('Zahlen für Q4 freigeben?');
  await expect(page.locator('#sheet')).toContainText('Frist heute');
});

test('project filter narrows rows and counts', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-filter="Blorbix"]').click();
  await expect(page.locator('[data-row]')).toHaveCount(4);
  await expect(page.locator('[data-section="jetzt"] [data-count]')).toHaveText('1');
  await page.locator('[data-filter="all"]').click();
  await expect(page.locator('[data-row]')).toHaveCount(11);
});

test('leftover warning and running ring', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-row="d11"] [data-warn]')).toBeVisible();
  await expect(page.locator('[data-row="d08"] [data-running]')).toBeVisible();
  await expect(page.locator('#notice')).toContainText('Beispieldaten');
});

test('sheet lists leftovers in plain words', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-row="d04"]').click();
  await expect(page.locator('#sheet')).toContainText('2 Commits nicht hochgeladen');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sheet')).toBeHidden();
});

test('toast hidden on load', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-row]')).toHaveCount(11);
  await expect(page.locator('#toast')).toBeHidden();
});

test('project column is aligned across rows', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-row]')).toHaveCount(11);
  const xs = await page.locator('.row-project').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(xs).size).toBe(1);
});

test('short titles are not truncated at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(page.locator('[data-row]')).toHaveCount(11);
  const cut = await page.locator('.row-title').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
});

test('archive from sheet with undo', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-row="d10"]').click();
  await page.getByRole('button', { name: 'Archivieren' }).click();
  await expect(page.locator('#sheet')).toBeHidden();
  await expect(page.locator('[data-row="d10"]')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText('archiviert');
  await page.locator('#toast').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('[data-row="d10"]')).toHaveCount(1);
});

test('Aufräumen archives safe ones, skips DNS, undo restores', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Aufräumen' }).click();
  await expect(page.locator('[data-section="weg"] [data-row]')).toHaveCount(1);
  await expect(page.locator('#toast')).toContainText('2 archiviert');
  await expect(page.locator('#toast')).toContainText('DNS-Umzug übersprungen');
  await page.locator('#toast').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('[data-section="weg"] [data-row]')).toHaveCount(3);
});

test('tag picker assigns a project to an untagged repo', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-row="d06"]').click();
  await page.getByRole('button', { name: 'Projekt zuordnen' }).click();
  await expect(page.locator('#sheet')).toContainText('Gilt für alle Sessions aus network-success-sim');
  await page.locator('#sheet [data-pick="Blorbix"]').click();
  await expect(page.locator('[data-row="d06"] .row-project')).toHaveText('Blorbix');
  await page.locator('[data-row="d06"]').click();
  await page.getByRole('button', { name: 'Projekt ändern' }).click();
  await page.locator('#sheet input[name="project"]').fill('Netzwerk');
  await page.locator('#sheet').getByRole('button', { name: 'Neu anlegen' }).click();
  await expect(page.locator('[data-row="d06"] .row-project')).toHaveText('Netzwerk');
});

test('archive view: search and resume', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Archiv' }).click();
  await expect(page).toHaveURL(/#archiv$/);
  await page.locator('input[type="search"]').fill('Kippball');
  await expect(page.locator('[data-archive-row]')).toHaveCount(1);
  await page.locator('[data-archive-row]').click();
  await expect(page.locator('#sheet').getByRole('button', { name: 'Fortsetzen' })).toBeVisible();
  await page.locator('#sheet').getByRole('button', { name: 'Fortsetzen' }).click();
  await expect(page.locator('#sheet code')).toContainText('claude --resume');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Zurück' }).click();
  await expect(page.locator('[data-row]')).toHaveCount(11);
});
