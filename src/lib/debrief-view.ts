// View models for the race page: everything the .astro template needs, computed once and localised.
// Keeps the template declarative and these rules testable without rendering.

import { decisiveBattles, insightsOf, neutralPeriods, type NeutralPeriod } from '../core/race/insights.ts';
import type { ClassificationRow, Compound, Debrief, Phase, PitBattle, SwitchWindow, TelemetryGap } from '../core/race/types.ts';
import { leadLapFinishers, whatIfCandidates, type FinishTime, type WhatIfCandidate } from '../core/race/what-if.ts';
import type { I18n } from '../i18n/index.ts';
import { circuitName, eventName } from '../i18n/events.ts';
import { plainText, type RichText } from '../i18n/rich.ts';
import { driverLookup } from './data.ts';

export interface DriverChip {
  readonly code: string;
  readonly label: string;
  readonly color: string;
}

export interface SwitchView {
  readonly index: number;
  readonly window: SwitchWindow;
  readonly title: string;
  readonly candidates: readonly WhatIfCandidate[];
  readonly storyLines: readonly string[];
}

export interface DebriefView {
  readonly totalLaps: number;
  readonly winner: ClassificationRow;
  readonly title: string;
  /** "GP da Bélgica" / "Belgian Grand Prix": the big title on the race page. */
  readonly fullName: string;
  readonly subtitle: string;
  readonly neutral: readonly NeutralPeriod[];
  readonly insights: readonly RichText[];
  readonly chips: readonly DriverChip[];
  readonly names: Readonly<Record<string, string>>;
  readonly dryPhase: Phase | null;
  readonly lapTimes: Readonly<Record<string, readonly (number | null)[]>>;
  readonly lapCompounds: Readonly<Record<string, readonly Compound[]>>;
  readonly excludedLaps: Readonly<Record<string, readonly number[]>>;
  readonly battles: readonly { readonly battle: PitBattle; readonly head: string; readonly detail: string; readonly decisive: boolean }[];
  readonly stopsNote: string;
  readonly switches: readonly SwitchView[];
  readonly finishers: readonly FinishTime[];
  readonly missingTelemetry: string;
  readonly gapText: (row: ClassificationRow) => string;
}

export function longestDryPhase(phases: readonly Phase[]): Phase | null {
  return [...phases].filter((phase) => phase.family === 'slick').sort((a, b) => b.toLap - b.fromLap - (a.toLap - a.fromLap))[0] ?? null;
}

export function debriefView(debrief: Debrief, { locale, t, f, writeInsight }: I18n): DebriefView {
  const { name, color } = driverLookup(debrief);
  const winner = debrief.classification[0];
  if (winner === undefined) throw new Error(`${debrief.meta.eventName}: empty classification`);
  const totalLaps = debrief.meta.totalLaps ?? winner.lapsCompleted;
  const neutral = neutralPeriods(debrief.neutralisedLaps);
  const neutralLaps = new Set(debrief.neutralisedLaps.map((entry) => entry.lap));

  const chips = debrief.classification.map((row) => ({ code: row.driver, label: row.driver, color: color(row.driver) }));
  const names = Object.fromEntries(debrief.classification.map((row) => [row.driver, name(row.driver)]));

  const lapTimes: Record<string, (number | null)[]> = {};
  const lapCompounds: Record<string, Compound[]> = {};
  const excludedLaps: Record<string, number[]> = {};
  for (const row of debrief.classification) {
    const laps = debrief.lapTimes[row.driver] ?? [];
    const times: (number | null)[] = Array.from({ length: totalLaps }, () => null);
    const compounds: Compound[] = Array.from({ length: totalLaps }, () => 'UNKNOWN');
    for (const lap of laps) {
      if (lap.lap < 1 || lap.lap > totalLaps) continue;
      times[lap.lap - 1] = lap.timeSec;
      compounds[lap.lap - 1] = lap.compound;
    }
    lapTimes[row.driver] = times;
    lapCompounds[row.driver] = compounds;
    const pitLaps = debrief.pitStops.filter((stop) => stop.driver === row.driver).flatMap((stop) => [stop.inLap, stop.inLap + 1]);
    excludedLaps[row.driver] = [...new Set([1, ...neutralLaps, ...pitLaps])].sort((a, b) => a - b);
  }

  const signedSec = (value: number): string => `${f.signed(value)} s`;
  const decisive = new Set(decisiveBattles(debrief.pitBattles).slice(0, 3));
  const battles = debrief.pitBattles.map((battle) => {
    const before = battle.firstWasAhead ? t.debrief.strategy.ahead(`${f.num(-battle.gapBeforeSec)} s`) : t.debrief.strategy.behind(`${f.num(battle.gapBeforeSec)} s`);
    const after = battle.gapAfterSec < 0 ? t.debrief.strategy.ahead(`${f.num(-battle.gapAfterSec)} s`) : t.debrief.strategy.behind(`${f.num(battle.gapAfterSec)} s`);
    return {
      battle,
      head: t.debrief.strategy.outcome[battle.outcome](name(battle.firstStopper), name(battle.secondStopper)),
      detail: t.debrief.strategy.battleDetail(battle.firstStopper, battle.firstInLap, battle.secondStopper, battle.secondInLap, before, after, signedSec(battle.firstStopperGainSec)),
      decisive: decisive.has(battle),
    };
  });

  const stopCounts = new Map<number, string[]>();
  for (const row of debrief.classification) stopCounts.set(row.pitStops, [...(stopCounts.get(row.pitStops) ?? []), row.driver]);
  const stopsNote = t.debrief.strategy.stopsNote([...stopCounts.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]).map(([stops, drivers]) => t.debrief.strategy.stopsGroup(drivers.length, stops)).join(', '));

  const switches = debrief.switchWindows.map((window, index) => {
    const valid = window.entries.filter((entry) => entry.netGainVsFieldSec !== null);
    const storyLines = valid.slice(0, 4).map((entry) => `${name(entry.driver)} ${signedSec(entry.netGainVsFieldSec ?? 0)} (${t.units.lap(entry.switchOutLap - 1)})`);
    return {
      index,
      window,
      title: t.debrief.switchWindow.title(t.tyres.family[window.fromFamily], t.tyres.family[window.toFamily], window.windowStartLap, window.windowEndLap),
      candidates: window.hasData ? whatIfCandidates(debrief.classification, window.entries) : [],
      storyLines,
    };
  });

  const missing = debrief.telemetry?.missing ?? [];
  const byReason = new Map<TelemetryGap['reason']['code'], string[]>();
  for (const gap of missing) byReason.set(gap.reason.code, [...(byReason.get(gap.reason.code) ?? []), gap.driver]);
  const missingTelemetry = missing.length === 0 ? '' : `${t.debrief.duel.missingTitle}: ${[...byReason.entries()].map(([code, drivers]) => `${t.debrief.duel.missingReason[code]} (${drivers.join(', ')})`).join('; ')}.`;

  const gapText = (row: ClassificationRow): string => {
    if (row.finalPosition === 1 && row.status !== 'DNF') return t.debrief.classification.winner;
    if (row.gapToWinnerSec !== null) return `+${f.num(row.gapToWinnerSec)} s`;
    if (row.timingGlitch) return '—';
    // No completed lap: out on lap 1 or did not start — the feed does not tell them apart.
    if (row.status === 'DNF' && row.lapsCompleted === 0) return t.debrief.classification.noLap;
    if (row.status === 'DNF') return t.debrief.classification.retired;
    const lapsDown = winner.lapsCompleted - row.lapsCompleted;
    return t.debrief.classification.lapped(Math.max(1, lapsDown));
  };

  return {
    totalLaps,
    winner,
    title: `${eventName(locale, debrief.meta.eventName).full} ${debrief.meta.year}`,
    fullName: eventName(locale, debrief.meta.eventName).full,
    subtitle: t.debrief.subtitle(circuitName(locale, debrief.meta.circuitName), f.date(debrief.meta.dateIso), totalLaps),
    neutral,
    insights: insightsOf(debrief).map((insight) => writeInsight(insight, name)),
    chips,
    names,
    dryPhase: longestDryPhase(debrief.phases),
    lapTimes,
    lapCompounds,
    excludedLaps,
    battles,
    stopsNote,
    switches,
    finishers: leadLapFinishers(debrief.classification).map((row) => ({ driver: row.driver, finishSessionTimeSec: row.finishSessionTimeSec })),
    missingTelemetry,
    gapText,
  };
}

export const storyText = (insights: readonly RichText[], count = 6): string[] => insights.slice(0, count).map(plainText);
