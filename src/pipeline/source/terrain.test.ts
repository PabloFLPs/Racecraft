import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { copernicusTileUrl, ensureOsmFile, osmMapUrl } from './terrain.ts';

const box = { minLat: -18.81256, minLon: -44.41734, maxLat: -18.79868, maxLon: -44.40277 };
const OSM = '<?xml version="1.0" encoding="UTF-8"?>\n<osm version="0.6"><node id="1" lat="-18.8" lon="-44.4"/></osm>\n';
const reply = (status: number, body: string) => ({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(body) });

describe('terrain sources', () => {
  it('builds the OSM API and Copernicus bucket URLs', () => {
    expect(osmMapUrl(box)).toBe('https://api.openstreetmap.org/api/0.6/map?bbox=-44.41734,-18.81256,-44.40277,-18.79868');
    expect(copernicusTileUrl('Copernicus_DSM_COG_10_S19_00_W045_00_DEM')).toBe('https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S19_00_W045_00_DEM/Copernicus_DSM_COG_10_S19_00_W045_00_DEM.tif');
  });

  it('downloads the OSM export once, with the project user agent, and keeps it', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'racecraft-osm-')), 'osm', 'curvelo.osm');
    const fetchImpl = vi.fn(() => Promise.resolve(reply(200, OSM)));
    expect(await ensureOsmFile(path, box, false, fetchImpl)).toBeNull();
    expect(await readFile(path, 'utf8')).toBe(OSM);
    expect(fetchImpl).toHaveBeenCalledWith(osmMapUrl(box), { headers: { 'User-Agent': expect.stringContaining('Racecraft') as unknown as string } });
    expect(await ensureOsmFile(path, box, false, fetchImpl)).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports instead of writing: offline, an HTTP error, or a reply that is not an OSM export', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'racecraft-osm-'));
    const path = join(dir, 'curvelo.osm');
    expect(await ensureOsmFile(path, box, true)).toContain(osmMapUrl(box));
    expect(await ensureOsmFile(path, box, false, () => Promise.resolve(reply(509, '')))).toContain('HTTP 509');
    expect(await ensureOsmFile(path, box, false, () => Promise.resolve(reply(200, '<html>rate limited</html>')))).toContain('Not an OSM XML export');
    await expect(access(path)).rejects.toThrow();
  });

  it('keeps a file that is already there without calling the network', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'racecraft-osm-')), 'curvelo.osm');
    await writeFile(path, OSM);
    const fetchImpl = vi.fn();
    expect(await ensureOsmFile(path, box, false, fetchImpl)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
