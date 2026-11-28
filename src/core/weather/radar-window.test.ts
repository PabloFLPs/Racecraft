import { describe, expect, it } from 'vitest';
import { eastOf, kmPerPixel, mapView, project, ringStepForHalfWidth, ringStepForScale, ringStepKm, tilesCovering } from './radar-window.ts';

const CURVELO = [-18.8058, -44.408] as const;

describe('project', () => {
  it('(0, 0) is the middle of the world; Curvelo at zoom 7 falls in tile 48, 70', () => {
    expect(project(0, 0, 0)).toEqual({ x: 128, y: 128 });
    const curvelo = project(...CURVELO, 7);
    expect([Math.floor(curvelo.x / 256), Math.floor(curvelo.y / 256)]).toEqual([48, 70]);
  });
});

describe('kmPerPixel', () => {
  it('about 1.158 km per pixel at Curvelo, zoom 7 (1.223 at the equator × cos 18.8°); a quarter of that at zoom 9', () => {
    expect(kmPerPixel(CURVELO[0], 7)).toBeCloseTo(1.158, 3);
    expect(kmPerPixel(CURVELO[0], 9)).toBeCloseTo(1.158 / 4, 3);
  });
});

describe('mapView and tilesCovering', () => {
  const view = mapView(...CURVELO, 9, 800, 450);

  it('an 800 × 450 view at zoom 9 is centred on the point and ~232 km wide', () => {
    expect(view.left + view.width / 2).toBeCloseTo(view.centreX, 9);
    expect(view.width * view.kmPerPx).toBeCloseTo(231.6, 0);
  });

  it('base tiles at the view zoom are 256 px; radar tiles at zoom 7 are 1024 px and fewer', () => {
    const base = tilesCovering(view, 9);
    expect(base.every((tile) => tile.size === 256)).toBe(true);
    expect(base.length).toBeGreaterThanOrEqual(12);
    const radar = tilesCovering(view, 7);
    expect(radar.every((tile) => tile.size === 1024 && tile.left === tile.x * 1024)).toBe(true);
    expect(radar.map((tile) => `${tile.x},${tile.y}`)).toContain('48,70');
    // every tile touches the view
    for (const tile of [...base, ...radar]) {
      expect(tile.left + tile.size).toBeGreaterThan(view.left);
      expect(tile.left).toBeLessThan(view.left + view.width);
      expect(tile.top + tile.size).toBeGreaterThan(view.top);
      expect(tile.top).toBeLessThan(view.top + view.height);
    }
  });

  it('a tile zoom above the view is refused', () => {
    expect(() => tilesCovering(view, 10)).toThrow(RangeError);
  });
});

describe('ringStepKm', () => {
  it('25 km rings at zoom 9 (±116 km), 10 km at zoom 10, 5 km at zoom 12, 50 km at zoom 8', () => {
    expect(ringStepKm(mapView(...CURVELO, 9, 800, 450))).toBe(25);
    expect(ringStepKm(mapView(...CURVELO, 12, 800, 450))).toBe(5);
    expect(ringStepKm(mapView(...CURVELO, 10, 800, 450))).toBe(10);
    expect(ringStepKm(mapView(...CURVELO, 8, 800, 450))).toBe(50);
  });
});

describe('ringStepForHalfWidth', () => {
  it('at most 6 rings: 1 km for a 5 km half-width, 2 km for 10, 50 km for 230', () => {
    expect(ringStepForHalfWidth(5)).toBe(1);
    expect(ringStepForHalfWidth(10)).toBe(2);
    expect(ringStepForHalfWidth(230)).toBe(50);
    expect(ringStepForHalfWidth(5000)).toBe(100);
  });
});

describe('eastOf', () => {
  it('10 km east of Curvelo is ~0.0950° of longitude further (cos 18.8° shrinks a degree to ~105.3 km)', () => {
    const point = eastOf(-18.8058, -44.408, 10);
    expect(point.latitude).toBe(-18.8058);
    expect(point.longitude + 44.408).toBeCloseTo(0.095, 4);
  });
});

describe('ringStepForScale', () => {
  it('rings at least 72 px apart: 25 km at zoom 9 (0.29 km/px), 1 km at zoom 14, 100 km when even that is too close', () => {
    expect(ringStepForScale(kmPerPixel(-18.8, 9))).toBe(25);
    expect(ringStepForScale(kmPerPixel(-18.8, 14))).toBe(1);
    expect(ringStepForScale(5)).toBe(100);
  });
});
