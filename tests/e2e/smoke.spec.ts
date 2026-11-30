// Smoke + accessibility over the built site. Needs `npm run data` and `npm run build` first.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const RACE = '/debrief/2026/sao-paulo/';
const TRACK = '/lab/2026/belgian/';

test.describe('pages render in both locales', () => {
  for (const [path, heading] of [['/', 'Racecraft'], ['/en/', 'Racecraft'], ['/debrief/', 'Debriefs das corridas'], ['/en/lab/', 'Elevation lab']] as const) {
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
  await expect(footer.getByRole('link', { name: 'Pablo FELPs' })).toHaveAttribute('href', 'https://github.com/PabloFLPs');
});

test('race page: section nav marks where you are', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const nav = page.getByRole('navigation', { name: 'On this page' });
  await nav.getByRole('link', { name: 'Strategy' }).click();
  await expect(nav.getByRole('link', { name: 'Strategy' })).toHaveAttribute('aria-current', 'true');
  // The link in the address bar follows, so it can be shared from where you are.
  await expect(page).toHaveURL(/#strategy$/);
});

test('strategy and traffic: what stopping first was worth, and the cost of running in traffic', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  await expect(page.locator('[data-undercut-value]')).toContainText(/Stopping first was worth [+−]\d+\.\d s in this race \(median of \d+ duels/);
  const traffic = page.locator('#traffic');
  await expect(traffic.locator('[data-traffic-median]')).toContainText(/Median for this race: [+−]?\d+\.\d\d s per lap/);
  expect(await traffic.locator('[data-traffic] tbody tr').count()).toBeGreaterThanOrEqual(3);
});

test('season view: duels per driver, race by race, and wear against track temperature', async ({ page }) => {
  await page.goto('/en/debrief/');
  await page.locator('#season-2026 [data-season-link]').click();
  await expect(page).toHaveURL(/\/en\/debrief\/2026\/temporada\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('2026 season: strategy, traffic and tyres');
  await expect(page.locator('[data-descriptive]')).toBeVisible();
  expect(await page.locator('[data-season-duels] tbody tr').count()).toBeGreaterThan(5);
  const races = page.locator('[data-season-races] tbody tr');
  expect(await races.count()).toBeGreaterThan(5);
  await expect(page.locator('[data-season-races] tbody tr[data-race="sao-paulo"]')).toContainText('°C');
  expect(await page.locator('[data-wear-temperature] circle').count()).toBeGreaterThan(5);
  await races.filter({ hasText: 'São Paulo' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/en\/debrief\/2026\/sao-paulo\/$/);
});

test('my driver: chosen once, highlighted in the table and kept on another race', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  await expect(page.locator('astro-island:has(select)').first()).not.toHaveAttribute('ssr', ''); // client:idle hydrated
  await page.getByLabel('My driver').selectOption('HAM');
  await expect(page.locator('#classification tr[data-driver="HAM"]')).toHaveClass(/is-mine/);
  await page.goto('/en/debrief/2026/british/');
  await expect(page.getByLabel('My driver')).toHaveValue('HAM');
  await expect(page.locator('#classification tr[data-driver="HAM"]')).toHaveClass(/is-mine/);
});

test('glossary: a section explains its terms and links to the full list', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  await page.locator('#strategy').getByRole('button', { name: 'Terms: what they mean in this section' }).click();
  await expect(page.getByText('Stopping before a rival to use the faster new tyres')).toBeVisible();
  await page.goto('/en/glossary/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glossary');
});

test('quick search: Ctrl+K, type without accents, Enter opens the race', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('astro-island:has(button[aria-keyshortcuts])')).not.toHaveAttribute('ssr', ''); // hydrated
  // React hydrates islands inside startTransition, so the island loses `ssr` before its effects (the
  // shortcut listener) run; on a slow runner the first Ctrl+K can land in that gap. Press until the
  // dialog opens (a second press while it is open does nothing).
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(page.locator('dialog[open]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await page.keyboard.type('sao paulo');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/debrief\/2026\/sao-paulo\/$/);
});

test('race index filters to wet races', async ({ page }) => {
  await page.goto('/en/debrief/');
  const all = await page.locator('.race-list > li:visible').count();
  await page.getByRole('button', { name: 'With rain' }).click();
  const wet = await page.locator('.race-list > li:visible').count();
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
  await expect(russell).toContainText('No lap (out on L1 or did not start)'); // no completed lap: the feed can't tell DNS from a lap-1 retirement
});

test.describe('accessibility (axe, serious and critical), both themes', () => {
  for (const scheme of ['light', 'dark'] as const) {
    for (const path of ['/', '/debrief/', `/en${RACE}`, '/lab/', TRACK, '/en/debrief/2026/temporada/']) {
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
  await page.locator('#relief').scrollIntoViewIfNeeded();
  await expect(page.locator('#relief astro-island').first()).not.toHaveAttribute('ssr', ''); // client:visible hydrated
  await page.getByRole('button', { name: 'Percorrer a volta' }).click();
  const pause = page.getByRole('button', { name: 'Pausar' });
  await expect(pause).toBeVisible();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
});

test('lab: without WebGL, a 2D map shows the dot and it follows the cursor', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    // Pretend the browser has no WebGL; 2D canvases keep working.
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto(TRACK);
  await page.locator('#relief').scrollIntoViewIfNeeded();
  const map = page.getByRole('img', { name: 'Mapa da pista com o carro na posição do cursor' });
  await expect(map).toBeVisible();
  const car = map.locator('circle[data-car]');
  const before = await car.getAttribute('cx');
  await page.getByRole('group', { name: 'Perfil de altitude' }).press('Shift+ArrowRight');
  await expect(car).not.toHaveAttribute('cx', before ?? '');
});

test('ghost lap: both cars on the map, play/pause, keyboard scrubbing and a shared cursor', async ({ page }) => {
  await page.goto(`/en${RACE}?duel=NOR-VER`);
  await page.locator('#duel').scrollIntoViewIfNeeded();
  const map = page.getByRole('img', { name: 'Track map with NOR and VER on the same ghost lap' });
  await expect(map).toBeVisible();
  await expect(map.locator('circle[data-car]')).toHaveCount(2);
  await expect(page.getByTestId('ghost-gap')).toHaveText('Side by side');
  const slider = page.getByRole('slider', { name: /Replay time/ });
  await slider.focus();
  for (let i = 0; i < 50; i++) await slider.press('ArrowRight'); // 5 s into the lap
  await expect(slider).toHaveAttribute('aria-valuetext', /^0:05\.000 of 1:/);
  await expect(page.getByTestId('ghost-gap')).toHaveText(/^(NOR|VER) ahead by \d+ m \(\d\.\d s\)$|^Side by side$/);
  await expect(page.getByTestId('duel-cursor')).toBeAttached(); // a vertical line has no width, so not "visible"
  await page.getByRole('button', { name: 'Run both laps' }).click();
  await expect(page.getByRole('button', { name: 'Pause' }).last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Pause' }).last().click();
  const after = await slider.inputValue();
  expect(Number(after)).toBeGreaterThan(5);
});

test('setup fingerprint: scatter and a table with time per corner type', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const section = page.locator('#setup');
  await section.scrollIntoViewIfNeeded();
  await expect(section.getByRole('heading', { name: 'Setup fingerprint' })).toBeVisible();
  await expect(section.getByRole('img', { name: /Top speed against minimum speed in fast corners/ })).toBeVisible();
  expect(await section.locator('tbody tr').count()).toBeGreaterThanOrEqual(6);
  await expect(section).toContainText('not an aerodynamic measurement');
  // Every time cell is a 0.05 s step or a dash.
  const cells = await section.locator('tbody td.num:nth-child(n+4)').allTextContents();
  for (const text of cells) expect(text).toMatch(/^(—|[+−±-]?\d\.\d{2} s)$/);
});

test('lab: the downforce lesson raises the corner speed and handles the no-grip-limit case', async ({ page }) => {
  await page.goto(`/en${TRACK}`);
  const lesson = page.locator('#lesson-3');
  await lesson.scrollIntoViewIfNeeded();
  await expect(lesson).toContainText('A model, not data');
  const result = lesson.getByTestId('downforce-result');
  await expect(result).toContainText('Highest speed through the corner');
  const radius = lesson.getByRole('slider', { name: 'Corner radius' });
  // Keys pressed before hydration move the native slider and are then reset by React: wait for it.
  await expect(lesson.locator('astro-island').first()).not.toHaveAttribute('ssr', '');
  await radius.focus();
  await radius.press('End');
  await expect(radius).toHaveAttribute('aria-valuetext', '400 m');
  await expect(result).toHaveText('At this radius the model has no grip limit');
  await lesson.getByRole('slider', { name: 'Downforce (CL·A)' }).press('Home');
  await expect(result).toContainText('Highest speed through the corner');
  await expect(page.locator('#zones [slot="actions"], #zones').first()).toContainText('Lesson 4');
});

test('chart drivers travel in the link, and picking drivers updates it', async ({ page }) => {
  await page.goto(`/en${RACE}?positions=HAM-ALO`);
  const positions = page.locator('#positions');
  await positions.scrollIntoViewIfNeeded();
  await expect(positions.getByRole('button', { name: 'HAM', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(positions.getByRole('button', { name: 'VER', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await positions.getByRole('button', { name: 'VER', exact: true }).click();
  await expect(page).toHaveURL(/positions=VER-HAM-ALO|positions=[A-Z-]*VER[A-Z-]*/);
  await expect(positions.getByRole('button', { name: 'VER', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('lap charts and the duel fit the screen width on phones (no sideways scroll)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await page.goto(`/en${RACE}`);
  for (const id of ['#positions', '#trace', '#lap-times', '#duel']) {
    await page.locator(id).scrollIntoViewIfNeeded(); // islands hydrate when visible
    const frame = page.locator(`${id} .chart-frame`).first();
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.locator('[data-chart-width]').first()).not.toHaveAttribute('data-chart-width', '760');
    const overflow = await frame.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test('a lap chart opens as a table that follows the chosen drivers', async ({ page }) => {
  await page.goto(`/en${RACE}?laps=VER-NOR`);
  const section = page.locator('#lap-times');
  await section.scrollIntoViewIfNeeded();
  await section.getByText('Show as a table').click();
  const table = section.locator('table');
  await expect(table.locator('thead th')).toHaveCount(3);
  await expect(table.locator('thead')).toContainText('VER');
  await expect(table.locator('thead')).toContainText('NOR');
  await expect(table.locator('tbody tr')).toHaveCount(71);
  await expect(table.locator('tbody tr').nth(9).locator('td').first()).toHaveText(/^\d:\d\d\.\d{3}$|^—$/);
  await section.getByRole('button', { name: 'LEC', exact: true }).click();
  await expect(table.locator('thead th')).toHaveCount(4);
  const results = await new AxeBuilder({ page }).include('#lap-times').analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

test('duel on any lap: a stint\'s best lap loads on demand and goes in the link', async ({ page }) => {
  await page.goto(`/en${RACE}?duel=NOR-VER`);
  await page.locator('#duel').scrollIntoViewIfNeeded();
  const lapPicker = page.getByLabel('NOR’s lap');
  await expect(lapPicker).toBeVisible();
  const stintOption = lapPicker.locator('option', { hasText: 'Stint' }).first();
  const value = await stintOption.getAttribute('value');
  expect(value).toMatch(/^\d+$/);
  const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/sao-paulo/NOR.json')), lapPicker.selectOption(value ?? '')]);
  expect(response.ok()).toBe(true);
  await expect(page).toHaveURL(new RegExp(`duel=NOR\\.${value}-VER`));
  await expect(page.getByTestId('duel-legend')).toContainText(`NOR L${value}`);
  await expect(page.locator('#duel [data-export-lede]')).toContainText('chosen laps');
});

test('classification shows the qualifying position, labelled as not the grid', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const section = page.locator('#classification');
  await expect(section.locator('thead')).toContainText('Quali');
  await expect(section.locator('tbody tr').first().locator('td').nth(3)).toHaveText(/^P\d+$/);
  await expect(section).toContainText('not the starting grid');
});

test('tyre wear: stints grouped by compound with a fuel-corrected trend', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const section = page.locator('#tyre-wear');
  await section.scrollIntoViewIfNeeded();
  await expect(section.getByRole('heading', { level: 2 })).toHaveText('Tyre wear');
  await expect(section.locator('tbody td.num').last()).toHaveText(/^[+−-]?\d\.\d{3} s$/);
  await expect(section).toContainText('Fuel correction');
  await expect(section).toContainText('drying track'); // São Paulo dried out after the inter phase
});

test('race control: lanes on the lap grid and the stewards\' messages as text', async ({ page }) => {
  await page.goto(`/en${RACE}`);
  const section = page.locator('#race-control');
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator('.rc-mark[data-kind="penalty"]').first()).toBeAttached();
  const penalty = section.locator('li[data-kind="penalty"]').first();
  await expect(penalty).toContainText('Penalty · ALB');
  await expect(penalty).toContainText('REJOINING UNSAFELY');
  await page.goto(RACE);
  await expect(page.locator('#race-control li[data-kind="penalty"] [lang="en"]').first()).toBeAttached();
});

test('each race has a share image: Open Graph tags and a PNG to download', async ({ page, request }) => {
  await page.goto(RACE);
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toMatch(/\/og\/pt-br\/2026\/sao-paulo\.png$/);
  const link = page.locator('#summary a[data-share-image]');
  await expect(link).toHaveText('Imagem para compartilhar (PNG)');
  const response = await request.get((await link.getAttribute('href')) ?? '');
  expect(response.headers()['content-type']).toContain('image/png');
  expect((await response.body()).length).toBeGreaterThan(10_000);
});

test('race index: one list per season, newest first, and 2025 races open', async ({ page }) => {
  await page.goto('/en/debrief/');
  const seasons = page.locator('section[data-season] > h2');
  await expect(seasons).toHaveText(['2026 season', '2025 season']);
  await page.locator('section[data-season="2025"] a', { hasText: 'Saudi Arabia' }).click();
  await expect(page).toHaveURL(/\/en\/debrief\/2025\/saudi-arabian\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Saudi Arabian Grand Prix');
});

test('lab: the guided course lists stops in lap order and ticks a stop once its exercise is done', async ({ page }) => {
  await page.goto(`/en${TRACK}`);
  const course = page.locator('#course');
  await course.scrollIntoViewIfNeeded();
  const stops = course.locator('li');
  expect(await stops.count()).toBeGreaterThanOrEqual(5);
  expect(await stops.count()).toBeLessThanOrEqual(7);
  await expect(course.locator('[data-course-progress]')).toHaveText(/^0 of \d exercises done$/);
  // Mark the first exercise as done in the challenge scoreboard, as the challenge itself would.
  const zoneKey = await course.locator('button[data-challenge]').first().getAttribute('data-challenge');
  await page.evaluate((key) => {
    localStorage.setItem('racecraft:challenge:2026/belgian', JSON.stringify({ [`${key}|gt3`]: { ok: true, lossSec: 0.01, attempts: 1 } }));
    window.dispatchEvent(new CustomEvent('racecraft:stored', { detail: 'racecraft:challenge:2026/belgian' }));
  }, zoneKey);
  await expect(course.locator('[data-course-progress]')).toHaveText(/^1 of \d exercises done$/);
  await course.locator('button[data-challenge]').first().click();
  await expect(page.locator('#challenge')).toHaveAttribute('data-zone', zoneKey ?? '');
});

test('lab: the realistic model brakes earlier, reports F1 energy recovery and scores apart', async ({ page }) => {
  await page.goto(`/en${TRACK}`);
  const challenge = page.locator('#challenge');
  await challenge.scrollIntoViewIfNeeded();
  // A click before hydration is lost (under load the F1 click was, and the run used the GT3): wait for it.
  await expect(challenge.locator('astro-island').first()).not.toHaveAttribute('ssr', '');
  await challenge.getByRole('button', { name: 'F1', exact: true }).click();
  await expect(challenge.getByRole('button', { name: 'F1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await challenge.getByRole('button', { name: 'Realistic', exact: true }).click();
  await expect(challenge.getByRole('button', { name: 'Realistic', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(challenge.locator('[data-model-hint]')).toBeVisible();
  await challenge.locator('input[type=range]').fill('380');
  await challenge.getByRole('button', { name: 'Brake', exact: true }).click();
  await expect(challenge.locator('[data-recovered]')).toContainText('kJ', { timeout: 5000 });
  await expect(challenge.locator('table')).toContainText('F1 (realistic)');
});

test('lab: the 3D view follows the car and answers the keyboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/en${TRACK}`);
  await page.locator('#relief').scrollIntoViewIfNeeded();
  const view = page.locator('#relief [aria-roledescription="3D view"]');
  await expect(page.locator('#relief astro-island').first()).not.toHaveAttribute('ssr', ''); // hydrated: WebGL probed
  await page.waitForTimeout(200);
  test.skip((await view.getAttribute('tabindex')) === null, 'no WebGL in this browser');
  const followButton = page.getByRole('button', { name: 'Follow the car' });
  await followButton.click();
  await expect(followButton).toHaveAttribute('aria-pressed', 'true');
  await view.focus();
  for (const key of ['ArrowRight', 'ArrowUp', '+', '-']) await page.keyboard.press(key);
  await page.keyboard.press('f');
  await expect(view).toHaveAttribute('data-follow', 'false');
  await page.keyboard.press('f');
  await page.keyboard.press('0'); // recentring also stops following
  await expect(view).toHaveAttribute('data-follow', 'false');
  await expect(page.locator('#relief-keys')).toContainText('F follows the car');
  expect(errors).toEqual([]);
});

test('lab: the elevation profile and the challenge chart fit the screen on phones', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await page.goto(TRACK);
  for (const id of ['#relief', '#challenge']) {
    await page.locator(id).scrollIntoViewIfNeeded();
    const chart = page.locator(`${id} [data-chart-width]`).last();
    await expect(chart).not.toHaveAttribute('data-chart-width', /^(720|760)$/);
    const overflow = await chart.evaluate((element) => {
      const frame = element.closest('.chart-frame');
      return frame === null ? 0 : frame.scrollWidth - frame.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test('unserved time penalties are added to the result (Monaco 2026: Hadjar third, Gasly +10 s)', async ({ page }) => {
  await page.goto('/en/debrief/2026/monaco/');
  const rows = page.locator('#classification tbody tr');
  await expect(rows.nth(2)).toContainText('Hadjar');
  await expect(page.locator('#classification tr', { hasText: 'Gasly' }).locator('[data-post-race-penalty]')).toHaveText('+10 s penalty');
  await expect(page.locator('#classification')).toContainText('disqualifications');
});

test.describe('interactive states pass axe (serious/critical), both themes', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${scheme}: lap readout and the open search dialog`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/en${RACE}`);
      await page.locator('#trace').scrollIntoViewIfNeeded();
      await expect(page.locator('#trace astro-island').first()).not.toHaveAttribute('ssr', ''); // hydrated
      const chart = page.locator('#trace .chart-frame');
      // Right after hydration the chart re-measures its width and re-renders, which can drop focus under
      // load (ROADMAP 5.A flake): focus and press again until the readout answers. Same assertion.
      await expect(async () => {
        await chart.focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#trace [aria-live="polite"]')).toContainText('Lap ', { timeout: 1500 });
      }).toPass({ timeout: 15_000 });
      const readout = await new AxeBuilder({ page }).include('#trace').analyze();
      expect(readout.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
      await page.locator('button[aria-keyshortcuts]').first().click();
      await page.keyboard.type('2025');
      await expect(page.locator('[role="option"]').first()).toBeVisible();
      const dialog = await new AxeBuilder({ page }).include('dialog').analyze();
      expect(dialog.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
    });
  }
});

test('lab: browser shortcuts pass through the focused 3D view', async ({ page }) => {
  await page.goto(`/en${TRACK}`);
  await page.locator('#relief').scrollIntoViewIfNeeded();
  await expect(page.locator('#relief astro-island').first()).not.toHaveAttribute('ssr', '');
  await page.waitForTimeout(200);
  const view = page.locator('#relief [aria-roledescription="3D view"]');
  test.skip((await view.getAttribute('tabindex')) === null, 'no WebGL in this browser');
  await view.focus();
  await page.keyboard.press('Control+f');
  await expect(view).toHaveAttribute('data-follow', 'false');
});

test('sectors: best sectors, theoretical lap and the fastest per sector marked', async ({ page }) => {
  await page.goto('/en/debrief/2026/italian/');
  const section = page.locator('#sectors');
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator('thead')).toContainText('Theoretical lap');
  await expect(section.locator('[data-sector-best="true"]')).toHaveCount(3);
  await expect(section.locator('tbody tr').first().locator('td').nth(4)).toHaveText(/^\d:\d\d\.\d{3}$/);
});

test('pace by compound: an estimate with its error, the reference compound named', async ({ page }) => {
  await page.goto('/en/debrief/2026/italian/');
  const block = page.locator('#tyre-wear [data-compound-pace]');
  await block.scrollIntoViewIfNeeded();
  await expect(block).toContainText('compared with the hard');
  await expect(block.locator('tbody tr').first()).toContainText('reference');
  await expect(block.locator('tbody')).toContainText(/faster \(± 0\.\d\d s\)|no clear difference|too uncertain/);
});

test('link previews: every kind of page has an absolute og:url, title, description and a PNG card', async ({ page, request }) => {
  for (const path of ['/', '/en/lab/', '/lab/2026/belgian/', '/en/glossary/', '/experimentos/', '/debrief/2026/temporada/']) {
    await page.goto(path);
    const meta = async (selector: string): Promise<string> => (await page.locator(selector).getAttribute('content')) ?? '';
    expect(await meta('meta[property="og:url"]')).toBe(`https://racecraft-page.vercel.app${path}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://racecraft-page.vercel.app${path}`);
    expect(await meta('meta[property="og:site_name"]')).toBe('Racecraft');
    expect(await meta('meta[property="og:description"]')).not.toBe('');
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    const image = new URL(await meta('meta[property="og:image"]'));
    expect(image.origin).toBe('https://racecraft-page.vercel.app');
    const response = await request.get(image.pathname);
    expect(response.status(), image.pathname).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
  }
});

test('no Content Security Policy violations while using the site (export, search, 3D)', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { cspViolations: string[] }).cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => (window as unknown as { cspViolations: string[] }).cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`));
  });
  const violations = (): Promise<string[]> => page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations);
  await page.goto(`/en${RACE}`);
  await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveCount(1);
  const section = page.locator('#strategy');
  await section.scrollIntoViewIfNeeded();
  await Promise.all([page.waitForEvent('download'), section.getByRole('button', { name: 'Download PNG' }).click()]);
  await page.locator('button[aria-keyshortcuts]').first().click();
  await page.keyboard.type('2025');
  await expect(page.locator('[role="option"]').first()).toBeVisible();
  expect(await violations()).toEqual([]);
  for (const path of ['/lab/2026/belgian/', '/circuitos/curvelo/', '/not-so-stock/2024/2-etapa/', '/circuito-dos-cristais/', '/']) {
    const response = await page.goto(path);
    if (response?.status() === 404) continue;
    await page.waitForLoadState('networkidle');
    expect(await violations(), path).toEqual([]);
  }
});
