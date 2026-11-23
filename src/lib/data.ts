// Read access to the datasets for pages. Entries are sorted by race date so every list is stable.

import { getCollection, type CollectionEntry } from 'astro:content';
import type { TrackPage } from '../application/build-track.ts';
import type { Debrief, Driver } from '../core/race/types.ts';

export interface RaceEntry {
  /** "2026/sao-paulo" */
  readonly id: string;
  readonly year: string;
  readonly slug: string;
  readonly debrief: Debrief;
}

export interface TrackEntry {
  readonly id: string;
  readonly year: string;
  readonly slug: string;
  readonly track: TrackPage;
}

function split(id: string): { year: string; slug: string } {
  const [year, slug] = id.split('/');
  if (year === undefined || slug === undefined) throw new Error(`Dataset id "${id}" is not "<year>/<slug>"`);
  return { year, slug };
}

export async function races(): Promise<RaceEntry[]> {
  const entries: CollectionEntry<'races'>[] = await getCollection('races');
  return entries
    .map((entry) => ({ id: entry.id, ...split(entry.id), debrief: entry.data }))
    .sort((a, b) => a.debrief.meta.dateIso.localeCompare(b.debrief.meta.dateIso));
}

export async function tracks(): Promise<TrackEntry[]> {
  const entries: CollectionEntry<'tracks'>[] = await getCollection('tracks');
  return entries
    .map((entry) => ({ id: entry.id, ...split(entry.id), track: entry.data }))
    .sort((a, b) => a.track.meta.raceDateIso.localeCompare(b.track.meta.raceDateIso));
}

/** Upstream text is data: keep team colours to a strict hex, so they can go straight into SVG/CSS. */
export function teamColor(driver: Driver | undefined): string {
  return driver !== undefined && /^[0-9a-fA-F]{6}$/.test(driver.teamColor) ? `#${driver.teamColor}` : '#8a9099';
}

export function driverLookup(debrief: Debrief): { name: (code: string) => string; color: (code: string) => string; driver: (code: string) => Driver | undefined } {
  const byCode = new Map(debrief.drivers.map((driver) => [driver.code, driver]));
  return {
    driver: (code) => byCode.get(code),
    name: (code) => byCode.get(code)?.lastName ?? code,
    color: (code) => teamColor(byCode.get(code)),
  };
}
