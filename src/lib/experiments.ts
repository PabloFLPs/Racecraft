// Experiment pages (ADR 0017) exist only in builds made with RACECRAFT_EXPERIMENTS=1. They are not
// public until Chronon / Vicar agree in writing (docs/outreach/chronon-vicar.md).

import { RACECRAFT_EXPERIMENTS } from 'astro:env/server';
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ReliefPage } from '../application/build-relief-page.ts';
import type { Debrief } from '../core/race/types.ts';

export const experimentsEnabled = (): boolean => RACECRAFT_EXPERIMENTS === '1';

export interface StockCarEntry {
  /** "2026/curvelo-1/corrida-1" */
  readonly id: string;
  readonly year: string;
  readonly round: string;
  readonly race: string;
  readonly debrief: Debrief;
}

/** Every Stock Car debrief, by date; empty when experiments are off (their datasets are ignored). */
export async function stockCarRaces(): Promise<StockCarEntry[]> {
  if (!experimentsEnabled()) return [];
  const entries: CollectionEntry<'stockCar'>[] = await getCollection('stockCar');
  return entries
    .map((entry) => {
      const [year, round, race] = entry.id.split('/');
      if (year === undefined || round === undefined || race === undefined) throw new Error(`Stock Car dataset id "${entry.id}" is not "<year>/<round>/<race>"`);
      return { id: entry.id, year, round, race, debrief: entry.data };
    })
    .sort((a, b) => a.debrief.meta.dateIso.localeCompare(b.debrief.meta.dateIso) || a.race.localeCompare(b.race));
}

/** Relief pages from terrain data (ADR 0018); empty when experiments are off. */
export async function reliefPages(): Promise<{ readonly slug: string; readonly page: ReliefPage }[]> {
  if (!experimentsEnabled()) return [];
  const entries: CollectionEntry<'relief'>[] = await getCollection('relief');
  return entries.map((entry) => ({ slug: entry.id, page: entry.data })).sort((a, b) => a.slug.localeCompare(b.slug));
}
