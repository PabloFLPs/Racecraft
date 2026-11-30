// Experiment pages (ADR 0017, 0018): in every build whose data step produced their datasets. Every test
// skips when the page is not in the build (a data step without the Chronon/OSM/DEM files).
import { AxeBuilder } from '@axe-core/playwright';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const SPRINT = '/stock-car/2026/curvelo-1/corrida-1/';
const MAIN = '/stock-car/2026/curvelo-1/corrida-2/';

async function openOrSkip(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  test.skip(response?.status() === 404, `${path} is not in this build (its dataset is missing)`);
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
    // Qualified 12th, started 1st: the top 12 reversed (Quali column, then Start).
    await expect(first.locator('[data-qualifying]')).toHaveText('12');
    await expect(first.locator('td').nth(4)).toHaveText('1');
    // #24's drive-through is a p lap too: the page says every pit-lane visit counts.
    await expect(page.locator('[data-any-visit]')).toContainText('drive-through');
    await expect(page.locator('[data-stewards-notes] li')).toHaveCount(2);
    await expect(page.locator('[data-stewards-notes]')).toContainText('#24 - DRIVE THROUGH POR EXCESSO DE VELOCIDADE EM BOX');
    await expect(page.locator('#classification tr[data-driver="11"]')).toContainText('1 volta completada');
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

  test('qualifying: the Quali column from the final qualifying sheet; round 1 keeps the original results and links the STJD revision', async ({ page }) => {
    await openOrSkip(page, '/stock-car/2026/curvelo-1/corrida-1/');
    await expect(page.locator('tr[data-driver="11"] [data-qualifying]')).toHaveText('1');
    await expect(page.locator('tr[data-driver="121"] [data-qualifying]')).toHaveText('33');
    await expect(page.locator('[data-qualifying-note]')).toContainText('12 primeiras');
    const revision = page.locator('[data-results-revised-later]');
    await expect(revision).toContainText('folha original');
    await expect(revision).toContainText('#38');
    await expect(revision).toContainText('de 2º para fora da classificação');
    await expect(revision.locator('a')).toHaveAttribute('href', /Stock-Prova-1-apos-STJD_CURVELO/);
    // Round 7 has no qualifying sheet of its own: no column rather than a wrong one.
    await openOrSkip(page, '/stock-car/2026/santa-cruz-do-sul-7/corrida-1/');
    await expect(page.locator('[data-qualifying]')).toHaveCount(0);
  });

  test('round 2 (Cascavel): the classification says it is the STJD revision, the only results published', async ({ page }) => {
    await openOrSkip(page, '/stock-car/2026/cascavel-2/corrida-2/');
    await expect(page.locator('[data-results-revised]')).toContainText('Resultado revisado pelo STJD');
    await expect(page.locator('[data-results-revised]')).toContainText('18 de junho de 2026');
    await openOrSkip(page, '/stock-car/2026/cascavel-10/corrida-2/');
    await expect(page.locator('[data-results-revised]')).toHaveCount(0);
  });

  test('round 6 main race: laps from the CSV (no start columns, the note says why); a disqualified car is listed as DQ', async ({ page }) => {
    await openOrSkip(page, '/stock-car/2026/velocitta-6/corrida-2/');
    await expect(page.locator('[data-laps-from-csv]')).toContainText('CSV');
    await expect(page.locator('#classification thead')).not.toContainText('Largada');
    await expect(page.locator('#classification tbody tr').first()).toContainText('Felipe Baptista');
    await expect(page.locator('#classification tbody tr[data-driver="12"]')).toContainText('Desclassificado (DQ)');
  });

  test('track and weather: measured track temperature, the estimate beside it, and the model weather', async ({ page }) => {
    await openOrSkip(page, '/stock-car/2026/curvelo-8/corrida-2/');
    const conditions = page.locator('[data-conditions]');
    test.skip((await conditions.count()) === 0, 'no weather or track temperatures in this build (data step offline without caches)');
    await expect(conditions).toContainText(/Corrida das \d{2}:\d{2} às \d{2}:\d{2}/);
    const measured = conditions.locator('[data-track-measured]');
    if (!(await measured.textContent())?.startsWith('Sem leituras')) {
      await expect(measured).toContainText(/Pista medida: \d+ °C em média, de \d+ a \d+ °C \(média dos sensores SF, IM1, IM2\)/);
      await expect(conditions.locator('a[href="http://crono.audacetech.com.br/temperaturas/"]')).toHaveCount(1);
    }
    if ((await conditions.locator('[data-track-estimated]').count()) > 0) await expect(conditions.locator('[data-track-estimated]')).toContainText('Estimativa da Racecraft');
    await expect(page.locator('nav').getByRole('link', { name: 'Pista e tempo' })).toHaveCount(1);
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

test.describe('Curvelo relief (experimental)', () => {
  const RELIEF = '/circuitos/curvelo/';

  test('precision label, cited accuracy, notices and estimated corners', async ({ page }) => {
    await openOrSkip(page, RELIEF);
    await expect(page.locator('[data-experimental-badge]')).toBeVisible();
    await expect(page.locator('[data-source-line]')).toHaveText('Relevo: Copernicus DEM / OSM');
    await expect(page.locator('[data-precision-label]')).toContainText('Relevo de baixa precisão');
    await expect(page.locator('[data-accuracy]')).toContainText('Product Handbook');
    await expect(page.locator('[data-attributions]')).toContainText('© OpenStreetMap contributors');
    await expect(page.locator('[data-attributions]')).toContainText('produced using Copernicus WorldDEM-30');
    await expect(page.locator('[data-estimated-corners]')).toContainText('Curvas estimadas');
    await expect(page.locator('#profile svg.chart')).toBeVisible();
  });

  test('the derived track is offered under ODbL, with the licence note beside it', async ({ page, request }) => {
    await openOrSkip(page, RELIEF);
    const trackUrl = await page.locator('[data-track-file]').getAttribute('href');
    const track = await (await request.get(trackUrl ?? '')).json() as { license: string; attribution: string[]; points: { elevationM: number[] } };
    expect(track.license).toBe('ODbL-1.0');
    expect(track.attribution).toContain('© OpenStreetMap contributors');
    expect(track.points.elevationM.length).toBeGreaterThan(300);
    const note = await (await request.get((await page.locator('[data-odbl-note]').getAttribute('href')) ?? '')).text();
    expect(note).toContain('Open Database License');
  });

  test('the race pages link to it', async ({ page }) => {
    await openOrSkip(page, MAIN);
    await page.getByRole('link', { name: 'Relevo do circuito (estimado)' }).click();
    await expect(page).toHaveURL(new RegExp(`${RELIEF}$`));
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`axe (serious, critical) ${scheme} relief`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openOrSkip(page, `/en${RELIEF}`);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page }).disableRules(['region']).analyze();
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
});

test.describe('Experimentos hub', () => {
  test('lists Stock Car and the Curvelo relief separately, and the header marks the section on each', async ({ page }) => {
    await openOrSkip(page, '/experimentos/');
    await expect(page.locator('[data-experiment="stock-car"] a')).toHaveAttribute('href', '/stock-car/');
    await expect(page.locator('[data-experiment="relief-curvelo"] a')).toHaveAttribute('href', '/circuitos/curvelo/');
    // Three shelves: racing (NSS, Stock Car), relief (the hub and both layouts), weather (the radar).
    await expect(page.locator('[data-category]')).toHaveCount(3);
    await expect(page.locator('[data-category="racing"] [data-experiment]')).toHaveCount(2);
    await expect(page.locator('[data-category="relief"] [data-experiment]')).toHaveCount(3);
    await expect(page.locator('[data-category="weather"] [data-experiment="radar"] a')).toHaveAttribute('href', '/circuito-dos-cristais/radar/');
    await expect(page.locator('footer')).toContainText('© OpenStreetMap contributors');
    await expect(page.locator('footer')).not.toContainText('TracingInsights');
    for (const path of ['/experimentos/', '/stock-car/', '/circuitos/curvelo/']) {
      await page.goto(path);
      await expect(page.locator('header nav a[aria-current="page"]')).toHaveText('Experimentos');
    }
  });

  test('the Stock Car index no longer lists the relief; its breadcrumb leads back to the hub', async ({ page }) => {
    await openOrSkip(page, '/en/stock-car/');
    await expect(page.locator('a[href*="/circuitos/"]')).toHaveCount(0);
    await page.getByRole('link', { name: 'Experiments' }).first().click();
    await expect(page).toHaveURL(/\/en\/experimentos\/$/);
  });
});

test.describe('Not So Stock (experimental)', () => {
  const SESSION = '/not-so-stock/2024/2-etapa/';

  test('the session: badge, source link, the fastest lap, every car and the "can’t show" list', async ({ page }) => {
    await openOrSkip(page, SESSION);
    await expect(page.locator('[data-experimental-badge]')).toHaveText('Experimental');
    await expect(page.locator('[data-source-line] a')).toHaveAttribute('href', 'https://speedhive.mylaps.com/sessions/8804340');
    await expect(page.locator('[data-kpis]')).toContainText('1:58.562');
    await expect(page.locator('[data-kpis]')).toContainText('#66 Henrique Almeida');
    await expect(page.locator('[data-classification] tbody tr')).toHaveCount(35);
    await expect(page.locator('[data-classification] tr[data-car="33"]')).toContainText('Sem volta cronometrada');
    await expect(page.locator('[data-class-bests] [data-class]')).toHaveCount(4);
    await expect(page.locator('[data-session-timeline] rect').first()).toBeAttached();
    await expect(page.locator('[data-cant-show] li')).toHaveCount(5);
    await expect(page.locator('footer')).toContainText('MYLAPS Speedhive');
  });

  test('weather during the session: dry, hour by hour, a second model, the caveats and the source', async ({ page }) => {
    await openOrSkip(page, SESSION);
    const weather = page.locator('#weather');
    await expect(weather.locator('[data-weather-reading]')).toContainText('Seco: o modelo não tem chuva entre 09:00 e 11:44.');
    await expect(weather.locator('[data-weather-reading]')).toContainText('Ar de 23,1 a 26,0 °C');
    await expect(weather.locator('[data-weather-hours] tbody tr')).toHaveCount(4);
    await expect(weather.locator('[data-weather-crosscheck]')).toContainText('ERA5');
    await expect(weather.locator('[data-weather-source] a')).toHaveAttribute('href', 'https://open-meteo.com/');
    await expect(weather).toContainText('O modelo não dá a temperatura do asfalto');
  });

  test('the index and the hub lead to it; the header marks the section', async ({ page }) => {
    await openOrSkip(page, '/en/experimentos/');
    await expect(page.locator('[data-experiment="not-so-stock"] a')).toHaveAttribute('href', '/en/not-so-stock/');
    await page.goto('/en/not-so-stock/');
    await expect(page.locator('header nav a[aria-current="page"]')).toHaveText('Experiments');
    await page.locator('[data-sessions] a').first().click();
    await expect(page).toHaveURL(/\/en\/not-so-stock\/2024\/2-etapa\/$/);
    await expect(page.locator('h1')).toHaveText('Mobil 1 · Not So Stock Challenge');
  });

  test('phones: no sideways scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await openOrSkip(page, SESSION);
    for (const id of ['#classes', '#timeline', '#laps']) await page.locator(id).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`axe (serious, critical) ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openOrSkip(page, `/en${SESSION}`);
      const results = await new AxeBuilder({ page }).disableRules(['region']).analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
});

test.describe('Curvelo layouts', () => {
  test('the full 4.4 km layout has its own relief, linked both ways, and distance 0 is the estimated start/finish', async ({ page }) => {
    await openOrSkip(page, '/circuitos/curvelo-completo/');
    await expect(page.locator('[data-layout]')).toContainText('4,4 km');
    await expect(page.locator('[data-origin]')).toContainText('via dos boxes');
    await page.locator('[data-other-layout]').click();
    await expect(page).toHaveURL(/\/circuitos\/curvelo\/$/);
    await expect(page.locator('[data-layout]')).toContainText('3,3 km');
    await page.goto('/not-so-stock/2024/2-etapa/');
    await expect(page.locator('a[href="/circuitos/curvelo-completo/"]')).toHaveCount(1);
  });
});

/** Open-Meteo's answer for the circuit: yesterday and today hourly (a sunny day), and "now" at 14:00 BRT. */
const weatherJson = (now: number) => {
  const midnight = Math.floor((now - 10_800) / 86_400) * 86_400 + 10_800 - 86_400;
  const time = Array.from({ length: 48 }, (_, i) => midnight + i * 3600);
  const sun = time.map((_, i) => Math.max(0, Math.round(950 * Math.sin((Math.PI * ((i % 24) - 6)) / 12))));
  return {
    utc_offset_seconds: -10_800,
    current: { time: midnight + 86_400 + 14 * 3600, interval: 900, temperature_2m: 28.4, relative_humidity_2m: 41, apparent_temperature: 29.2, is_day: 1, precipitation: 0, weather_code: 1, cloud_cover: 12, wind_speed_10m: 7.4, wind_direction_10m: 90, wind_gusts_10m: 12.6, shortwave_radiation: 820 },
    hourly: { time, temperature_2m: time.map((_, i) => 20 + 8 * Math.max(0, Math.sin((Math.PI * ((i % 24) - 8)) / 12))), shortwave_radiation: sun, wind_speed_10m: time.map(() => 8), cloud_cover: time.map(() => 10) },
  };
};


const pngChunk = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
/** A 256 × 256 RGBA PNG, transparent but for 3 × 3 blocks of colour centred on the given pixels. */
const radarTile = (blocks: readonly { readonly x: number; readonly y: number; readonly rgba: readonly [number, number, number, number] }[]): Buffer => {
  const size = 256;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (const { x, y, rgba } of blocks) {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) raw.set(rgba, (y + dy) * (size * 4 + 1) + 1 + (x + dx) * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
};

test.describe('Circuito dos Cristais', () => {
  const HUB = '/circuito-dos-cristais/';
  const RADAR = '/circuito-dos-cristais/radar/';

  test('both layouts, what exists today, what more data unlocks, and how to get in touch; no event named', async ({ page }) => {
    await openOrSkip(page, HUB);
    await expect(page.locator('h1')).toHaveText('Circuito dos Cristais');
    await expect(page.locator('[data-cristais-layouts] tbody tr')).toHaveCount(2);
    await expect(page.locator('[data-cristais-layouts] tr[data-layout="curvelo-completo"]')).toContainText('4,42 km');
    await expect(page.locator('[data-cristais-races] a')).toHaveCount(4);
    await expect(page.locator('[data-cristais-weather]')).toContainText('Ar de 23,1 a 26,0 °C');
    await expect(page.locator('[data-cristais-more] tbody tr')).toHaveCount(4);
    await expect(page.locator('[data-cristais-contact]')).toHaveAttribute('href', 'https://github.com/PabloFLPs');
    await expect(page.locator('main')).not.toContainText('Not So Stock');
    await expect(page.locator('footer')).not.toContainText('Not So Stock');
  });

  test('rain radar: nothing fetched before the click; then a map, looping frames, zoom shortcuts and transport', async ({ page }) => {
    const requested: string[] = [];
    const now = Math.floor(Date.now() / 1000 / 600) * 600;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    await page.route('https://api.rainviewer.com/**', (route) => {
      requested.push(route.request().url());
      return route.fulfill({ json: { version: '2.0', host: 'https://tilecache.rainviewer.com', radar: { past: [0, 1, 2].map((i) => ({ time: now - (2 - i) * 600, path: `/v2/radar/frame${i}` })), nowcast: [] } } });
    });
    await page.route('https://api.open-meteo.com/**', (route) => {
      requested.push(route.request().url());
      return route.fulfill({ json: weatherJson(now) });
    });
    for (const host of ['https://tilecache.rainviewer.com/**', 'https://tile.openstreetmap.org/**']) {
      await page.route(host, (route) => {
        requested.push(route.request().url());
        return route.fulfill({ contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } });
      });
    }
    const violations: string[] = [];
    page.on('console', (message) => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()); });
    await openOrSkip(page, RADAR);
    const radar = page.locator('[data-radar]');
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await expect(radar).toHaveAttribute('data-radar-state', 'idle');
    expect(requested).toEqual([]);

    await page.locator('[data-radar-start]').click();
    await expect(radar).toHaveAttribute('data-radar-state', 'ready');
    await expect(radar).toHaveAttribute('data-radar-frames', '3');
    await expect(page.locator('.radar-map.leaflet-container')).toBeVisible();
    await expect.poll(() => requested.filter((url) => url.startsWith('https://tile.openstreetmap.org/9/')).length).toBeGreaterThan(0);
    // The radar never asks above its free zoom (7): Leaflet scales those tiles up.
    await expect.poll(() => requested.filter((url) => url.includes('/v2/radar/frame')).length).toBeGreaterThan(0);
    expect(requested.filter((url) => /\/v2\/radar\/frame\d\/256\/(?:[89]|1\d)\//.test(url))).toEqual([]);

    // The weather now, beside the map: sky, wind (speed, direction, gusts, force), estimated track temperature.
    await expect(page.locator('[data-radar-weather="ready"]')).toBeVisible();
    await expect(page.locator('[data-radar-wind]')).toContainText('7 km/h');
    await expect(page.locator('[data-radar-wind]')).toContainText('de L (90°) · rajadas de 13 km/h · força 2 (brisa leve)');
    await expect(page.locator('[data-radar-wind-chip]')).toContainText('7 km/h L');
    await expect(page.locator('[data-radar-track-temp]')).toContainText(/≈ \d{2} °C/);
    await expect(page.locator('[data-radar-track-temp]')).toContainText(/máxima de hoje ≈ \d{2} °C por volta das 1[2-5]:\d{2}/);
    await expect(page.locator('[data-radar-weather-method]')).toContainText('não medição');

    // It loops by itself: the time changes without pressing play.
    const time = page.locator('[data-radar-time]');
    const first = await time.textContent();
    await expect(time).not.toHaveText(first ?? '', { timeout: 5000 });
    await page.locator('[data-radar-play]').click();
    await expect(page.locator('[data-radar-play]')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('[data-radar-latest]').click();
    await expect(page.locator('[data-radar-latest]')).toBeDisabled();

    // Live: the latest frame, held; pressed again, back to the loop.
    await page.locator('[data-radar-first]').click();
    await page.locator('[data-radar-live-mode]').click();
    await expect(page.locator('[data-radar-live-mode]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-radar-latest]')).toBeDisabled();
    await expect(page.locator('[data-radar-play]')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('[data-radar-live-mode]').click();
    await expect(page.locator('[data-radar-play]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-radar-play]').click();

    // Region → track flies without the scaled-up lines: they are hidden during the flight, back after it.
    await page.locator('[data-radar-track]').click();
    await expect(radar).toHaveAttribute('data-radar-zoom-level', '14', { timeout: 5000 });
    await expect(page.locator('.radar-map')).not.toHaveClass(/is-flying/);
    await expect(page.locator('[data-radar-track]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.radar-circuit-dot')).toHaveClass(/is-hidden/);
    await page.locator('.radar-map').dragTo(page.locator('.radar-map'), { sourcePosition: { x: 300, y: 200 }, targetPosition: { x: 100, y: 100 } });
    await page.locator('[data-radar-centre]').click();
    await page.locator('[data-radar-region]').click();
    await expect(radar).toHaveAttribute('data-radar-zoom-level', '8', { timeout: 5000 });
    await expect(page.locator('[data-radar-credit] a').first()).toHaveAttribute('href', 'https://www.rainviewer.com/');
    expect(violations).toEqual([]);
  });

  test('rain radar: remembered after the first time, and can be turned off', async ({ page }) => {
    await page.route('https://api.rainviewer.com/**', (route) => route.fulfill({ json: { host: 'https://tilecache.rainviewer.com', radar: { past: [{ time: 1_800_000_000, path: '/v2/radar/x' }] } } }));
    await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: weatherJson(1_800_000_000) }));
    await page.route(/tilecache\.rainviewer\.com|tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await openOrSkip(page, RADAR);
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await page.locator('[data-radar-start]').click();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'ready');
    await page.reload();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'ready');
    await page.locator('[data-radar-off]').click();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'idle');
    await page.reload();
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'idle');
  });

  test('rain radar: the nearest rain (from the radar tiles), whether it is coming closer, full screen', async ({ page }) => {
    const now = Math.floor(Date.now() / 1000 / 600) * 600;
    // Curvelo is pixel (53.9, 207.3) of tile 48/70 at zoom 7 (1.158 km a pixel). A 3 × 3 block centred 10 px east:
    // its nearest pixel centre is 8.6 px away → 10 km; 30 min ago, 20 px east → 18.6 px → 22 km.
    const tiles: Record<string, Buffer> = {
      frame3: radarTile([{ x: 63, y: 207, rgba: [0xff, 0xaa, 0x00, 255] }]),
      frame0: radarTile([{ x: 73, y: 207, rgba: [0xff, 0xaa, 0x00, 255] }]),
    };
    const empty = radarTile([]);
    await page.route('https://api.rainviewer.com/**', (route) => route.fulfill({ json: { version: '2.0', host: 'https://tilecache.rainviewer.com', radar: { past: [0, 1, 2, 3].map((i) => ({ time: now - (3 - i) * 600, path: `/v2/radar/frame${i}` })), nowcast: [] } } }));
    await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: weatherJson(now) }));
    await page.route('https://tilecache.rainviewer.com/**', (route) => {
      const match = /\/radar\/(frame\d)\/256\/7\/48\/70\//.exec(route.request().url());
      return route.fulfill({ contentType: 'image/png', body: (match === null ? undefined : tiles[match[1] ?? '']) ?? empty, headers: { 'access-control-allow-origin': '*' } });
    });
    await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: empty }));
    const violations: string[] = [];
    page.on('console', (message) => { if (/Content Security Policy/i.test(message.text())) violations.push(message.text()); });
    await openOrSkip(page, RADAR);
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await page.locator('[data-radar-start]').click();
    const nearest = page.locator('[data-radar-nearest]');
    await expect(nearest).toHaveAttribute('data-radar-nearest', 'rain');
    await expect(nearest).toContainText('10 km L');
    await expect(nearest).toContainText('moderada');
    await expect(nearest).toContainText('há 30 min: 22 km (se aproximando)');
    await expect(page.locator('.radar-nearest-line')).toHaveCount(1);
    expect(violations).toEqual([]);

    // Full screen: the API on desktop browsers, the fixed overlay where it is missing; both leave with the same button.
    await page.locator('[data-radar-fullscreen]').click();
    await expect(page.locator('[data-radar-fullscreen]')).toHaveAttribute('aria-pressed', 'true');
    const box = await page.locator('.radar-map').boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 0.45);
    await page.locator('[data-radar-fullscreen]').click();
    await expect(page.locator('[data-radar-fullscreen]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('rain radar: a failed request says so and offers a retry', async ({ page }) => {
    await page.route('https://api.rainviewer.com/**', (route) => route.fulfill({ status: 503, body: '' }));
    await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 503, body: '' }));
    await openOrSkip(page, RADAR);
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await page.locator('[data-radar-start]').click();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'failed');
    await expect(page.locator('[data-radar-start]')).toHaveText('Tentar de novo');
  });

  test('rain radar: the weather failing does not stop the radar', async ({ page }) => {
    await page.route('https://api.rainviewer.com/**', (route) => route.fulfill({ json: { host: 'https://tilecache.rainviewer.com', radar: { past: [{ time: 1_800_000_000, path: '/v2/radar/x' }] } } }));
    await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ status: 500, body: '' }));
    await page.route(/tilecache\.rainviewer\.com|tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await openOrSkip(page, RADAR);
    await expect(page.locator('astro-island:not([ssr]) [data-radar]')).toBeAttached();
    await page.locator('[data-radar-start]').click();
    await expect(page.locator('[data-radar]')).toHaveAttribute('data-radar-state', 'ready');
    await expect(page.locator('[data-radar-weather="failed"]')).toBeVisible();
  });

  test('the experiments hub leads to it; the layout links open the relief pages', async ({ page }) => {
    await openOrSkip(page, '/en/experimentos/');
    await page.locator('[data-experiment="cristais"] a').click();
    await expect(page).toHaveURL(/\/en\/circuito-dos-cristais\/$/);
    await page.locator('[data-cristais-layouts] tr[data-layout="curvelo"] a').click();
    await expect(page).toHaveURL(/\/en\/circuitos\/curvelo\/$/);
  });

  test('the full layout’s relief page names no event either', async ({ page }) => {
    await openOrSkip(page, '/circuitos/curvelo-completo/');
    await expect(page.locator('main')).not.toContainText('Not So Stock');
  });

  test('phones: no sideways scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await openOrSkip(page, HUB);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`axe (serious, critical) ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const path of [`/en${HUB}`, `/en${RADAR}`, '/experimentos/']) {
        await openOrSkip(page, path);
        const results = await new AxeBuilder({ page }).disableRules(['region']).analyze();
        const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(blocking.map((v) => `${path} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
      }
    });
  }
});
