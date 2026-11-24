import { describe, expect, it } from 'vitest';
import { chartWidthFor, driversFromSearch, driversToParam } from './url-state.ts';

describe('driver lists in links', () => {
  const available = new Set(['VER', 'NOR', 'LEC']);
  it('reads the listed drivers in order, once each', () => {
    expect(driversFromSearch('?positions=NOR-VER-NOR', 'positions', available)).toEqual(['NOR', 'VER']);
  });
  it('tells "absent" (default) from "empty" (cleared)', () => {
    expect(driversFromSearch('?duel=NOR-VER', 'positions', available)).toBeNull();
    expect(driversFromSearch('?positions=', 'positions', available)).toEqual([]);
  });
  it('drops unknown or malformed codes instead of trusting the link', () => {
    expect(driversFromSearch('?gaps=VER-XXX-<b>-ver', 'gaps', available)).toEqual(['VER']);
  });
  it('writes codes joined by a dash', () => {
    expect(driversToParam(new Set(['VER', 'LEC']))).toBe('VER-LEC');
  });
});

describe('chart width on phones', () => {
  it('keeps the wide viewBox while the width is unknown or from 640 px up', () => {
    expect(chartWidthFor(0)).toBeNull();
    expect(chartWidthFor(700)).toBeNull();
  });
  it('draws at the container width below 640 px, never under 280', () => {
    expect(chartWidthFor(368)).toBe(368);
    expect(chartWidthFor(200)).toBe(280);
  });
});
