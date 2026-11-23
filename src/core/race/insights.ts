// The debrief's "talking points" as structured facts. Core decides WHAT is worth saying (thresholds,
// ordering); each locale in src/i18n decides HOW to say it. No prose lives here.

import type { Compound, Debrief, Neutralisation, PenaltyGroup, PitBattle, Phase, TyreFamily } from './types.ts';

export interface NeutralPeriod {
  readonly kind: Neutralisation;
  readonly fromLap: number;
  readonly toLap: number;
}

export type Insight =
  | { readonly kind: 'win'; readonly winner: string; readonly runnerUp: string | null; readonly third: string | null; readonly marginSec: number | null }
  | { readonly kind: 'phases'; readonly phases: readonly Phase[] }
  | { readonly kind: 'biggest-climber'; readonly driver: string; readonly fromPosition: number; readonly toPosition: number; readonly gained: number }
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
  | { readonly kind: 'red-flag'; readonly laps: readonly number[] }
  | { readonly kind: 'costly-stop'; readonly driver: string; readonly lap: number; readonly pitLaneSec: number; readonly deltaSec: number }
  | { readonly kind: 'common-strategy'; readonly stops: number; readonly drivers: number; readonly winnerCompounds: readonly Compound[] }
  | { readonly kind: 'dry-pace'; readonly leader: string; readonly medianLapSec: number; readonly second: string; readonly deltaSec: number }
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

/** Undercuts and overcuts, biggest swing first. */
export function decisiveBattles(battles: readonly PitBattle[]): PitBattle[] {
  return battles
    .filter((battle) => battle.outcome === 'undercut' || battle.outcome === 'overcut')
    .sort((a, b) => Math.abs(b.firstStopperGainSec) - Math.abs(a.firstStopperGainSec));
}

export function insightsOf(debrief: Debrief): Insight[] {
  const insights: Insight[] = [];
  const { classification } = debrief;
  const winner = classification[0];
  if (winner === undefined) return insights;
  const runnerUp = classification[1];
  insights.push({
    kind: 'win',
    winner: winner.driver,
    runnerUp: runnerUp?.driver ?? null,
    third: classification[2]?.driver ?? null,
    marginSec: runnerUp?.gapToWinnerSec ?? null,
  });

  if (debrief.phases.length > 1) insights.push({ kind: 'phases', phases: debrief.phases });

  const climber = classification
    .filter((row): row is typeof row & { positionsGained: number; positionAfterLap1: number } => row.positionsGained !== null && row.positionAfterLap1 !== null)
    .sort((a, b) => b.positionsGained - a.positionsGained)[0];
  if (climber !== undefined && climber.positionsGained > 0) {
    insights.push({ kind: 'biggest-climber', driver: climber.driver, fromPosition: climber.positionAfterLap1, toPosition: climber.finalPosition, gained: climber.positionsGained });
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

  const decisive = decisiveBattles(debrief.pitBattles)[0];
  if (decisive !== undefined) insights.push({ kind: 'decisive-battle', battle: decisive });

  const periods = neutralPeriods(debrief.neutralisedLaps);
  for (const period of periods.filter((p) => p.kind !== 'RED')) {
    const stops = debrief.pitStops.filter((stop) => stop.inLap >= period.fromLap - 1 && stop.inLap <= period.toLap).length;
    if (stops < INSIGHT_THRESHOLDS.neutralisedStopsMin) continue;
    const { pitLossSec, pitLossUnderScSec } = debrief.meta;
    const savingSec = period.kind === 'SC' && pitLossSec !== null && pitLossUnderScSec !== null ? pitLossSec - pitLossUnderScSec : null;
    insights.push({ kind: 'neutralised-stops', period, stops, savingSec });
  }
  const redFlags = periods.filter((p) => p.kind === 'RED');
  if (redFlags.length > 0) insights.push({ kind: 'red-flag', laps: redFlags.map((p) => p.fromLap) });

  const slowest = debrief.pitStops
    .filter((stop): stop is typeof stop & { deltaToMedianSec: number; pitLaneSec: number } =>
      stop.underNeutralisation === null && stop.anomaly === null && stop.deltaToMedianSec !== null && stop.pitLaneSec !== null)
    .sort((a, b) => b.deltaToMedianSec - a.deltaToMedianSec)[0];
  if (slowest !== undefined && slowest.deltaToMedianSec > INSIGHT_THRESHOLDS.costlyStopSec) {
    insights.push({ kind: 'costly-stop', driver: slowest.driver, lap: slowest.inLap, pitLaneSec: slowest.pitLaneSec, deltaSec: slowest.deltaToMedianSec });
  }

  if (debrief.phases.length === 1) {
    const counts = new Map<number, number>();
    for (const row of classification) if (row.status !== 'DNF') counts.set(row.pitStops, (counts.get(row.pitStops) ?? 0) + 1);
    const common = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (common !== undefined) {
      insights.push({ kind: 'common-strategy', stops: common[0], drivers: common[1], winnerCompounds: (debrief.stints[winner.driver] ?? []).map((stint) => stint.compound) });
    }
  }

  const [paceLeader, paceSecond] = debrief.dryPace;
  if (paceLeader !== undefined && paceSecond !== undefined) {
    insights.push({ kind: 'dry-pace', leader: paceLeader.driver, medianLapSec: paceLeader.medianLapSec, second: paceSecond.driver, deltaSec: paceSecond.deltaToBestSec });
  }
  if (debrief.fastestLap !== null) insights.push({ kind: 'fastest-lap', driver: debrief.fastestLap.driver, lap: debrief.fastestLap.lap, timeSec: debrief.fastestLap.timeSec });
  if (debrief.penalties.length > 0) insights.push({ kind: 'penalties', groups: debrief.penalties });
  return insights;
}
