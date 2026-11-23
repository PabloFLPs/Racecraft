import type { Compound, TyreFamily } from '../../core/race/types.ts';

export const COMPOUND_COLOR: Readonly<Record<Compound, string>> = {
  SOFT: 'var(--color-soft)',
  MEDIUM: 'var(--color-medium)',
  HARD: 'var(--color-hard)',
  INTERMEDIATE: 'var(--color-inter)',
  WET: 'var(--color-wet)',
  UNKNOWN: 'var(--color-fog)',
};

export const FAMILY_COLOR: Readonly<Record<TyreFamily, string>> = {
  slick: 'color-mix(in srgb, var(--color-hard) 22%, var(--color-surface))',
  inter: 'var(--color-inter)',
  wet: 'var(--color-wet)',
  unknown: 'var(--color-line)',
};

/** Teammates share a team colour: the second one in the list is drawn dashed. */
export function dashedTeammates<T extends { readonly color: string }>(items: readonly T[]): (T & { readonly dashed: boolean })[] {
  const seen = new Set<string>();
  return items.map((item) => {
    const key = item.color.toLowerCase();
    const dashed = seen.has(key);
    seen.add(key);
    return { ...item, dashed };
  });
}
