// Strategy analysis that works in any race (dry or wet): stints, every pit stop, safety-car periods
// and undercut/overcut battles between cars that were fighting when one of them pitted.

import { median, tyreFamilyOf } from './analysis.ts';
import { neutralisationOf } from './track-status.ts';
import type { BattleOutcome, Lap, Neutralisation, PitBattle, PitStop, RaceSession, Stint } from './types.ts';

function byDriver(laps: readonly Lap[]): Map<string, Lap[]> {
  const grouped = new Map<string, Lap[]>();
  for (const lap of laps) grouped.set(lap.driver, [...(grouped.get(lap.driver) ?? []), lap]);
  for (const list of grouped.values()) list.sort((a, b) => a.lap - b.lap);
  return grouped;
}

export function stintsByDriver(session: RaceSession): Record<string, Stint[]> {
  const result: Record<string, Stint[]> = {};
  for (const [driver, laps] of byDriver(session.laps)) {
    const stints: Stint[] = [];
    for (const lap of laps) {
      const current = stints[stints.length - 1];
      if (current !== undefined && current.stint === lap.stint) stints[stints.length - 1] = { ...current, toLap: lap.lap };
      else stints.push({ stint: lap.stint, compound: lap.compound, fromLap: lap.lap, toLap: lap.lap, startTyreLife: lap.tyreLife === null ? null : lap.tyreLife - 1 });
    }
    result[driver] = stints;
  }
  return result;
}

export { neutralisationOf } from './track-status.ts';

/** Neutralised laps, read from the race winner's laps (every car sees the same track status). */
export function neutralisedLaps(session: RaceSession, winner: string): { lap: number; kind: Neutralisation }[] {
  return session.laps
    .filter((lap) => lap.driver === winner)
    .map((lap) => ({ lap: lap.lap, kind: neutralisationOf(lap.trackStatus) }))
    .filter((entry): entry is { lap: number; kind: Neutralisation } => entry.kind !== null)
    .sort((a, b) => a.lap - b.lap);
}

export function pitStops(session: RaceSession): PitStop[] {
  const raw: Omit<PitStop, 'deltaToMedianSec' | 'anomaly'>[] = [];
  for (const [driver, laps] of byDriver(session.laps)) {
    for (let index = 1; index < laps.length; index++) {
      const outLap = laps[index]!;
      const inLap = laps[index - 1]!;
      if (outLap.stint === inLap.stint || outLap.lap !== inLap.lap + 1) continue;
      const pitLaneSec =
        inLap.pitInSec !== null && outLap.pitOutSec !== null && outLap.pitOutSec > inLap.pitInSec ? outLap.pitOutSec - inLap.pitInSec : null;
      raw.push({
        driver,
        inLap: inLap.lap,
        fromCompound: inLap.compound,
        toCompound: outLap.compound,
        // Red-flag "stops" (tyre change in the pit lane while stopped) are not comparable: no pit-lane time.
        pitLaneSec: neutralisationOf(inLap.trackStatus) === 'RED' ? null : pitLaneSec,
        // The stop happens when the car enters the pit lane, at the end of the in-lap: only that lap's
        // status counts (an SC called while the car is already in the pit lane does not make it an SC stop).
        underNeutralisation: neutralisationOf(inLap.trackStatus),
      });
    }
  }
  // Reference: median of green-flag stops when there are at least 3, otherwise of every timed stop.
  const timed = raw.filter((stop) => stop.pitLaneSec !== null);
  const green = timed.filter((stop) => stop.underNeutralisation === null);
  const pool = green.length >= 3 ? green : timed.length >= 3 ? timed : [];
  const reference = median(pool.map((stop) => stop.pitLaneSec as number));
  return raw
    .map((stop) => {
      const anomaly: PitStop['anomaly'] =
        stop.pitLaneSec === null || reference === null ? null : stop.pitLaneSec > reference * 2 ? 'long' : stop.pitLaneSec < reference * 0.7 ? 'short' : null;
      return { ...stop, deltaToMedianSec: stop.pitLaneSec === null || reference === null ? null : stop.pitLaneSec - reference, anomaly };
    })
    .sort((a, b) => a.inLap - b.inLap || a.driver.localeCompare(b.driver));
}

/** Real pit stops (red-flag tyre changes excluded) per driver. */
export function pitStopCounts(stops: readonly PitStop[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const stop of stops) if (stop.underNeutralisation !== 'RED') counts[stop.driver] = (counts[stop.driver] ?? 0) + 1;
  return counts;
}

export interface BattleOptions {
  readonly maxGapSec: number; // how close two cars must be to count as fighting
  readonly maxResponseLaps: number; // rival must stop within this many laps
  readonly settleLaps: number; // compare this many laps after the rival's in-lap
}

const DEFAULT_BATTLE_OPTIONS: BattleOptions = { maxGapSec: 3, maxResponseLaps: 6, settleLaps: 2 };

/**
 * For each pit stop, look at the cars directly ahead and behind (within maxGapSec) on the lap before.
 * If the rival stops within the next maxResponseLaps, compare the gap before and after both stops.
 * Stops under neutralisation are skipped: the gain comes from the SC/VSC, not from the strategy call.
 * Stops that change tyre family (inters <-> slicks) are skipped too: those are weather calls, scored by the switch-window analysis.
 */
const isWeatherCall = (stop: PitStop): boolean => tyreFamilyOf(stop.fromCompound) !== tyreFamilyOf(stop.toCompound);
const isUsable = (stop: PitStop): boolean => stop.underNeutralisation === null && !isWeatherCall(stop) && stop.anomaly === null;
export function pitBattles(session: RaceSession, stops: readonly PitStop[], options: BattleOptions = DEFAULT_BATTLE_OPTIONS): PitBattle[] {
  const laps = byDriver(session.laps);
  const crossing = (driver: string, lapNumber: number): number | null =>
    laps.get(driver)?.find((lap) => lap.lap === lapNumber)?.sessionTimeEndSec ?? null;
  const positionAt = (driver: string, lapNumber: number): number | null => laps.get(driver)?.find((lap) => lap.lap === lapNumber)?.position ?? null;

  const battles: PitBattle[] = [];
  const seen = new Set<string>();
  // Garage repairs / timing glitches are not strategy calls.
  for (const stop of stops) {
    if (!isUsable(stop)) continue;
    const before = stop.inLap - 1;
    const ownPosition = positionAt(stop.driver, before);
    const ownCrossing = crossing(stop.driver, before);
    if (ownPosition === null || ownCrossing === null) continue;

    for (const [rival] of laps) {
      if (rival === stop.driver) continue;
      const rivalPosition = positionAt(rival, before);
      if (rivalPosition === null || Math.abs(rivalPosition - ownPosition) !== 1) continue;
      const rivalCrossing = crossing(rival, before);
      if (rivalCrossing === null) continue;
      const gapBeforeSec = ownCrossing - rivalCrossing; // + = first stopper behind
      if (Math.abs(gapBeforeSec) > options.maxGapSec) continue;

      const rivalStop = stops.find((candidate) => candidate.driver === rival && candidate.inLap >= stop.inLap && candidate.inLap <= stop.inLap + options.maxResponseLaps);
      if (rivalStop === undefined || !isUsable(rivalStop)) continue;
      const key = [stop.driver, rival].sort().join('-') + `@${Math.min(stop.inLap, rivalStop.inLap)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const comparedAtLap = rivalStop.inLap + options.settleLaps;
      const ownAfter = crossing(stop.driver, comparedAtLap);
      const rivalAfter = crossing(rival, comparedAtLap);
      if (ownAfter === null || rivalAfter === null) continue;
      // Skip if either car pitted again before the comparison lap (another stop would pollute the gap).
      if (stops.some((other) => (other.driver === stop.driver || other.driver === rival) && other.inLap > stop.inLap && other !== rivalStop && other.inLap <= comparedAtLap)) continue;

      const gapAfterSec = ownAfter - rivalAfter;
      const firstWasAhead = gapBeforeSec < 0;
      const nowAhead = gapAfterSec < 0;
      const outcome: BattleOutcome =
        rivalStop.inLap === stop.inLap ? 'same-lap' : firstWasAhead ? (nowAhead ? 'covered' : 'overcut') : nowAhead ? 'undercut' : 'undercut-failed';
      battles.push({
        firstStopper: stop.driver,
        secondStopper: rival,
        firstInLap: stop.inLap,
        secondInLap: rivalStop.inLap,
        firstWasAhead,
        gapBeforeSec,
        gapAfterSec,
        firstStopperGainSec: gapBeforeSec - gapAfterSec,
        outcome,
        comparedAtLap,
      });
    }
  }
  return battles.sort((a, b) => a.firstInLap - b.firstInLap);
}

/** What stopping first was worth in this race (ROADMAP 2.15): the pit duels where the two stopped on different laps. */
export interface UndercutValue {
  readonly battles: number;
  /** Median seconds gained by whoever stopped first (+ = the undercut worked, − = staying out did). */
  readonly medianGainSec: number;
  readonly minGainSec: number;
  readonly maxGainSec: number;
}

/** Null under two duels: one duel is an anecdote, not a value for the track. */
export function undercutValue(battles: readonly PitBattle[]): UndercutValue | null {
  const gains = battles.filter((battle) => battle.outcome !== 'same-lap').map((battle) => battle.firstStopperGainSec).sort((a, b) => a - b);
  if (gains.length < 2) return null;
  const middle = median(gains) ?? 0;
  return { battles: gains.length, medianGainSec: Math.round(middle * 100) / 100, minGainSec: gains[0] as number, maxGainSec: gains.at(-1) as number };
}
