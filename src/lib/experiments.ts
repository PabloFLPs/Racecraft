// Experiment pages (ADR 0017, 0018): Stock Car debriefs and terrain relief, in every build whose
// data step produced their datasets. Still marked "Experimental" on the page.

import { getCollection, type CollectionEntry } from 'astro:content';
import type { ReliefPage } from '../application/build-relief-page.ts';
import type { Debrief } from '../core/race/types.ts';

export interface StockCarEntry {
  /** "2026/curvelo-1/corrida-1" */
  readonly id: string;
  readonly year: string;
  readonly round: string;
  readonly race: string;
  readonly debrief: Debrief;
}

/** Every Stock Car debrief, by date (empty when the data step built none). */
export async function stockCarRaces(): Promise<StockCarEntry[]> {
  const entries: CollectionEntry<'stockCar'>[] = await getCollection('stockCar');
  return entries
    .map((entry) => {
      const [year, round, race] = entry.id.split('/');
      if (year === undefined || round === undefined || race === undefined) throw new Error(`Stock Car dataset id "${entry.id}" is not "<year>/<round>/<race>"`);
      return { id: entry.id, year, round, race, debrief: entry.data };
    })
    .sort((a, b) => a.debrief.meta.dateIso.localeCompare(b.debrief.meta.dateIso) || a.race.localeCompare(b.race));
}

/** Relief pages from terrain data (ADR 0018). */
export async function reliefPages(): Promise<{ readonly slug: string; readonly page: ReliefPage }[]> {
  const entries: CollectionEntry<'relief'>[] = await getCollection('relief');
  return entries.map((entry) => ({ slug: entry.id, page: entry.data })).sort((a, b) => a.slug.localeCompare(b.slug));
}
