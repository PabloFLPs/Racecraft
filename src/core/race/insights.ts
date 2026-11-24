// The debrief's "talking points" as structured facts. Core decides WHAT is worth saying (thresholds,
// ordering); each locale in src/i18n decides HOW to say it. No prose lives here.

import type { ClassificationRow, Compound, Debrief, Neutralisation, PenaltyGroup, PitBattle, Phase, TyreFamily } from './types.ts';

export interface NeutralPeriod {
  readonly kind: Neutralisation;
  readonly fromLap: number;
  readonly toLap: number;
}

export interface RedFlagIncident {
  /** Laps under the red flag. */
  readonly redFromLap: number;
  readonly redToLap: number;
  /** The SC/VSC that led into it and the one that followed (null when there was none). */
  readonly before: NeutralPeriod | null;
  readonly after: NeutralPeriod | null;
  /** Drivers who had already stopped under the SC/VSC before the red flag (they lost the free change). */
  readonly stoppedBefore: number;
}

export type Insight =
  | {
      readonly kind: 'win';
      readonly winner: string;
      readonly runnerUp: string | null;
      readonly third: string | null;
      readonly marginSec: number | null;
      /** The race ended behind a safety car / VSC: the margin at the line says little. */
      readonly finishedUnder: 'SC' | 'VSC' | null;
      /** Runner-up's gap at the end of the last green lap, when the finish was neutralised. */
      readonly marginBeforeNeutralisationSec: number | null;
    }
  | { readonly kind: 'phases'; readonly phases: readonly Phase[] }
  | { readonly kind: 'biggest-climber'; readonly climbers: readonly { readonly driver: string; readonly fromPosition: number; readonly toPosition: number }[]; readonly gained: number }
  | { readonly kind: 'retirement'; readonly driver: string; readonly lap: number; readonly position: number }
  | {
      readonly kind: 'switch-window';
      readonly windowIndex: number;
      readonly fromFamily: TyreFamily;
      readonly toFamily: TyreFamily;
      readonly fromLap: number;
      readonly toLap: number;
      readonly best: { readonly driver: string; readonly netGainSec: number; readonly stopLap: number };
      readonly worst: { readonly driver: string; readonly netGainSec: number; readonly extraPitLaneSec: number | null; readonly extraOutLapSec: number | null };
    }
  | { readonly kind: 'decisive-battle'; readonly battle: PitBattle }
  | { readonly kind: 'neutralised-stops'; readonly period: NeutralPeriod; readonly stops: number; readonly savingSec: number | null }
  /** One incident per red flag, with the SC/VSC right before and after it folded in (SC → red → SC). */
  | { readonly kind: 'red-flag'; readonly incidents: readonly RedFlagIncident[] }
  | { readonly kind: 'costly-stop'; readonly driver: string; readonly lap: number; readonly pitLaneSec: number; readonly deltaSec: number }
  | { readonly kind: 'common-strategy'; readonly stops: number; readonly drivers: number; readonly winnerStops: number; readonly winnerCompounds: readonly Compound[]; readonly winnerRedFlagChange: boolean }
  | { readonly kind: 'dry-pace'; readonly leader: string; readonly medianLapSec: number; /** Everyone tied for second. */ readonly second: readonly string[]; readonly deltaSec: number }
  | { readonly kind: 'fastest-lap'; readonly driver: string; readonly lap: number; readonly timeSec: number }
  | { readonly kind: 'penalties'; readonly groups: readonly PenaltyGroup[] };

/** Thresholds below which a fact is noise, not a story. */
export const INSIGHT_THRESHOLDS = {
  /** Pit-lane or out-lap loss worth explaining a bad switch (s). */
  notableLossSec: 4,
  /** A stop this much slower than the median is called out (s). */
  costlyStopSec: 4,
  /** A neutralisation needs at least this many stops to be a story. */
  neutralisedStopsMin: 3,
  /** A retirement is news when the driver was running this high or higher. */
  retirementTopPosition: 5,
  /** Battles involving a car finishing this high or higher come first. */
  frontBattlePosition: 6,
} as const;

/** Consecutive neutralised laps of the same kind, merged into periods. */
export function neutralPeriods(laps: Debrief['neutralisedLaps']): NeutralPeriod[] {
  const periods: NeutralPeriod[] = [];
  for (const { lap, kind } of laps) {
    const last = periods[periods.length - 1];
    if (last !== undefined && last.kind === kind && lap === last.toLap + 1) periods[periods.length - 1] = { ...last, toLap: lap };
    else periods.push({ kind, fromLap: lap, toLap: lap });
  }
  return periods;
}

/** Undercuts and overcuts: battles at the front first (a fight for the win beats one for P15), then the biggest swing. */
export function decisiveBattles(battles: readonly PitBattle[], classification: readonly ClassificationRow[] = []): PitBattle[] {
  const finish = new Map(classification.map((row) => [row.driver, row.status === 'DNF' ? Number.POSITIVE_INFINITY : row.finalPosition]));
  const atFront = (battle: PitBattle): boolean =>
    Math.min(finish.get(battle.firstStopper) ?? Number.POSITIVE_INFINITY, finish.get(battle.secondStopper) ?? Number.POSITIVE_INFINITY) <= INSIGHT_THRESHOLDS.frontBattlePosition;
  return battles
    .filter((battle) => battle.outcome === 'undercut' || battle.outcome === 'overcut')
    .sort((a, b) => Number(atFront(b)) - Number(atFront(a)) || Math.abs(b.firstStopperGainSec) - Math.abs(a.firstStopperGainSec));
}

export function insightsOf(debrief: Debrief): Insight[] {
  const insights: Insight[] = [];
  const { classification } = debrief;
  const winner = classification[0];
  if (winner === undefined) return insights;
  const runnerUp = classification[1];
  const totalLaps = debrief.meta.totalLaps ?? winner.lapsCompleted;
  const periods = neutralPeriods(debrief.neutralisedLaps);
  const finalPeriod = periods.find((p) => p.kind !== 'RED' && p.toLap >= totalLaps && p.fromLap <= totalLaps);
  const lastGreenLap = finalPeriod === undefined ? null : finalPeriod.fromLap - 1;
  const gapThen = runnerUp === undefined || lastGreenLap === null || lastGreenLap < 1 ? null : debrief.gapsToLeader[runnerUp.driver]?.[lastGreenLap - 1] ?? null;
  insights.push({
    kind: 'win',
    winner: winner.driver,
    runnerUp: runnerUp?.driver ?? null,
    third: classification[2]?.driver ?? null,
    marginSec: runnerUp?.gapToWinnerSec ?? null,
    finishedUnder: finalPeriod === undefined || finalPeriod.kind === 'RED' ? null : finalPeriod.kind,
    marginBeforeNeutralisationSec: gapThen,
  });

  if (debrief.phases.length > 1) insights.push({ kind: 'phases', phases: debrief.phases });

  const climbers = classification.filter((row): row is typeof row & { positionsGained: number; positionAfterLap1: number } => row.positionsGained !== null && row.positionAfterLap1 !== null);
  const mostGained = Math.max(0, ...climbers.map((row) => row.positionsGained));
  if (mostGained > 0) {
    // Ties are named together: "Colapinto and Bearman, +6".
    insights.push({
      kind: 'biggest-climber',
      climbers: climbers.filter((row) => row.positionsGained === mostGained).map((row) => ({ driver: row.driver, fromPosition: row.positionAfterLap1, toPosition: row.finalPosition })),
      gained: mostGained,
    });
  }

  // A retirement while running near the front is part of the story (Verstappen out from P3).
  for (const row of classification) {
    if (row.status !== 'DNF') continue;
    const positions = debrief.positionsByLap[row.driver] ?? [];
    let position: number | null = null;
    for (let i = Math.min(positions.length, Math.max(row.lapsCompleted, 1)) - 1; i >= 0 && position === null; i--) position = positions[i] ?? null;
    if (position !== null && position <= INSIGHT_THRESHOLDS.retirementTopPosition) insights.push({ kind: 'retirement', driver: row.driver, lap: row.lapsCompleted + 1, position });
  }

  debrief.switchWindows.forEach((window, windowIndex) => {
    if (window.neutralised !== null || !window.hasData) return; // bunched field or no pace trend: not a fair comparison
    const valid = window.entries.filter((entry): entry is typeof entry & { netGainVsFieldSec: number } => entry.netGainVsFieldSec !== null);
    const best = valid[0];
    const worst = valid[valid.length - 1];
    if (valid.length < 2 || best === undefined || worst === undefined) return; // one driver: no "best vs worst" story
    const notable = (value: number | null): number | null => (value !== null && value > INSIGHT_THRESHOLDS.notableLossSec ? value : null);
    insights.push({
      kind: 'switch-window',
      windowIndex,
      fromFamily: window.fromFamily,
      toFamily: window.toFamily,
      fromLap: window.windowStartLap,
      toLap: window.windowEndLap,
      best: { driver: best.driver, netGainSec: best.netGainVsFieldSec, stopLap: best.switchOutLap - 1 },
      worst: { driver: worst.driver, netGainSec: worst.netGainVsFieldSec, extraPitLaneSec: notable(worst.pitLaneDeltaSec), extraOutLapSec: notable(worst.outLapDeltaSec) },
    });
  });

  const decisive = decisiveBattles(debrief.pitBattles, classification)[0];
  if (decisive !== undefined) insights.push({ kind: 'decisive-battle', battle: decisive });

  // Laps are each driver's own: a lapped car's L46 is the leader's L47–48, so shift by laps down.
  const lapsDown = new Map(classification.map((row) => [row.driver, row.status === 'DNF' ? 0 : Math.max(0, winner.lapsCompleted - row.lapsCompleted)]));
  // SC/VSC periods touching a red flag belong to that red flag's story (one incident, not three).
  const redPeriods = periods.filter((p) => p.kind === 'RED');
  const touches = (period: NeutralPeriod, red: NeutralPeriod): boolean => period.toLap >= red.fromLap - 1 && period.fromLap <= red.toLap + 1;
  // Only stops whose pit entry (the in-lap) was under that SC/VSC: a green in-lap just before it is not one.
  const stoppedUnder = (period: NeutralPeriod): number => new Set(
    debrief.pitStops
      .filter((stop) => stop.underNeutralisation === period.kind)
      .filter((stop) => {
        const lap = stop.inLap + (lapsDown.get(stop.driver) ?? 0);
        return lap >= period.fromLap - 1 && lap <= period.toLap;
      })
      .map((stop) => stop.driver),
  ).size;
  for (const period of periods.filter((p) => p.kind !== 'RED' && !redPeriods.some((red) => touches(p, red)))) {
    const drivers = new Set(
      debrief.pitStops
        .filter((stop) => stop.underNeutralisation === period.kind) // pit entry under this SC/VSC (red-flag changes are not stops)
        .filter((stop) => {
          const lap = stop.inLap + (lapsDown.get(stop.driver) ?? 0);
          return lap >= period.fromLap - 1 && lap <= period.toLap;
        })
        .map((stop) => stop.driver),
    );
    const stops = drivers.size;
    if (stops < INSIGHT_THRESHOLDS.neutralisedStopsMin) continue;
    const { pitLossSec, pitLossUnderScSec } = debrief.meta;
    const savingSec = period.kind === 'SC' && pitLossSec !== null && pitLossUnderScSec !== null ? pitLossSec - pitLossUnderScSec : null;
    insights.push({ kind: 'neutralised-stops', period, stops, savingSec });
  }
  if (redPeriods.length > 0) {
    insights.push({
      kind: 'red-flag',
      incidents: redPeriods.map((red) => {
        const before = periods.find((p) => p.kind !== 'RED' && p.toLap < red.fromLap && touches(p, red)) ?? null;
        const after = periods.find((p) => p.kind !== 'RED' && p.fromLap > red.toLap && touches(p, red)) ?? null;
        return { redFromLap: red.fromLap, redToLap: red.toLap, before, after, stoppedBefore: before === null ? 0 : stoppedUnder(before) };
      }),
    });
  }

  const slowest = debrief.pitStops
    .filter((stop): stop is typeof stop & { deltaToMedianSec: number; pitLaneSec: number } =>
      // Lap-1 stops are damage after the start, not a strategy call: never "the most expensive stop".
      stop.underNeutralisation === null && stop.anomaly === null && stop.inLap > 1 && stop.deltaToMedianSec !== null && stop.pitLaneSec !== null)
    .sort((a, b) => b.deltaToMedianSec - a.deltaToMedianSec)[0];
  if (slowest !== undefined && slowest.deltaToMedianSec > INSIGHT_THRESHOLDS.costlyStopSec) {
    insights.push({ kind: 'costly-stop', driver: slowest.driver, lap: slowest.inLap, pitLaneSec: slowest.pitLaneSec, deltaSec: slowest.deltaToMedianSec });
  }

  if (debrief.phases.length === 1) {
    // Same population as the strategy section's stop count: every classified driver.
    const counts = new Map<number, number>();
    for (const row of classification) counts.set(row.pitStops, (counts.get(row.pitStops) ?? 0) + 1);
    const common = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (common !== undefined) {
      insights.push({
        kind: 'common-strategy',
        stops: common[0],
        drivers: common[1],
        winnerStops: winner.pitStops,
        winnerCompounds: (debrief.stints[winner.driver] ?? []).map((stint) => stint.compound),
        winnerRedFlagChange: debrief.pitStops.some((stop) => stop.driver === winner.driver && stop.underNeutralisation === 'RED'),
      });
    }
  }

  const [paceLeader, paceSecond] = debrief.dryPace;
  if (paceLeader !== undefined && paceSecond !== undefined) {
    const tied = debrief.dryPace.slice(1).filter((row) => Math.abs(row.deltaToBestSec - paceSecond.deltaToBestSec) < 0.0005).map((row) => row.driver);
    insights.push({ kind: 'dry-pace', leader: paceLeader.driver, medianLapSec: paceLeader.medianLapSec, second: tied, deltaSec: paceSecond.deltaToBestSec });
  }
  if (debrief.fastestLap !== null) insights.push({ kind: 'fastest-lap', driver: debrief.fastestLap.driver, lap: debrief.fastestLap.lap, timeSec: debrief.fastestLap.timeSec });
  if (debrief.penalties.length > 0) insights.push({ kind: 'penalties', groups: debrief.penalties });
  return insights;
}
