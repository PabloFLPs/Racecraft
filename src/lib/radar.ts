// Data the rain radar page needs at build time (ADR 0024).
import { reliefPages } from './experiments.ts';

const every4 = (values: readonly number[]): number[] => values.filter((_, i) => i % 4 === 0).map((value) => Math.round(value * 1e5) / 1e5);

/** The full layout's centreline, every 4th point (443 → ~111), rounded to ~1 m: plenty at map zooms ≤ 14. */
export async function radarTrack(): Promise<{ readonly latitude: readonly number[]; readonly longitude: readonly number[] }> {
  const relief = (await reliefPages()).find(({ slug }) => slug === 'curvelo-completo')?.page.relief;
  return { latitude: every4(relief?.latitude ?? []), longitude: every4(relief?.longitude ?? []) };
}
