import { describe, expect, it } from 'vitest';
import { kmPerPixel, project, radarWindow } from './radar-window.ts';

describe('project', () => {
  it('(0, 0) is the middle of the world; Curvelo at zoom 7 falls in tile 48, 70', () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 });
    const curvelo = project(-18.8058, -44.408, 7);
    expect([Math.floor(curvelo.x / 256), Math.floor(curvelo.y / 256)]).toEqual([48, 70]);
  });
});

describe('kmPerPixel', () => {
  it('about 1.158 km per pixel at Curvelo, zoom 7 (1.223 at the equator × cos 18.8°)', () => {
    expect(kmPerPixel(-18.8058, 7)).toBeCloseTo(1.158, 3);
  });
});

describe('radarWindow', () => {
  it('a 150 km window around Curvelo at zoom 7 needs 4 tiles, each placed at 256 × its index', () => {
    const window = radarWindow(-18.8058, -44.408, 7, 150);
    expect(window.radiusPx).toBeCloseTo(129.6, 1);
    expect(window.tiles.map((tile) => `${tile.x},${tile.y}`)).toEqual(['47,70', '47,71', '48,70', '48,71']);
    expect(window.tiles[0]).toEqual({ x: 47, y: 70, left: 12_032, top: 17_920 });
  });
});
