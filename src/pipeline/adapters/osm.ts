// OpenStreetMap `.osm` export (XML, API 0.6) → the circuit's closed centreline (ADR 0018). No XML
// dependency: the export is flat (node/way/tag/nd elements, attributes in double quotes). Data from
// OSM is © OpenStreetMap contributors, ODbL 1.0 (docs/data-sources.md).

import { loopLength, toLocalMetres, type LatLon } from '../../core/track/terrain.ts';

export class OsmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OsmError';
  }
}

export interface OsmWay {
  readonly id: string;
  readonly tags: Readonly<Record<string, string>>;
  readonly nodeIds: readonly string[];
}

export interface OsmData {
  readonly nodes: ReadonlyMap<string, LatLon>;
  readonly ways: readonly OsmWay[];
}

const unescape = (value: string): string => value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) out[match[1] as string] = unescape(match[2] as string);
  return out;
}

export function parseOsm(xml: string): OsmData {
  if (!/<osm[\s>]/.test(xml)) throw new OsmError('Not an OSM XML export (no <osm> element)');
  const nodes = new Map<string, LatLon>();
  for (const match of xml.matchAll(/<node\b([^>]*?)\/?>/g)) {
    const attrs = attributes(match[1] ?? '');
    const lat = Number(attrs['lat']);
    const lon = Number(attrs['lon']);
    if (attrs['id'] === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) throw new OsmError(`Node without id or coordinates: ${match[0].slice(0, 120)}`);
    nodes.set(attrs['id'], { lat, lon });
  }
  const ways: OsmWay[] = [];
  for (const match of xml.matchAll(/<way\b([^>]*)>([\s\S]*?)<\/way>/g)) {
    const id = attributes(match[1] ?? '')['id'];
    if (id === undefined) throw new OsmError('Way without id');
    const body = match[2] ?? '';
    const nodeIds = [...body.matchAll(/<nd\b([^>]*?)\/?>/g)].map((nd) => attributes(nd[1] ?? '')['ref'] ?? '');
    const tags: Record<string, string> = {};
    for (const tag of body.matchAll(/<tag\b([^>]*?)\/?>/g)) {
      const attrs = attributes(tag[1] ?? '');
      if (attrs['k'] !== undefined && attrs['v'] !== undefined) tags[attrs['k']] = attrs['v'];
    }
    ways.push({ id, tags, nodeIds });
  }
  return { nodes, ways };
}

export interface CircuitLoop {
  readonly wayId: string;
  readonly name: string | null;
  readonly lengthM: number;
  /** In the way's node order (a `oneway=yes` raceway is drawn in the driving direction); closed: last = first. */
  readonly points: readonly LatLon[];
}

/**
 * The closed `highway=raceway` way whose length is within `tolerance` of the published length. A
 * circuit with several layouts has several loops: exactly one may pass, or the choice is ambiguous and
 * this throws (never a guess). Lengths are reported in the error so the gate can be checked by hand.
 */
export function circuitLoop(data: OsmData, expectedLengthM: number, tolerance: number): CircuitLoop {
  const loops = data.ways
    .filter((way) => way.tags['highway'] === 'raceway' && way.nodeIds.length > 3 && way.nodeIds[0] === way.nodeIds[way.nodeIds.length - 1])
    .map((way) => {
      const points = way.nodeIds.map((id) => {
        const point = data.nodes.get(id);
        if (point === undefined) throw new OsmError(`Way ${way.id} refers to node ${id}, which is not in the export`);
        return point;
      });
      const origin = points[0] as LatLon;
      return { wayId: way.id, name: way.tags['name'] ?? null, points, lengthM: Math.round(loopLength(toLocalMetres(points, origin)) * 10) / 10 };
    });
  const passing = loops.filter((loop) => Math.abs(loop.lengthM - expectedLengthM) / expectedLengthM <= tolerance);
  const describe = loops.map((loop) => `way ${loop.wayId}${loop.name === null ? '' : ` "${loop.name}"`} ${loop.lengthM} m`).join(', ') || 'none';
  if (passing.length !== 1) throw new OsmError(`${passing.length} closed raceway loops within ${tolerance * 100}% of ${expectedLengthM} m (found: ${describe})`);
  return passing[0] as CircuitLoop;
}

/**
 * A layout made of a closed loop with one section swapped for another raceway way that leaves and
 * rejoins it (Curvelo's full 4.42 km layout = the short loop + way 1422286879). Of the two ways to
 * splice it in, keeps the one within `tolerance` of the published length; the loop's own order (the
 * race direction) is kept.
 */
export function circuitWithDetour(data: OsmData, loopWayId: string, detourWayId: string, expectedLengthM: number, tolerance: number): CircuitLoop {
  const loopWay = data.ways.find((way) => way.id === loopWayId);
  const detour = data.ways.find((way) => way.id === detourWayId);
  if (loopWay === undefined || detour === undefined) throw new OsmError(`Way ${loopWay === undefined ? loopWayId : detourWayId} is not in the export`);
  const ring = loopWay.nodeIds.slice(0, -1);
  const from = detour.nodeIds[0] as string, to = detour.nodeIds.at(-1) as string;
  const i = ring.indexOf(from), j = ring.indexOf(to);
  if (i < 0 || j < 0) throw new OsmError(`Way ${detourWayId} does not start and end on loop ${loopWayId}`);
  const arc = (a: number, b: number): string[] => {
    const ids: string[] = [];
    for (let k = a; ; k = (k + 1) % ring.length) { ids.push(ring[k] as string); if (k === b) break; }
    return ids;
  };
  const inner = detour.nodeIds.slice(1, -1);
  // A: the loop from `to` round to `from`, then the detour forward. B: the loop from `from` to `to`, then the detour backwards.
  const candidates = [[...arc(j, i), ...inner], [...arc(i, j), ...[...inner].reverse()]].map((ids) => {
    const points = [...ids, ids[0] as string].map((id) => {
      const point = data.nodes.get(id);
      if (point === undefined) throw new OsmError(`Node ${id} is not in the export`);
      return point;
    });
    return { wayId: `${loopWayId}+${detourWayId}`, name: loopWay.tags['name'] ?? null, points, lengthM: Math.round(loopLength(toLocalMetres(points, points[0] as LatLon)) * 10) / 10 };
  });
  const passing = candidates.filter((loop) => Math.abs(loop.lengthM - expectedLengthM) / expectedLengthM <= tolerance);
  if (passing.length !== 1) throw new OsmError(`${passing.length} ways to splice way ${detourWayId} into ${loopWayId} within ${tolerance * 100}% of ${expectedLengthM} m (found: ${candidates.map((c) => `${c.lengthM} m`).join(', ')})`);
  return passing[0] as CircuitLoop;
}
