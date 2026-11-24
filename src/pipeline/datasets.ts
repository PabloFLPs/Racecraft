// Where datasets live on disk. The web build reads exactly these paths (src/content.config.ts).
//   data/races/<year>/<event-slug>.json   one Debrief per race
//   data/tracks/<year>/<event-slug>.json  one TrackPage per circuit
//   data/experiments/stock-car/<year>/<round>/<race>.json  experiment debriefs (RACECRAFT_EXPERIMENTS=1 only)
//   data/report.json                      what was built and what failed (never hidden)

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { slugify } from './source/calendar.ts';

export type DatasetKind = 'races' | 'tracks';

export function datasetPath(dataDir: string, kind: DatasetKind, year: number, eventName: string): string {
  return join(dataDir, kind, String(year), `${slugify(eventName)}.json`);
}

/** Stable JSON: two runs over the same inputs produce byte-identical files (see the determinism test). */
export async function writeDataset(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value)}\n`, 'utf8');
}

export interface BuildReport {
  readonly generatedAtIso: string;
  readonly years: readonly number[];
  /** "<year>/<event name>" */
  readonly races: readonly string[];
  readonly tracks: readonly { readonly year: number; readonly eventName: string; readonly session: string }[];
  /** "stock-car/<year>/<round>/<race>"; empty unless RACECRAFT_EXPERIMENTS=1. */
  readonly experiments: readonly string[];
  readonly failures: readonly string[];
}
