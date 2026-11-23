// Grand Prix folder names in the TracingInsights 2026 repo. Order is not relied on: pages sort by race date.
// The repo has no machine-readable index, so the list lives here; discovery checks which
// races are already published, so upcoming events are skipped automatically.

import type { SessionRef, TracingInsightsClient } from './client.ts';

export const EVENTS_2026: readonly string[] = [
  'Australian Grand Prix',
  'Chinese Grand Prix',
  'Japanese Grand Prix',
  'Bahrain Grand Prix',
  'Miami Grand Prix',
  'Canadian Grand Prix',
  'Monaco Grand Prix',
  'Barcelona Grand Prix',
  'Spanish Grand Prix',
  'Austrian Grand Prix',
  'British Grand Prix',
  'Belgian Grand Prix',
  'Hungarian Grand Prix',
  'Dutch Grand Prix',
  'Italian Grand Prix',
  'Azerbaijan Grand Prix',
  'Singapore Grand Prix',
  'United States Grand Prix',
  'Mexico City Grand Prix',
  'São Paulo Grand Prix',
  'Las Vegas Grand Prix',
  'Qatar Grand Prix',
  'Abu Dhabi Grand Prix',
];

export async function publishedRaces(client: TracingInsightsClient, year: number, events: readonly string[]): Promise<SessionRef[]> {
  const refs = events.map((eventName) => ({ year, eventName, sessionName: 'Race' }));
  const available = await Promise.all(refs.map((ref) => client.hasSession(ref)));
  return refs.filter((_, index) => available[index]);
}

export function slugify(eventName: string): string {
  return eventName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/grand prix/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
