// Not So Stock Challenge sessions (ADR 0020): track-day debriefs from MYLAPS Speedhive, in every build
// whose data step produced them. Marked "Experimental" on the page.

import { getCollection, type CollectionEntry } from 'astro:content';
import type { TrackDayPage } from '../application/build-track-day.ts';

export interface NotSoStockEntry {
  /** "2024/2-etapa" */
  readonly id: string;
  readonly year: string;
  readonly slug: string;
  readonly session: TrackDayPage;
}

/** Every session, newest first (empty when the data step built none). */
export async function notSoStockSessions(): Promise<NotSoStockEntry[]> {
  const entries: CollectionEntry<'notSoStock'>[] = await getCollection('notSoStock');
  return entries
    .map((entry) => {
      const [year, slug] = entry.id.split('/');
      if (year === undefined || slug === undefined) throw new Error(`Not So Stock dataset id "${entry.id}" is not "<year>/<slug>"`);
      return { id: entry.id, year, slug, session: entry.data };
    })
    .sort((a, b) => b.session.meta.dateIso.localeCompare(a.session.meta.dateIso));
}

/** Class colours: the first hues of the validated team palette, in the published class order. */
const CLASS_PALETTE = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'] as const;

export function classColor(classes: readonly string[], carClass: string): string {
  const index = classes.indexOf(carClass);
  return CLASS_PALETTE[index < 0 ? CLASS_PALETTE.length - 1 : index % CLASS_PALETTE.length] ?? '#8a9099';
}

/** Seconds since midnight → "09:52". */
export function clockText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Axis tick for a lap time on whole seconds: 115 → "1:55". */
export function tickTime(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
