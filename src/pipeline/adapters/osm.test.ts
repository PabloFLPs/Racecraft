import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CURVELO, generateRelief } from '../generate-relief.ts';
import { circuitLoop, OsmError, parseOsm } from './osm.ts';

const M_PER_DEG = (6_371_008.8 * Math.PI) / 180;

/** A square loop of side `sideM` around (-18.8, -44.4), anticlockwise, as a minimal .osm export. */
function squareOsm(sideM: number, extra = ''): string {
  const half = sideM / 2 / M_PER_DEG;
  const halfLon = half / Math.cos((-18.8 * Math.PI) / 180);
  const corners = [[-half, -halfLon], [-half, halfLon], [half, halfLon], [half, -halfLon]];
  const nodes = corners.map(([dLat, dLon], index) => `  <node id="${index + 1}" lat="${(-18.8 + (dLat as number)).toFixed(7)}" lon="${(-44.4 + (dLon as number)).toFixed(7)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6" generator="test">
${nodes}
  <way id="10">
    <nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/>
    <tag k="highway" v="raceway"/><tag k="name" v="Test &amp; Loop"/>
  </way>
  <way id="11"><nd ref="1"/><nd ref="3"/><tag k="highway" v="raceway"/></way>
${extra}
</osm>`;
}

describe('parseOsm / circuitLoop', () => {
  it('reads nodes, ways and tags (entities unescaped) and picks the closed raceway that matches the length', () => {
    const loop = circuitLoop(parseOsm(squareOsm(800)), 3200, 0.03);
    expect(loop).toMatchObject({ wayId: '10', name: 'Test & Loop' });
    expect(loop.lengthM).toBeCloseTo(3200, -1);
    expect(loop.points).toHaveLength(5);
  });

  it('refuses a loop outside the length gate, naming what it found', () => {
    expect(() => circuitLoop(parseOsm(squareOsm(800)), 3330 * 1.1, 0.03)).toThrow(/0 closed raceway loops .*way 10 "Test & Loop" 3200/);
  });

  it('refuses two loops that both pass (ambiguous layout) instead of guessing', () => {
    const twin = '  <way id="12"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/><tag k="highway" v="raceway"/></way>';
    expect(() => circuitLoop(parseOsm(squareOsm(800, twin)), 3200, 0.03)).toThrow(OsmError);
  });

  it('throws on a way that refers to a node missing from the export, and on a file that is not OSM', () => {
    const broken = squareOsm(800).replace('<nd ref="4"/><nd ref="1"/>', '<nd ref="99"/><nd ref="1"/>');
    expect(() => circuitLoop(parseOsm(broken), 3200, 0.03)).toThrow(/node 99/);
    expect(() => parseOsm('<html></html>')).toThrow(OsmError);
  });
});

const cacheDir = join(resolve(fileURLToPath(new URL('../../..', import.meta.url))), '.cache');
const present = await access(join(cacheDir, 'osm', CURVELO.osmFile)).then(() => true, () => false)
  && (await access(join(cacheDir, 'dem', `${CURVELO.demTile}.tif`)).then(() => true, () => false) || await access(join(cacheDir, 'dem', `${CURVELO.slug}-crop.json`)).then(() => true, () => false));

describe.skipIf(!present)('Curvelo relief from the real OSM export and GLO-30 tile', () => {
  it('passes both gates (3,330 m ± 3%, anticlockwise) on the "Curvelo Short" loop', async () => {
    const page = await generateRelief(CURVELO, cacheDir, new Date('2026-11-24T00:00:00Z'));
    expect(page.meta.centreline).toMatchObject({ wayId: '583743501', name: 'Curvelo Short' });
    expect(Math.abs(page.relief.lengthDeviationPct)).toBeLessThanOrEqual(3);
    expect(page.relief.direction).toBe('anticlockwise');
    // Plateau west of Curvelo: heights in a plausible band, a few tens of metres of relief.
    expect(page.relief.stats.minM).toBeGreaterThan(600);
    expect(page.relief.stats.maxM).toBeLessThan(800);
    expect(page.relief.stats.maxM - page.relief.stats.minM).toBeGreaterThan(5);
  });
});
