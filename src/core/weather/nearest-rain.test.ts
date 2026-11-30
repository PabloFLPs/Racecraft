import { describe, expect, it } from 'vitest';
import { distanceBearing, nearestRain, rainIntensity, type TilePixels, tilesAround, universalBlueDbz, unproject } from './nearest-rain.ts';
import { project, TILE_PX } from './radar-window.ts';

const CRISTAIS = { latitude: -18.8058, longitude: -44.408 };

/** One empty tile, with `paint` coloured pixels. */
function tile(x: number, y: number, paint: readonly { readonly px: number; readonly py: number; readonly rgba: readonly [number, number, number, number] }[]): TilePixels {
  const rgba = new Uint8ClampedArray(TILE_PX * TILE_PX * 4);
  for (const { px, py, rgba: [r, g, b, a] } of paint) rgba.set([r, g, b, a], (py * TILE_PX + px) * 4);
  return { x, y, rgba };
}

describe('universalBlueDbz', () => {
  it('reads the published colours back, and the smoothed in-between ones to the nearest', () => {
    expect(universalBlueDbz(0x00, 0xa3, 0xe0, 255)).toBe(20);
    expect(universalBlueDbz(0xff, 0xaa, 0x00, 255)).toBe(40);
    expect(universalBlueDbz(0xc1, 0x00, 0x00, 255)).toBe(50);
    expect(universalBlueDbz(0, 136, 191, 255)).toBe(23); // seen in a live tile
    expect(universalBlueDbz(1, 160, 220, 255)).toBe(20);
  });
  it('transparent → null; translucent (the weak end) never reaches rain', () => {
    expect(universalBlueDbz(0, 0, 0, 0)).toBeNull();
    expect(universalBlueDbz(215, 200, 142, 170)).toBeLessThan(15);
  });
  it('intensity bands follow the scale colours', () => {
    expect([20, 34, 35, 44, 45, 54, 55].map(rainIntensity)).toEqual(['light', 'light', 'moderate', 'moderate', 'heavy', 'heavy', 'violent']);
  });
});

describe('geometry', () => {
  it('unproject inverts project', () => {
    const p = project(CRISTAIS.latitude, CRISTAIS.longitude, 7);
    const back = unproject(p.x, p.y, 7);
    expect(back.latitude).toBeCloseTo(CRISTAIS.latitude, 9);
    expect(back.longitude).toBeCloseTo(CRISTAIS.longitude, 9);
  });
  it('distance and bearing: one degree of latitude north is ~111 km at 0°', () => {
    const north = distanceBearing(-18.8, -44.4, -17.8, -44.4);
    expect(north.km).toBeCloseTo(111.2, 0);
    expect(north.bearingDeg).toBeCloseTo(0, 5);
    expect(distanceBearing(-18.8, -44.4, -18.8, -43.4).bearingDeg).toBeCloseTo(90, 0);
  });
  it('tiles around Curvelo at z7 for 150 km: a 2×2 to 3×3 block', () => {
    const tiles = tilesAround(CRISTAIS.latitude, CRISTAIS.longitude, 150, 7);
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles.length).toBeLessThanOrEqual(9);
  });
});

describe('nearestRain', () => {
  const z = 7;
  const centre = project(CRISTAIS.latitude, CRISTAIS.longitude, z);
  const tx = Math.floor(centre.x / TILE_PX), ty = Math.floor(centre.y / TILE_PX);
  const cx = Math.floor(centre.x - tx * TILE_PX), cy = Math.floor(centre.y - ty * TILE_PX);

  it('finds the nearest echo at or above 20 dBZ, ignoring weaker and translucent ones', () => {
    const painted: { px: number; py: number; rgba: [number, number, number, number] }[] = [
      { px: cx + 3, py: cy, rgba: [0x88, 0xdd, 0xee, 255] }, // 15 dBZ, nearer but too weak
      { px: cx, py: cy - 10, rgba: [215, 200, 142, 170] }, // translucent
      { px: cx + 8, py: cy, rgba: [0xff, 0xaa, 0x00, 255] }, // 40 dBZ, east
      { px: cx - 30, py: cy, rgba: [0x00, 0xa3, 0xe0, 255] }, // 20 dBZ, farther west
    ];
    const t = tile(tx, ty, painted.filter((p) => p.px >= 0 && p.px < TILE_PX && p.py >= 0 && p.py < TILE_PX));
    const hit = nearestRain([t], z, CRISTAIS.latitude, CRISTAIS.longitude, 150);
    expect(hit?.dbz).toBe(40);
    expect(hit?.bearingDeg).toBeGreaterThan(80);
    expect(hit?.bearingDeg).toBeLessThan(100);
    expect(hit?.km).toBeGreaterThan(5);
    expect(hit?.km).toBeLessThan(13);
  });

  it('null with no rain, or none inside the radius', () => {
    expect(nearestRain([tile(tx, ty, [])], z, CRISTAIS.latitude, CRISTAIS.longitude, 150)).toBeNull();
    const far = tile(tx, ty, [{ px: cx + 8, py: cy, rgba: [0xff, 0xaa, 0x00, 255] }]);
    expect(nearestRain([far], z, CRISTAIS.latitude, CRISTAIS.longitude, 2)).toBeNull();
  });
});
