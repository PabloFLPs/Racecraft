import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DemError, loadDemCrop, type DemCrop } from './dem-geotiff.ts';

const bounds = { minLat: -18.82, maxLat: -18.79, minLon: -44.42, maxLon: -44.40 };
const saved: DemCrop = {
  kind: 'racecraft-dem-crop', sourceTile: 'TILE', bounds,
  grid: { topLat: -18.79, leftLon: -44.42, stepLatDeg: 1 / 3600, stepLonDeg: 1 / 3600, width: 2, height: 2, values: [700, 701, 702, 703], noData: null },
};

describe('loadDemCrop', () => {
  it('reuses a saved crop that covers the bounds (no tile needed)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'racecraft-dem-'));
    await writeFile(join(dir, 'crop.json'), JSON.stringify(saved));
    const crop = await loadDemCrop(join(dir, 'crop.json'), join(dir, 'missing.tif'), 'TILE', { ...bounds, minLat: -18.81 });
    expect(crop.grid.values).toEqual([700, 701, 702, 703]);
  });

  it('throws a DemError when the crop does not cover the bounds and the tile is absent', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'racecraft-dem-'));
    await writeFile(join(dir, 'crop.json'), JSON.stringify(saved));
    await expect(loadDemCrop(join(dir, 'crop.json'), join(dir, 'missing.tif'), 'TILE', { ...bounds, minLat: -18.9 })).rejects.toThrow(DemError);
    await expect(loadDemCrop(join(dir, 'none.json'), join(dir, 'missing.tif'), 'TILE', bounds)).rejects.toThrow(DemError);
  });

  it('does not reuse a crop cut from another tile', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'racecraft-dem-'));
    await writeFile(join(dir, 'crop.json'), JSON.stringify(saved));
    await expect(loadDemCrop(join(dir, 'crop.json'), join(dir, 'missing.tif'), 'OTHER', bounds)).rejects.toThrow(DemError);
  });
});
