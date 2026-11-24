// Experiment pages (ADR 0017): present only in builds made with RACECRAFT_EXPERIMENTS=1 after
// `RACECRAFT_EXPERIMENTS=1 npm run data`. Every test skips when the page is not in the build.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SPRINT = '/stock-car/2026/curvelo-1/corrida-1/';
const MAIN = '/stock-car/2026/curvelo-1/corrida-2/';

async function openOrSkip(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  test.skip(response?.status() === 404, `${path} is not in this build (RACECRAFT_EXPERIMENTS=1 and its dataset needed)`);
}

test.describe('Stock Car debriefs (experimental)', () => {
  for (const [path, kind] of [[SPRINT, 'Corrida Sprint'], [MAIN, 'Corrida Principal'], [`/en${SPRINT}`, 'Sprint Race'], [`/en${MAIN}`, 'Main Race']] as const) {
    test(`${path}: badge, source line and the "can't show" list`, async ({ page }) => {
      await openOrSkip(page, path);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(kind);
      await expect(page.locator('[data-experimental-badge]')).toHaveText('Experimental');
      await expect(page.locator('[data-source-line]')).toHaveText(path.startsWith('/en') ? 'Timing: Chronon' : 'Cronometragem: Chronon');
      await expect(page.locator('[data-cant-show] li')).toHaveCount(5);
      await expect(page.locator('footer')).toContainText('Chronon');
      await expect(page.locator('footer')).not.toContainText('TracingInsights');
    });
  }

  test('sprint: the inverted-grid note, Elias wins from the first start position', async ({ page }) => {
    await openOrSkip(page, SPRINT);
    await expect(page.locator('[data-inverted-grid]')).toContainText('art. 8.2');
    const first = page.locator('#classification tbody tr').first();
    await expect(first).toContainText('Enzo Elias');
    await expect(first.locator('td').nth(3)).toHaveText('1');
  });

  test('main race: no inverted-grid note; Fraga wins; the likely safety car is labelled as an estimate', async ({ page }) => {
    await openOrSkip(page, MAIN);
    await expect(page.locator('[data-inverted-grid]')).toHaveCount(0);
    await expect(page.locator('#classification tbody tr').first()).toContainText('Felipe Fraga');
    await expect(page.locator('[data-sc-label]')).toHaveText('provável safety car (estimado pelos tempos)');
    await expect(page.locator('#slow-laps li').first()).toContainText('V6–V8');
    await expect(page.locator('[data-stint-pace-label]')).toHaveText('queda de ritmo por volta de stint (pneu + combustível, não separáveis)');
  });

  test('the lap chart reads lap by lap and marks the estimated safety car', async ({ page }) => {
    await openOrSkip(page, `/en${MAIN}`);
    const section = page.locator('#positions');
    await section.scrollIntoViewIfNeeded();
    await expect(section.locator('svg.chart')).toBeVisible();
    await expect(section.locator('svg.chart')).toContainText('likely SC');
  });

  test('phones: no sideways scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout only');
    await openOrSkip(page, MAIN);
    for (const id of ['#positions', '#lap-times']) await page.locator(id).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  });

  for (const scheme of ['light', 'dark'] as const) {
    for (const path of [SPRINT, `/en${MAIN}`]) {
      test(`axe (serious, critical) ${scheme} ${path}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await openOrSkip(page, path);
        await page.waitForLoadState('networkidle');
        const results = await new AxeBuilder({ page }).disableRules(['region']).analyze();
        const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(blocking.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
      });
    }
  }
});
