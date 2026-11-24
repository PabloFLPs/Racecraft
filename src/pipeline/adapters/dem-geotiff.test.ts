import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cropGeoTiff, DemError, loadDemCrop, type DemCrop } from './dem-geotiff.ts';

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

// ---------- range reads from a URL (the real tile, served locally with Range support) ----------

const tile = join(resolve(fileURLToPath(new URL('../../..', import.meta.url))), '.cache', 'dem', 'Copernicus_DSM_COG_10_S19_00_W045_00_DEM.tif');
const tilePresent = await access(tile).then(() => true, () => false);

/** A static server for one file that honours `Range: bytes=a-b`, counting the bytes it sends. */
async function rangeServer(path: string): Promise<{ readonly url: string; readonly sent: () => number; readonly close: () => Promise<void> }> {
  const bytes = await readFile(path);
  let sent = 0;
  const server = createServer((request, response) => {
    const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    if (match === null) {
      response.writeHead(200, { 'Content-Length': bytes.length, 'Accept-Ranges': 'bytes' });
      sent += bytes.length;
      response.end(bytes);
      return;
    }
    const start = Number(match[1]);
    const end = Math.min(match[2] === '' ? bytes.length - 1 : Number(match[2]), bytes.length - 1);
    const part = bytes.subarray(start, end + 1);
    sent += part.length;
    response.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': part.length, 'Accept-Ranges': 'bytes' });
    response.end(part);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/tile.tif`, sent: () => sent, close: () => new Promise<void>((done) => server.close(() => done())) };
}

describe.skipIf(!tilePresent)('cropGeoTiff over HTTP (Cloud-Optimised GeoTIFF range reads)', () => {
  const curvelo = { minLat: -18.8156, maxLat: -18.7957, minLon: -44.4203, maxLon: -44.3998 };

  it('reads the same crop as the local file while fetching only a small part of the tile', async () => {
    const server = await rangeServer(tile);
    try {
      const remote = await cropGeoTiff(server.url, curvelo);
      const local = await cropGeoTiff(tile, curvelo);
      expect(remote).toEqual(local);
      expect(server.sent()).toBeLessThan(5_000_000); // the tile is 41 MB
    } finally {
      await server.close();
    }
  });

  it('loadDemCrop falls back to the remote tile and saves the crop', async () => {
    const server = await rangeServer(tile);
    try {
      const dir = await mkdtemp(join(tmpdir(), 'racecraft-dem-'));
      const crop = await loadDemCrop(join(dir, 'dem', 'crop.json'), join(dir, 'missing.tif'), 'TILE', curvelo, { url: server.url, headers: {} });
      expect(crop.grid.width).toBeGreaterThan(10);
      expect(JSON.parse(await readFile(join(dir, 'dem', 'crop.json'), 'utf8'))).toMatchObject({ kind: 'racecraft-dem-crop', sourceTile: 'TILE' });
    } finally {
      await server.close();
    }
  });
});
