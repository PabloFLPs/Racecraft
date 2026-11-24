// Pure analysis functions. Every number shown on the page is produced here,
// so this file is the one to read (and test) when a figure looks wrong.

import type {
  ClassificationRow,
  Compound,
  Neutralisation,
  Lap,
  PaceRankingRow,
  Phase,
  RaceSession,
  SwitchEntry,
  SwitchLapGroup,
  SwitchWindow,
  DriverLapTrace,
  StintLapTrace,
  TelemetryGap,
  TelemetrySet,
  TelemetrySample,
  TrackPath,
  TyreFamily,
} from './types.ts';
import { neutralisationOf } from './track-status.ts';

// ---------- helpers ----------

export function tyreFamilyOf(compound: Compound): TyreFamily {
  switch (compound) {
    case 'SOFT':
    case 'MEDIUM':
    case 'HARD':
      return 'slick';
    case 'INTERMEDIATE':
      return 'inter';
    case 'WET':
      return 'wet';
    case 'UNKNOWN':
      return 'unknown';
  }
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

function groupByDriver(laps: readonly Lap[]): Map<string, Lap[]> {
  const byDriver = new Map<string, Lap[]>();
  for (const lap of laps) {
    const list = byDriver.get(lap.driver) ?? [];
    list.push(lap);
    byDriver.set(lap.driver, list);
  }
  for (const list of byDriver.values()) list.sort((a, b) => a.lap - b.lap);
  return byDriver;
}

/** First lap of each stint is an out-lap; the lap before a new stint is an in-lap. */
function isPitAffected(lap: Lap, driverLaps: readonly Lap[]): boolean {
  if (lap.pitInSec !== null || lap.pitOutSec !== null) return true;
  const previous = driverLaps.find((candidate) => candidate.lap === lap.lap - 1);
  const next = driverLaps.find((candidate) => candidate.lap === lap.lap + 1);
  if (previous !== undefined && previous.stint !== lap.stint) return true; // out-lap
  if (next !== undefined && next.stint !== lap.stint) return true; // in-lap
  return false;
}

export function isGreenFlag(lap: Lap): boolean {
  return lap.trackStatus === '1';
}

// ---------- classification ----------

export function classify(session: RaceSession): ClassificationRow[] {
  const byDriver = groupByDriver(session.laps);
  const summaries = [...byDriver.entries()].map(([driver, laps]) => {
    // A lap without a time (retirement in the pits / on track) was started, not completed.
    const timed = laps.filter((lap) => lap.timeSec !== null);
    const last = timed[timed.length - 1] ?? laps[0]!;
    let pitStops = 0;
    for (let index = 1; index < laps.length; index++) {
      const changedStint = laps[index]!.stint !== laps[index - 1]!.stint;
      // Tyres changed under a red flag (cars stopped in the pit lane) are not pit stops.
      if (changedStint && neutralisationOf(laps[index - 1]!.trackStatus) !== 'RED') pitStops += 1;
    }
    return {
      driver,
      lapsCompleted: timed.length === 0 ? 0 : last.lap,
      lastPosition: last.position ?? Number.POSITIVE_INFINITY,
      lastSessionTime: timed.length === 0 ? null : last.sessionTimeEndSec,
      positionAfterLap1: laps.find((lap) => lap.lap === 1)?.position ?? null,
      pitStops,
    };
  });
  summaries.sort((a, b) => b.lapsCompleted - a.lapsCompleted || a.lastPosition - b.lastPosition);

  const winner = summaries[0];
  if (winner === undefined) return [];
  const winnerFinish = winner.lastSessionTime;

  return summaries.map((summary, index) => {
    const finalPosition = index + 1;
    const lapsDown = winner.lapsCompleted - summary.lapsCompleted;
    // A lapped car crosses the line after the winner; a retired car's last lap ends before.
    // A car with no timed lap at all (out on lap 1) is retired too, never "+N laps".
    const retired =
      lapsDown > 0 && (summary.lastSessionTime === null || (winnerFinish !== null && summary.lastSessionTime < winnerFinish));
    const status = retired ? 'DNF' : lapsDown === 0 ? 'Finished' : `+${lapsDown} Lap${lapsDown > 1 ? 's' : ''}`;
    const gapToWinnerSec =
      lapsDown === 0 && winnerFinish !== null && summary.lastSessionTime !== null
        ? summary.lastSessionTime - winnerFinish
        : null;
    return {
      driver: summary.driver,
      finalPosition,
      lapsCompleted: summary.lapsCompleted,
      finishSessionTimeSec: summary.lastSessionTime,
      status,
      positionAfterLap1: summary.positionAfterLap1,
      positionsGained: summary.positionAfterLap1 === null || retired ? null : summary.positionAfterLap1 - finalPosition,
      gapToWinnerSec,
      pitStops: summary.pitStops,
      postRacePenaltySec: 0,
      timingGlitch: false,
    };
  });
}

/**
 * The order comes from the timing positions; the gap from each car's crossing time. When a finisher's
 * gap exceeds the gap of a car classified behind it by more than 1 s, that crossing time is wrong in the
 * feed (Leclerc, Bahrain 2026: P4 at +26.8 s, P5 at +8.7 s): the gap is withheld and flagged.
 */
export function flagTimingGlitches(rows: readonly ClassificationRow[]): ClassificationRow[] {
  return rows.map((row, index) => {
    const behind = rows.slice(index + 1).filter((other) => other.gapToWinnerSec !== null);
    const glitch = row.gapToWinnerSec !== null && behind.some((other) => (row.gapToWinnerSec as number) - (other.gapToWinnerSec as number) > 1);
    return glitch ? { ...row, gapToWinnerSec: null, timingGlitch: true } : row;
  });
}

/**
 * Add unserved time penalties to the lead-lap finishers' race times and re-rank them (the official
 * result does the same). Lapped cars and retirements keep their places: a few seconds cannot move a
 * car across a lap in this data. Gaps and places gained follow the new order.
 */
export function applyPostRacePenalties(rows: readonly ClassificationRow[], owedSec: ReadonlyMap<string, number>): ClassificationRow[] {
  const winnerTime = rows[0]?.finishSessionTimeSec ?? null;
  const leadLap = rows.filter((row) => row.status === 'Finished' && row.finishSessionTimeSec !== null);
  const rest = rows.filter((row) => !leadLap.includes(row));
  if (winnerTime === null || leadLap.every((row) => (owedSec.get(row.driver) ?? 0) === 0)) return rows.map((row) => ({ ...row, postRacePenaltySec: owedSec.get(row.driver) ?? 0 }));
  const adjusted = leadLap
    .map((row) => ({ row, owed: owedSec.get(row.driver) ?? 0, time: (row.finishSessionTimeSec as number) + (owedSec.get(row.driver) ?? 0) }))
    .sort((a, b) => a.time - b.time);
  const fastest = adjusted[0]?.time ?? winnerTime;
  return [
    ...adjusted.map(({ row, owed, time }, index) => ({
      ...row,
      finalPosition: index + 1,
      gapToWinnerSec: time - fastest,
      positionsGained: row.positionAfterLap1 === null ? null : row.positionAfterLap1 - (index + 1),
      postRacePenaltySec: owed,
    })),
    ...rest.map((row) => ({ ...row, postRacePenaltySec: owedSec.get(row.driver) ?? 0 })),
  ];
}

// ---------- per-lap series ----------

export function positionsByLap(session: RaceSession, totalLaps: number): Record<string, (number | null)[]> {
  const result: Record<string, (number | null)[]> = {};
  for (const [driver, laps] of groupByDriver(session.laps)) {
    const series: (number | null)[] = Array.from({ length: totalLaps }, () => null);
    for (const lap of laps) if (lap.lap >= 1 && lap.lap <= totalLaps) series[lap.lap - 1] = lap.position;
    result[driver] = series;
  }
  return result;
}

export function gapsToLeader(session: RaceSession, winner: string, totalLaps: number): Record<string, (number | null)[]> {
  const byDriver = groupByDriver(session.laps);
  const winnerLaps = byDriver.get(winner) ?? [];
  const winnerTimeAtLap = new Map(winnerLaps.map((lap) => [lap.lap, lap.sessionTimeEndSec]));
  const result: Record<string, (number | null)[]> = {};
  for (const [driver, laps] of byDriver) {
    const series: (number | null)[] = Array.from({ length: totalLaps }, () => null);
    for (const lap of laps) {
      const reference = winnerTimeAtLap.get(lap.lap);
      if (reference === undefined || reference === null || lap.sessionTimeEndSec === null) continue;
      if (lap.lap >= 1 && lap.lap <= totalLaps) series[lap.lap - 1] = lap.sessionTimeEndSec - reference;
    }
    result[driver] = series;
  }
  return result;
}

/**
 * Gap to the virtual leader: each car's crossing time minus the first crossing of that lap by anyone.
 * Unlike gaps to the eventual winner, nobody is the reference by definition (so nobody scores a fake zero).
 */
export function gapsToVirtualLeader(session: RaceSession, totalLaps: number): Record<string, (number | null)[]> {
  const firstCrossing: (number | null)[] = Array.from({ length: totalLaps }, () => null);
  for (const lap of session.laps) {
    if (lap.sessionTimeEndSec === null || lap.lap < 1 || lap.lap > totalLaps) continue;
    const current = firstCrossing[lap.lap - 1];
    if (current === null || current === undefined || lap.sessionTimeEndSec < current) firstCrossing[lap.lap - 1] = lap.sessionTimeEndSec;
  }
  const result: Record<string, (number | null)[]> = {};
  for (const [driver, laps] of groupByDriver(session.laps)) {
    const series: (number | null)[] = Array.from({ length: totalLaps }, () => null);
    for (const lap of laps) {
      const reference = firstCrossing[lap.lap - 1];
      if (lap.sessionTimeEndSec !== null && reference !== null && reference !== undefined) series[lap.lap - 1] = lap.sessionTimeEndSec - reference;
    }
    result[driver] = series;
  }
  return result;
}

export function rainByLap(session: RaceSession, totalLaps: number): (boolean | null)[] {
  const result: (boolean | null)[] = Array.from({ length: totalLaps }, () => null);
  for (let lapNumber = 1; lapNumber <= totalLaps; lapNumber++) {
    const flags = session.laps.filter((lap) => lap.lap === lapNumber && lap.rainfall !== null).map((lap) => lap.rainfall);
    if (flags.length > 0) result[lapNumber - 1] = flags.filter(Boolean).length > flags.length / 2;
  }
  return result;
}

// ---------- weather phases & tyre calls ----------

/** Majority tyre family per lap, collapsed into contiguous phases. Short blips (< 3 laps) are merged. */
export function detectPhases(session: RaceSession, totalLaps: number): Phase[] {
  const familyPerLap: TyreFamily[] = [];
  for (let lapNumber = 1; lapNumber <= totalLaps; lapNumber++) {
    const counts = new Map<TyreFamily, number>();
    for (const lap of session.laps) {
      if (lap.lap !== lapNumber) continue;
      const family = tyreFamilyOf(lap.compound);
      // Treat inter and wet as one "wet-weather" family for phase detection.
      const key: TyreFamily = family === 'wet' ? 'inter' : family;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const majority = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    familyPerLap.push(majority?.[0] ?? 'unknown');
  }

  const phases: Phase[] = [];
  familyPerLap.forEach((family, index) => {
    const lapNumber = index + 1;
    const current = phases[phases.length - 1];
    if (current !== undefined && current.family === family) phases[phases.length - 1] = { ...current, toLap: lapNumber };
    else phases.push({ fromLap: lapNumber, toLap: lapNumber, family });
  });

  // Merge blips shorter than 3 laps into the previous phase.
  const merged: Phase[] = [];
  for (const phase of phases) {
    const previous = merged[merged.length - 1];
    if (previous !== undefined && phase.toLap - phase.fromLap + 1 < 3) merged[merged.length - 1] = { ...previous, toLap: phase.toLap };
    else if (previous !== undefined && previous.family === phase.family) merged[merged.length - 1] = { ...previous, toLap: phase.toLap };
    else merged.push(phase);
  }
  return merged;
}

function familyMatches(lap: Lap, family: TyreFamily): boolean {
  const lapFamily = tyreFamilyOf(lap.compound);
  if (family === 'inter') return lapFamily === 'inter' || lapFamily === 'wet';
  return lapFamily === family;
}

/** First out-lap on `next.family` after the driver ran `previous.family` during the previous phase. */
function findSwitchOutLap(laps: readonly Lap[], previous: Phase, next: Phase, windowLaps: number): number | null {
  const earliest = Math.max(previous.fromLap, next.fromLap - windowLaps);
  let wasOnOld = false;
  for (const lap of laps) {
    if (lap.lap < earliest - 1) continue;
    if (lap.lap > next.toLap) break;
    if (familyMatches(lap, previous.family)) wasOnOld = true;
    else if (wasOnOld && familyMatches(lap, next.family)) return lap.lap;
  }
  return null;
}

/**
 * Who read the change of conditions best? For each driver we take the change in gap to the virtual
 * leader from the lap before the first switch in the field to the lap after the last one, subtract what the
 * driver's pace trend over the previous 5 laps predicted, and compare with the field median.
 * The result still mixes the call, the stop, the out-lap and traffic — so pit-lane and out-lap deltas are
 * reported separately to show where the time went.
 */
export function analyseSwitchWindow(
  session: RaceSession,
  previous: Phase,
  next: Phase,
  gaps: Readonly<Record<string, readonly (number | null)[]>>,
  positions: Readonly<Record<string, readonly (number | null)[]>>,
  windowLaps = 6,
): SwitchWindow | null {
  const switches: { driver: string; switchOutLap: number }[] = [];
  for (const [driver, laps] of groupByDriver(session.laps)) {
    const switchOutLap = findSwitchOutLap(laps, previous, next, windowLaps);
    if (switchOutLap !== null) switches.push({ driver, switchOutLap });
  }
  if (switches.length === 0) return null;
  const outLaps = switches.map((entry) => entry.switchOutLap);
  const windowStartLap = Math.max(1, Math.min(...outLaps) - 2); // lap before the first in-lap
  const windowEndLap = Math.max(...outLaps) + 1;

  const byDriver = groupByDriver(session.laps);
  const trendLaps = 5;
  // Gaps relative to the field's median gap on each lap, not to the lap leader: the leader's own pace
  // trend is then measured (with the leader as reference it is 0 by construction), and one slow lap
  // by the leader no longer shifts everyone's trend (ROADMAP 5.A).
  const lapCount = Math.max(0, ...Object.values(gaps).map((series) => series.length));
  const fieldMedian = Array.from({ length: lapCount }, (_, index) => median(Object.values(gaps).flatMap((series) => {
    const value = series[index];
    return value === null || value === undefined ? [] : [value];
  })));
  const relativeGap = (series: readonly (number | null)[] | undefined, lap: number): number | null => {
    const value = series?.[lap - 1] ?? null;
    const reference = fieldMedian[lap - 1] ?? null;
    return value === null || reference === null ? null : value - reference;
  };
  const valueAt = (series: readonly (number | null)[] | undefined, lap: number): number | null => series?.[lap - 1] ?? null;

  const raw = switches.map(({ driver, switchOutLap }) => {
    const laps = byDriver.get(driver) ?? [];
    const inLap = laps.find((lap) => lap.lap === switchOutLap - 1);
    const outLap = laps.find((lap) => lap.lap === switchOutLap);
    const pitLaneSec =
      inLap?.pitInSec != null && outLap?.pitOutSec != null && outLap.pitOutSec > inLap.pitInSec ? outLap.pitOutSec - inLap.pitInSec : null;

    const gapBefore = relativeGap(gaps[driver], windowStartLap);
    const gapAfter = relativeGap(gaps[driver], windowEndLap);
    const gapChangeSec = gapBefore === null || gapAfter === null ? null : gapAfter - gapBefore;
    // Pace trend: median lap-to-lap gap change over the laps before the window. The median keeps an
    // earlier pit stop (one big jump) from polluting the trend.
    const perLapDeltas: number[] = [];
    for (let lapNumber = windowStartLap - trendLaps + 1; lapNumber <= windowStartLap; lapNumber++) {
      const current = relativeGap(gaps[driver], lapNumber);
      const previousGap = relativeGap(gaps[driver], lapNumber - 1);
      if (current !== null && previousGap !== null && lapNumber > 1) perLapDeltas.push(current - previousGap);
    }
    const trendPerLap = perLapDeltas.length >= 3 ? median(perLapDeltas) : null;
    const expectedGapChangeSec = trendPerLap === null ? null : trendPerLap * (windowEndLap - windowStartLap);
    return {
      driver,
      switchOutLap,
      positionBefore: valueAt(positions[driver], windowStartLap),
      positionAfter: valueAt(positions[driver], windowEndLap),
      gapChangeSec,
      expectedGapChangeSec,
      pitLaneSec,
      outLapSec: outLap?.timeSec ?? null,
    };
  });

  const nonNull = (values: readonly (number | null)[]): number[] => values.filter((value): value is number => value !== null);
  const surprise = (entry: (typeof raw)[number]): number | null =>
    entry.gapChangeSec === null || entry.expectedGapChangeSec === null ? null : entry.gapChangeSec - entry.expectedGapChangeSec;
  const medianSurprise = median(nonNull(raw.map(surprise)));
  const medianPitLane = median(nonNull(raw.map((entry) => entry.pitLaneSec)));
  const medianOutLap = median(nonNull(raw.map((entry) => entry.outLapSec)));

  const entries: SwitchEntry[] = raw.map(({ outLapSec, ...entry }) => {
    const ownSurprise = surprise({ outLapSec, ...entry });
    return {
      ...entry,
      netGainVsFieldSec: ownSurprise === null || medianSurprise === null ? null : medianSurprise - ownSurprise,
      pitLaneDeltaSec: entry.pitLaneSec === null || medianPitLane === null ? null : entry.pitLaneSec - medianPitLane,
      outLapDeltaSec: outLapSec === null || medianOutLap === null ? null : outLapSec - medianOutLap,
    };
  });
  entries.sort((a, b) => (b.netGainVsFieldSec ?? Number.NEGATIVE_INFINITY) - (a.netGainVsFieldSec ?? Number.NEGATIVE_INFINITY));

  const groups = new Map<number, SwitchEntry[]>();
  for (const entry of entries) {
    if (entry.netGainVsFieldSec === null) continue;
    groups.set(entry.switchOutLap, [...(groups.get(entry.switchOutLap) ?? []), entry]);
  }
  const bySwitchLap: SwitchLapGroup[] = [...groups.entries()]
    .map(([switchOutLap, members]) => ({
      switchOutLap,
      drivers: members.map((member) => member.driver),
      meanNetGainSec: members.reduce((sum, member) => sum + (member.netGainVsFieldSec as number), 0) / members.length,
    }))
    .sort((a, b) => a.switchOutLap - b.switchOutLap);

  // Any neutralisation from the trend laps to the end of the window distorts gaps (the field bunches up).
  let neutralised: Neutralisation | null = null;
  for (const lap of session.laps) {
    if (lap.lap < windowStartLap - trendLaps || lap.lap > windowEndLap) continue;
    const kind = neutralisationOf(lap.trackStatus);
    if (kind === 'RED' || (kind !== null && neutralised === null) || (kind === 'SC' && neutralised === 'VSC')) neutralised = kind;
  }
  const hasData = entries.some((entry) => entry.netGainVsFieldSec !== null);
  return { fromFamily: previous.family, toFamily: next.family, windowStartLap, windowEndLap, entries, bySwitchLap, neutralised, hasData };
}

// ---------- pace ----------

export function dryPaceRanking(session: RaceSession, dryPhase: Phase, finishers: ReadonlySet<string>): PaceRankingRow[] {
  const rows: Omit<PaceRankingRow, 'deltaToBestSec'>[] = [];
  for (const [driver, laps] of groupByDriver(session.laps)) {
    if (!finishers.has(driver)) continue;
    const candidates = laps.filter(
      (lap) =>
        lap.lap >= Math.max(2, dryPhase.fromLap) && // lap 1 (standing start, bunched field) is never representative
        lap.lap <= dryPhase.toLap &&
        lap.timeSec !== null &&
        !lap.deleted &&
        isGreenFlag(lap) &&
        tyreFamilyOf(lap.compound) === 'slick' &&
        !isPitAffected(lap, laps),
    );
    const times = candidates.map((lap) => lap.timeSec as number);
    const driverMedian = median(times);
    if (driverMedian === null) continue;
    // Drop laps slower than 107% of the driver's own median (traffic, mistakes, drying spots).
    const clean = times.filter((time) => time <= driverMedian * 1.07);
    const cleanMedian = median(clean);
    if (cleanMedian === null || clean.length < 5) continue;
    rows.push({ driver, medianLapSec: cleanMedian, cleanLaps: clean.length });
  }
  rows.sort((a, b) => a.medianLapSec - b.medianLapSec);
  const best = rows[0]?.medianLapSec ?? 0;
  return rows.map((row) => ({ ...row, deltaToBestSec: row.medianLapSec - best }));
}

export function fastestLap(session: RaceSession): { driver: string; lap: number; timeSec: number; compound: Compound } | null {
  let best: Lap | null = null;
  for (const lap of session.laps) {
    if (lap.timeSec === null || lap.deleted) continue;
    if (best === null || (best.timeSec !== null && lap.timeSec < best.timeSec)) best = lap;
  }
  return best === null || best.timeSec === null
    ? null
    : { driver: best.driver, lap: best.lap, timeSec: best.timeSec, compound: best.compound };
}

/** Highest speed-trap reading; every driver who reached it is named (ties are common: whole km/h). */
export function topSpeed(session: RaceSession): { drivers: string[]; speedKmh: number } | null {
  let speedKmh: number | null = null;
  for (const lap of session.laps) if (lap.topSpeedKmh !== null && (speedKmh === null || lap.topSpeedKmh > speedKmh)) speedKmh = lap.topSpeedKmh;
  if (speedKmh === null) return null;
  const drivers = [...new Set(session.laps.filter((lap) => lap.topSpeedKmh === speedKmh).map((lap) => lap.driver))].sort();
  return { drivers, speedKmh };
}

export { penalties } from './penalties.ts';

// ---------- telemetry ----------

function interpolateAt(samples: readonly TelemetrySample[], distanceM: number, pick: (sample: TelemetrySample) => number): number {
  const index = samples.findIndex((sample) => sample.distanceM >= distanceM);
  if (index <= 0) return pick(samples[Math.max(0, index)] ?? samples[0]!);
  const before = samples[index - 1]!;
  const after = samples[index]!;
  const span = after.distanceM - before.distanceM;
  const ratio = span <= 0 ? 0 : (distanceM - before.distanceM) / span;
  return pick(before) + (pick(after) - pick(before)) * ratio;
}

/** Max deviation (fraction of lap time) between a driver's elapsed-time profile and the field median. */
const MAX_PROFILE_DEVIATION = 0.03;

function gridFor(laps: readonly LapTelemetryInput[], stepM: number): number[] {
  const maxDistance = Math.min(...laps.map((lap) => lap.samples[lap.samples.length - 1]!.distanceM));
  const grid: number[] = [];
  for (let distance = 0; distance <= maxDistance; distance += stepM) grid.push(distance);
  return grid;
}

function rejectWarpedLaps(laps: readonly LapTelemetryInput[], grid: readonly number[], reported: TelemetryGap[]): LapTelemetryInput[] {
  const profiles = laps.map((lap) => {
    const total = lap.samples[lap.samples.length - 1]!.timeSec;
    return grid.map((distance) => interpolateAt(lap.samples, distance, (sample) => sample.timeSec) / total);
  });
  const medianProfile = grid.map((_, i) => median(profiles.map((profile) => profile[i]!)) ?? 0);
  return laps.filter((lap, index) => {
    const deviation = Math.max(...profiles[index]!.map((value, i) => Math.abs(value - medianProfile[i]!)));
    if (deviation <= MAX_PROFILE_DEVIATION) return true;
    reported.push({ driver: lap.driver, reason: { code: 'warped-profile', deviationPct: Math.round(deviation * 1000) / 10 } });
    return false;
  });
}

export interface LapTelemetryInput {
  readonly driver: string;
  readonly lap: number;
  readonly lapTimeSec: number;
  readonly compound: Compound;
  readonly samples: readonly TelemetrySample[];
}

/**
 * Resample every driver's lap onto one grid (every stepM metres, up to the shortest lap's distance, so no
 * driver is extrapolated). Speed and elapsed time are interpolated; brake takes the next sample's state.
 * Laps with an implausible length are excluded and listed in `missing` with the reason.
 */
export function buildTelemetrySet(
  laps: readonly LapTelemetryInput[],
  defaultPair: readonly [string, string] | null,
  missing: readonly TelemetryGap[],
  stepM = 10,
): TelemetrySet | null {
  const reported = [...missing];
  const withSamples = laps.filter((lap) => lap.samples.length >= 2);
  // A broken distance channel (seen in Hungary 2026) would shrink the shared grid for everyone:
  // with 3+ laps, drop laps whose length is more than 3% away from the median and report them.
  const lengths = withSamples.map((lap) => lap.samples[lap.samples.length - 1]!.distanceM).sort((a, b) => a - b);
  const medianLength = lengths.length >= 3 ? median(lengths) : null;
  const usable = withSamples.filter((lap) => {
    const length = lap.samples[lap.samples.length - 1]!.distanceM;
    if (medianLength === null || Math.abs(length - medianLength) <= medianLength * 0.03) return true;
    reported.push({ driver: lap.driver, reason: { code: 'distance-mismatch', lengthM: Math.round(length), medianLengthM: Math.round(medianLength) } });
    return false;
  });
  if (usable.length === 0) return null;
  // A best lap slower than 107% of the fastest was set in other conditions (rain, damage): not comparable.
  const fastestTime = Math.min(...usable.map((lap) => lap.lapTimeSec));
  const comparable = usable.filter((lap) => {
    if (lap.lapTimeSec <= fastestTime * 1.07) return true;
    reported.push({ driver: lap.driver, reason: { code: 'slower-than-107', lapTimeSec: lap.lapTimeSec } });
    return false;
  });
  const firstGrid = gridFor(comparable, stepM);
  // Second gate: the share of lap time elapsed at each point is almost identical for every driver
  // (≤ 1.7% apart in every healthy 2026 race). A warped distance channel shifts it by 7–14% (Hungary 2026).
  const consistent = comparable.length >= 3 ? rejectWarpedLaps(comparable, firstGrid, reported) : comparable;
  if (consistent.length < 2) {
    return { stepM, distanceM: [], defaultPair: null, drivers: {}, path: null, missing: reported, stintLaps: {}, unreliable: true };
  }
  const maxDistance = Math.min(...consistent.map((lap) => lap.samples[lap.samples.length - 1]!.distanceM));
  const distanceM: number[] = [];
  for (let distance = 0; distance <= maxDistance; distance += stepM) distanceM.push(distance);
  const drivers: Record<string, DriverLapTrace> = {};
  for (const lap of consistent) drivers[lap.driver] = resampleLap(lap, distanceM);
  const pair = defaultPair !== null && drivers[defaultPair[0]] !== undefined && drivers[defaultPair[1]] !== undefined ? defaultPair : null;
  return { stepM, distanceM, defaultPair: pair, drivers, path: sharedPath(consistent, distanceM), missing: reported, stintLaps: {}, unreliable: false };
}

/** One lap on the set's grid: speed and elapsed time interpolated, brake from the next sample. */
export function resampleLap(lap: LapTelemetryInput, distanceM: readonly number[]): DriverLapTrace {
  const nearestBrake = (distance: number): boolean => {
    const index = lap.samples.findIndex((sample) => sample.distanceM >= distance);
    return lap.samples[Math.max(0, index)]?.brake ?? false;
  };
  return {
    lap: lap.lap,
    lapTimeSec: lap.lapTimeSec,
    compound: lap.compound,
    speedKmh: distanceM.map((distance) => Math.round(interpolateAt(lap.samples, distance, (sample) => sample.speedKmh))),
    brake: distanceM.map((distance) => (nearestBrake(distance) ? '1' : '0')).join(''),
    timeSec: distanceM.map((distance) => Math.round(interpolateAt(lap.samples, distance, (sample) => sample.timeSec) * 1000) / 1000),
  };
}

/**
 * Each stint's fastest representative lap for the "duel on any lap" picker (ROADMAP 2.2, Pablo: best
 * lap per stint): timed, not deleted, not lap 1, green flag, not an in- or out-lap. The driver's
 * overall best lap (already in the telemetry set) is left out. Sorted by lap.
 */
export function stintBestLaps(session: RaceSession, driver: string, excludeLap: number | null): Lap[] {
  const own = groupByDriver(session.laps).get(driver) ?? [];
  const best = new Map<number, Lap>();
  for (const lap of own) {
    if (lap.timeSec === null || lap.deleted || lap.lap <= 1 || !isGreenFlag(lap) || isPitAffected(lap, own)) continue;
    const current = best.get(lap.stint);
    if (current === undefined || (current.timeSec ?? Infinity) > lap.timeSec) best.set(lap.stint, lap);
  }
  return [...best.values()].filter((lap) => lap.lap !== excludeLap).sort((a, b) => a.lap - b.lap);
}

/** Why a stint lap was left out of the picker (counted in the pipeline log, never shown as a gap). */
export type StintLapRejection = 'too-short' | 'length-mismatch' | 'warped-profile';

/**
 * Put extra laps (best per stint) on an existing set's grid, with the set's own gates: the lap must
 * cover the grid, its length must be within 3% of the median best-lap length, and its elapsed-time
 * profile within 3% of the set's median profile (a warped distance channel fails this).
 */
export function stintLapTrace(set: TelemetrySet, lap: LapTelemetryInput, stint: number): { readonly ok: true; readonly trace: StintLapTrace } | { readonly ok: false; readonly reason: StintLapRejection } {
  const grid = set.distanceM;
  const last = grid[grid.length - 1] ?? 0;
  const length = lap.samples[lap.samples.length - 1]?.distanceM ?? 0;
  if (lap.samples.length < 2 || length < last) return { ok: false, reason: 'too-short' };
  const bestTraces = Object.values(set.drivers);
  const medianEnd = median(bestTraces.map((trace) => trace.timeSec[trace.timeSec.length - 1] ?? 0)) ?? 0;
  // Best laps all cover the grid; their full length is not stored, so compare with the grid end (+3%).
  if (length > last * 1.03 + set.stepM * 2) return { ok: false, reason: 'length-mismatch' };
  const trace = resampleLap(lap, grid);
  const end = trace.timeSec[trace.timeSec.length - 1] ?? 0;
  if (end <= 0 || medianEnd <= 0) return { ok: false, reason: 'warped-profile' };
  const deviation = Math.max(...grid.map((_, i) => {
    const reference = median(bestTraces.map((other) => (other.timeSec[i] ?? 0) / (other.timeSec[other.timeSec.length - 1] ?? 1))) ?? 0;
    return Math.abs((trace.timeSec[i] ?? 0) / end - reference);
  }));
  if (deviation > MAX_PROFILE_DEVIATION) return { ok: false, reason: 'warped-profile' };
  return { ok: true, trace: { ...trace, stint } };
}

/**
 * Median x/y of the laps that have positions, on the distance grid, rounded to whole feed units
 * (1/10 m). Used to place cars along the lap (ghost duel); never as anyone's racing line.
 */
export function sharedPath(laps: readonly LapTelemetryInput[], distanceM: readonly number[]): TrackPath | null {
  const positioned = laps
    .map((lap) => lap.samples.filter((sample): sample is TelemetrySample & { x: number; y: number } => sample.x !== null && sample.y !== null))
    .filter((samples) => samples.length >= 2);
  if (positioned.length === 0) return null;
  const at = (pick: (sample: TelemetrySample) => number) => distanceM.map((distance) => Math.round(median(positioned.map((samples) => interpolateAt(samples, distance, pick))) ?? 0));
  return { x: at((sample) => sample.x ?? 0), y: at((sample) => sample.y ?? 0) };
}
