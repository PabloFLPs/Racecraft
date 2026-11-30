// Use case: turn one race's official timing sheets (no telemetry, no compounds, no race-control feed)
// into the Debrief the experiment pages read (ADR 0016). F1-only blocks are empty or null; the
// timing-only analyses go in `timingOnly`. Pure: the clock and every input are parameters.

import type { RaceConditions } from '../core/weather/race-conditions.ts';
import { sectorAnalysis } from '../core/race/sectors.ts';
import {
  estimateSlowLaps,
  lapChartFromCrossings,
  slowLapSet,
  stintBestLapTimes,
  stintPaceDrop,
  timingStints,
  type Series,
  type TimingSession,
} from '../core/race/timing.ts';
import { DEBRIEF_SCHEMA_VERSION, type ClassificationRow, type Debrief, type Driver, type PitStop, type SeriesNote, type Stint } from '../core/race/types.ts';
import { DebriefError } from './build-debrief.ts';
import type { QualifyingRow } from '../core/race/qualifying.ts';

export interface TimingEntry {
  /** The car's code everywhere in the dataset (Stock Car: the car number, "73"). */
  readonly code: string;
  /** As printed by the source ("ENZO ELIAS"); see `displayName`. */
  readonly name: string;
  readonly team: string | null;
}

export interface TimingResultRow {
  readonly code: string;
  /** null for a car listed as not classified. */
  readonly position: number | null;
  readonly laps: number | null;
  readonly totalTimeSec: number | null;
  readonly pitStops: number | null;
  readonly classified: boolean;
  /** Excluded from the results (printed "DQ"); listed after the not-classified cars. */
  readonly disqualified?: boolean;
}

export interface TimingRaceInput {
  readonly series: Exclude<Series, 'f1'>;
  readonly year: number;
  readonly round: number;
  readonly kind: 'sprint' | 'main';
  /** As the source names the event ("1ª Etapa Stock Car Pro Series"). */
  readonly eventName: string;
  readonly circuitName: string;
  readonly dateIso: string;
  readonly source: string;
  readonly entries: readonly TimingEntry[];
  readonly results: readonly TimingResultRow[];
  readonly session: TimingSession;
  readonly startOrder: readonly string[] | null;
  readonly notes: readonly SeriesNote[];
  readonly lapCountMismatches: readonly { readonly driver: string; readonly lapSheet: number; readonly results: number | null }[];
  /**
   * Teams in the order their colours are given (TEAM_PALETTE). Pass one order for every race of a round
   * so a team keeps its colour on both pages; absent = the order of this race's classification.
   */
  readonly teamOrder?: readonly string[];
  /** The stewards' notes as printed (Chronon results sheet), one per note. */
  readonly stewardsNotes: readonly string[];
  /** The final qualifying classification, when published; null otherwise. */
  readonly qualifying?: readonly QualifyingRow[] | null;
  /** Weather and track temperature over the race, when any could be had (ADR 0025 addendum). */
  readonly conditions?: RaceConditions | null;
}

/**
 * Identity colours for charts, one per team in the order of the team's best finish; teammates share
 * it (the second is drawn dashed). Arbitrary hues, not liveries. Checked with the dataviz palette
 * validator on both chart surfaces (#ffffff, #242a31): lightness band, chroma, CVD ΔE ≥ 8.4, contrast
 * ≥ 3:1. A ninth team onwards gets the neutral grey: hues are never generated or cycled, and every
 * chart labels its lines with the car number, so colour never carries identity alone.
 */
export const TEAM_PALETTE = ['3987e5', 'd95926', '199e70', 'c98500', 'd55181', '0ca30c', '9085e9', 'e66767'] as const;
export const NEUTRAL_COLOR = '8a9099';

/** "GAETANO DI MAURO" → "Gaetano Di Mauro". Case only: accents the source leaves out stay out. */
export function displayName(printed: string): string {
  return printed
    .trim()
    .toLocaleLowerCase('pt-BR')
    .replace(/(^|[\s\-'/])(\p{L})/gu, (_match, before: string, letter: string) => `${before}${letter.toLocaleUpperCase('pt-BR')}`);
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

function classificationOf(input: TimingRaceInput, positions: Readonly<Record<string, readonly (number | null)[]>>, crossings: ReadonlyMap<string, number | null>): ClassificationRow[] {
  const classified = input.results.filter((row) => row.classified && row.position !== null).sort((a, b) => (a.position as number) - (b.position as number));
  const winner = classified[0];
  if (winner === undefined) throw new DebriefError('No classified car in the results');
  if (winner.laps === null || winner.totalTimeSec === null) throw new DebriefError(`Winner ${winner.code} without laps or total time`);
  const winnerLaps = winner.laps;
  const winnerTime = winner.totalTimeSec;
  // Not classified first, then disqualified, each in the order the sheet prints them.
  const notClassified = [...input.results.filter((row) => !row.classified && row.disqualified !== true), ...input.results.filter((row) => !row.classified && row.disqualified === true)];
  const start = new Map((input.startOrder ?? []).map((code, index) => [code, index + 1]));
  return [...classified, ...notClassified].map((row, index) => {
    const laps = row.laps ?? 0;
    const lapsDown = winnerLaps - laps;
    const startPosition = start.get(row.code);
    return {
      driver: row.code,
      finalPosition: row.classified ? (row.position as number) : index + 1,
      lapsCompleted: laps,
      finishSessionTimeSec: crossings.get(row.code) ?? null,
      status: row.disqualified === true ? 'DQ' : !row.classified ? 'NC' : lapsDown === 0 ? 'Finished' : `+${lapsDown} Lap${lapsDown > 1 ? 's' : ''}`,
      positionAfterLap1: positions[row.code]?.[0] ?? null,
      positionsGained: row.classified && startPosition !== undefined ? startPosition - (row.position as number) : null,
      gapToWinnerSec: row.classified && lapsDown === 0 && row.totalTimeSec !== null ? round3(row.totalTimeSec - winnerTime) : null,
      pitStops: row.pitStops ?? 0,
      postRacePenaltySec: 0,
      timingGlitch: false,
    };
  });
}

function driversOf(input: TimingRaceInput, order: readonly string[]): Driver[] {
  const teamColor = new Map<string, string>();
  const teams = input.teamOrder ?? order.flatMap((code) => input.entries.find((entry) => entry.code === code)?.team ?? []);
  for (const team of teams) {
    if (teamColor.has(team)) continue;
    teamColor.set(team, TEAM_PALETTE[teamColor.size] ?? NEUTRAL_COLOR);
  }
  const rank = new Map(order.map((code, index) => [code, index]));
  return [...input.entries]
    .sort((a, b) => (rank.get(a.code) ?? Infinity) - (rank.get(b.code) ?? Infinity) || a.code.localeCompare(b.code))
    .map((entry) => {
      const [first = '', ...rest] = displayName(entry.name).split(' ');
      return {
        code: entry.code,
        number: entry.code,
        firstName: first,
        lastName: rest.join(' ') || first,
        team: entry.team ?? '',
        teamColor: entry.team === null ? NEUTRAL_COLOR : (teamColor.get(entry.team) ?? NEUTRAL_COLOR),
      };
    });
}

/** `generatedAt` is injected so the same inputs always produce the same dataset. */
export function buildTimingDebrief(input: TimingRaceInput, generatedAt: Date): Debrief {
  const { session } = input;
  if (session.laps.length === 0) throw new DebriefError('Timing sheet has no laps');
  const leaderLaps = Math.max(...input.results.filter((row) => row.classified).map((row) => row.laps ?? 0));
  if (!(leaderLaps > 0)) throw new DebriefError('No classified car completed a lap');
  const chart = lapChartFromCrossings(session, leaderLaps);
  const positions = chart?.positions ?? {};
  const lastCrossing = new Map<string, number | null>();
  for (const lap of [...session.laps].sort((a, b) => a.lap - b.lap)) lastCrossing.set(lap.driver, lap.crossingSec ?? null);
  const classification = classificationOf(input, positions, lastCrossing);
  const drivers = driversOf(input, classification.map((row) => row.driver));

  const codes = classification.map((row) => row.driver);
  const lapTimes: Debrief['lapTimes'] = Object.fromEntries(codes.map((code) => [code, session.laps
    .filter((lap) => lap.driver === code)
    .sort((a, b) => a.lap - b.lap)
    .map((lap) => ({ lap: lap.lap, timeSec: lap.timeSec, compound: 'UNKNOWN' as const }))]));
  const stintRanges = timingStints(session);
  const stints: Record<string, Stint[]> = Object.fromEntries(codes.map((code) => [code, (stintRanges[code] ?? []).map((stint) => ({ ...stint, compound: 'UNKNOWN' as const, startTyreLife: null }))]));
  const pitStops: PitStop[] = session.laps
    .filter((lap) => lap.pit)
    .sort((a, b) => a.lap - b.lap || a.driver.localeCompare(b.driver))
    .map((lap) => ({ driver: lap.driver, inLap: lap.lap, fromCompound: 'UNKNOWN', toCompound: 'UNKNOWN', pitLaneSec: null, deltaToMedianSec: null, underNeutralisation: null, anomaly: null }));
  const timed = session.laps.filter((lap) => lap.timeSec !== null && lap.timeSec > 0 && !lap.pit).sort((a, b) => (a.timeSec as number) - (b.timeSec as number) || a.lap - b.lap || a.driver.localeCompare(b.driver));
  const fastest = timed[0];
  const slowLaps = estimateSlowLaps(session);

  return {
    schemaVersion: DEBRIEF_SCHEMA_VERSION,
    series: input.series,
    meta: {
      year: input.year,
      eventName: input.eventName,
      circuitName: input.circuitName,
      dateIso: input.dateIso,
      totalLaps: leaderLaps,
      pitLossSec: null,
      pitLossUnderScSec: null,
      pitLossUnderVscSec: null,
      generatedAtIso: generatedAt.toISOString(),
      source: input.source,
    },
    drivers,
    classification,
    positionsByLap: positions,
    lapTimes,
    gapsToLeader: chart?.gapsToLeader ?? {},
    phases: [],
    rainByLap: [],
    switchWindows: [],
    stints,
    pitStops,
    pitBattles: [],
    neutralisedLaps: [],
    dryPace: [],
    fastestLap: fastest === undefined ? null : { driver: fastest.driver, lap: fastest.lap, timeSec: fastest.timeSec as number, compound: 'UNKNOWN' },
    topSpeed: null,
    penalties: [],
    telemetry: null,
    corners: [],
    setupFingerprint: null,
    qualifying: input.qualifying ?? null,
    tyreWear: null,
    weather: null,
    raceControl: [],
    compoundPace: null,
    sectors: sectorAnalysis({ laps: session.laps.map((lap) => ({ driver: lap.driver, timeSec: lap.timeSec, deleted: false, sectorsSec: lap.sectorsSec ?? [null, null, null] })) }),
    timingOnly: {
      slowLaps,
      stintPace: stintPaceDrop(session, slowLapSet(slowLaps)),
      stintBestLaps: stintBestLapTimes(session),
      notes: input.notes,
      race: { round: input.round, kind: input.kind },
      ...(input.conditions === undefined || input.conditions === null ? {} : { conditions: input.conditions }),
      startOrder: input.startOrder,
      lapCountMismatches: input.lapCountMismatches,
      stewardsNotes: input.stewardsNotes,
    },
  };
}
