// Smoke + accessibility over the built site. Needs `npm run data` and `npm run build` first.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const RACE = '/debrief/2026/sao-paulo/';
const TRACK = '/lab/2026/belgian/';

test.describe('pages render in both locales', () => {
  for (const [path, heading] of [['/', 'Racecraft'], ['/en/', 'Racecraft'], ['/debrief/', 'Debriefs da temporada'], ['/en/lab/', 'Elevation lab']] as const) {
    test(`${path} shows "${heading}"`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    });
  }

  test('the language switch keeps the page', async ({ page }) => {
    await page.goto(RACE);
    await page.locator('header').getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(new RegExp(`/en${RACE}$`));
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test('race page: summary, charts and a telemetry duel for any pair', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  await expect(page.locator('#summary li').first()).toContainText('won by');
  await page.locator('#duel').scrollIntoViewIfNeeded();
  await expect(page.locator('#duel svg.chart')).toBeVisible();
  await page.getByLabel('Driver B').selectOption('HAM');
  await expect(page.locator('#duel-title')).toContainText('Hamilton');
  await expect(page.locator('#duel [data-export-lede]')).toContainText('HAM');
});

test('a section exports as PNG and as a 1080×1920 story', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const section = page.locator('#strategy');
  await section.scrollIntoViewIfNeeded();
  const [png] = await Promise.all([page.waitForEvent('download'), section.getByRole('button', { name: 'Download PNG' }).click()]);
  expect(png.suggestedFilename()).toBe('sao-paulo-2026-strategy.png');
  const [story] = await Promise.all([page.waitForEvent('download'), section.getByRole('button', { name: 'Download 9:16' }).click()]);
  expect(story.suggestedFilename()).toBe('sao-paulo-2026-strategy-9x16.png');
});

test('a duel deep link opens that pair, and picking a driver updates the link', async ({ page }) => {
  await page.goto(`/en${RACE}?duel=HAM-RUS`);
  await page.locator('#duel').scrollIntoViewIfNeeded();
  await expect(page.locator('#duel-title')).toContainText('Hamilton × Russell');
  await page.getByLabel('Driver B').selectOption('VER');
  await expect(page).toHaveURL(/duel=HAM-VER/);
});

test('the footer credits the data source and links both sections', async ({ page }) => {
  await page.goto('/en/');
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: 'TracingInsights' })).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Elevation lab' })).toBeVisible();
});

test('race index filters to wet races', async ({ page }) => {
  await page.goto('/en/debrief/');
  const all = await page.locator('#race-list > li:visible').count();
  await page.getByRole('button', { name: 'With rain' }).click();
  const wet = await page.locator('#race-list > li:visible').count();
  expect(wet).toBeGreaterThan(0);
  expect(wet).toBeLessThan(all);
});

test('lab: a zone goes to the challenge before it has hydrated, and an attempt is judged and saved', async ({ page }) => {
  await page.goto(`/en${TRACK}`);
  const button = page.locator('[data-challenge]').nth(1); // not the default zone
  const zone = await button.getAttribute('data-challenge');
  await button.click(); // the challenge section is still off-screen and not hydrated here
  await expect(page.locator('#challenge select')).toHaveValue(zone ?? '');
  await page.locator('#challenge input[type=range]').fill('380');
  await page.getByRole('button', { name: 'Brake', exact: true }).click();
  await expect(page.locator('#challenge').getByText('Safe, but early')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#challenge').getByText('Your best results')).toBeVisible();
});

test('lab: the scoreboard still works for the page when localStorage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await page.goto(`/en${TRACK}`);
  await page.locator('#challenge').scrollIntoViewIfNeeded();
  await page.locator('#challenge input[type=range]').fill('380');
  await page.getByRole('button', { name: 'Brake', exact: true }).click();
  await expect(page.locator('#challenge').getByText('Your best results')).toBeVisible({ timeout: 5000 });
});

test('race page: lapped cars and retirements are told apart', async ({ page }) => {
  await page.goto('/en/debrief/2026/belgian/');
  const russell = page.locator('#classification tr', { hasText: 'Russell' });
  await expect(russell).toContainText('Retired');
});

test.describe('accessibility (axe, serious and critical), both themes', () => {
  for (const scheme of ['light', 'dark'] as const) {
    for (const path of ['/', '/debrief/', `/en${RACE}`, '/lab/', TRACK]) {
      test(`${scheme} ${path}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        if (scheme === 'light') await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        else await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
        const results = await new AxeBuilder({ page }).disableRules(['region']).analyze();
        const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(blocking.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
      });
    }
  }
});

test('theme toggle switches, persists and survives navigation', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/en/');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/en/debrief/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('lab: play becomes pause with a visible label', async ({ page }) => {
  await page.goto(TRACK);
  await page.getByRole('button', { name: 'Percorrer a volta' }).click();
  const pause = page.getByRole('button', { name: 'Pausar' });
  await expect(pause).toBeVisible();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
});
