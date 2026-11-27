// Season view (ROADMAP 2.9, 2.14, 2.15, 2.17; proposed): per driver, the pit-stop duels and positions
// gained over the year; per race, what stopping first was worth, the median traffic cost, the track
// temperature and the median tyre wear per compound. Descriptive: one season, few duels per race.

import { median } from '../core/race/analysis.ts';
import { undercutValue, type UndercutValue } from '../core/race/strategy.ts';
import { trafficCost } from '../core/race/traffic.ts';
import type { Compound, Debrief } from '../core/race/types.ts';

export const SEASON_COMPOUNDS = ['SOFT', 'MEDIUM', 'HARD'] as const satisfies readonly Compound[];
export type SeasonCompound = (typeof SEASON_COMPOUNDS)[number];

/** Stints shorter than this say little about wear. */
const MIN_WEAR_LAPS = 8;

export interface SeasonRace {
  readonly slug: string;
  readonly eventName: string;
  readonly dateIso: string;
  readonly undercut: UndercutValue | null;
  readonly trafficMedianSec: number | null;
  readonly trackTempC: number | null;
  readonly wear: Partial<Record<SeasonCompound, { readonly medianSecPerLap: number; readonly stints: number }>>;
}

export interface SeasonDriver {
  readonly driver: string;
  readonly races: number;
  readonly positionsGained: number;
  readonly duelsWon: number;
  readonly duelsLost: number;
  /** Seconds gained over rivals in pit duels, summed (+ = came out of them better). */
  readonly duelNetSec: number;
}

export interface Season {
  readonly races: readonly SeasonRace[];
  readonly drivers: readonly SeasonDriver[];
}

const round = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;

export function buildSeason(entries: readonly { readonly slug: string; readonly debrief: Debrief }[]): Season {
  const races: SeasonRace[] = [];
  const drivers = new Map<string, { races: number; positionsGained: number; duelsWon: number; duelsLost: number; duelNetSec: number }>();
  const row = (driver: string) => {
    let found = drivers.get(driver);
    if (found === undefined) {
      found = { races: 0, positionsGained: 0, duelsWon: 0, duelsLost: 0, duelNetSec: 0 };
      drivers.set(driver, found);
    }
    return found;
  };
  for (const { slug, debrief } of [...entries].sort((a, b) => a.debrief.meta.dateIso.localeCompare(b.debrief.meta.dateIso))) {
    for (const result of debrief.classification) {
      const entry = row(result.driver);
      entry.races++;
      entry.positionsGained += result.positionsGained ?? 0;
    }
    for (const battle of debrief.pitBattles) {
      if (battle.outcome === 'same-lap') continue;
      const firstWon = battle.outcome === 'undercut' || battle.outcome === 'covered';
      row(battle.firstStopper)[firstWon ? 'duelsWon' : 'duelsLost']++;
      row(battle.secondStopper)[firstWon ? 'duelsLost' : 'duelsWon']++;
      row(battle.firstStopper).duelNetSec += battle.firstStopperGainSec;
      row(battle.secondStopper).duelNetSec -= battle.firstStopperGainSec;
    }
    const traffic = median(trafficCost(debrief).map((r) => r.costSec));
    const wear: SeasonRace['wear'] = {};
    for (const compound of SEASON_COMPOUNDS) {
      const slopes = (debrief.tyreWear?.stints ?? []).filter((s) => s.compound === compound && !s.dryingTrack && s.laps >= MIN_WEAR_LAPS).map((s) => s.wearSecPerLap);
      const value = median(slopes);
      if (value !== null) wear[compound] = { medianSecPerLap: round(value, 3), stints: slopes.length };
    }
    races.push({
      slug,
      eventName: debrief.meta.eventName,
      dateIso: debrief.meta.dateIso,
      undercut: undercutValue(debrief.pitBattles),
      trafficMedianSec: traffic === null ? null : round(traffic, 2),
      trackTempC: debrief.weather?.trackTempC ?? null,
      wear,
    });
  }
  return {
    races,
    drivers: [...drivers.entries()]
      .map(([driver, r]) => ({ driver, ...r, duelNetSec: round(r.duelNetSec, 1) }))
      .sort((a, b) => b.duelNetSec - a.duelNetSec),
  };
}
