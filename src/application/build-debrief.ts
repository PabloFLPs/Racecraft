// Use case: turn one finished race into the Debrief consumed by the web page.
import {
  analyseSwitchWindow,
  applyPostRacePenalties,
  flagTimingGlitches,
  gapsToVirtualLeader,
  buildTelemetrySet,
  classify,
  detectPhases,
  dryPaceRanking,
  fastestLap,
  penalties,
  positionsByLap,
  rainByLap,
  stintBestLaps,
  stintLapTrace,
  topSpeed,
} from '../core/race/analysis.ts';
import { neutralisedLaps, pitBattles, pitStops, stintsByDriver } from '../core/race/strategy.ts';
import type { SwitchWindow } from '../core/race/types.ts';
import type { LapTelemetryInput } from '../core/race/analysis.ts';
import { setupFingerprint } from '../core/race/setup-fingerprint.ts';
import { unservedTimePenalties } from '../core/race/penalties.ts';
import { qualifyingOrder } from '../core/race/qualifying.ts';
import { fuelCorrectionPerLap, tyreWear } from '../core/race/tyre-wear.ts';
import { raceControlTimeline } from '../core/race/race-control.ts';
import { compoundPace } from '../core/race/compound-pace.ts';
import { sectorAnalysis } from '../core/race/sectors.ts';
import { DEBRIEF_SCHEMA_VERSION, type Compound, type Debrief, type Lap, type RaceSession, type StintLapTrace, type TelemetryGap, type TelemetryGapReason, type TelemetrySample, type TelemetrySet } from '../core/race/types.ts';

/** A lap's telemetry, or the reason it is unavailable (missing file, GPS dropout...). Never throws for data problems. */
export type TelemetryResult = { readonly ok: true; readonly samples: TelemetrySample[] } | { readonly ok: false; readonly reason: TelemetryGapReason };

export interface TelemetryPort {
  loadLap(driver: string, lap: number): Promise<TelemetryResult>;
}

export class DebriefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DebriefError';
  }
}

function fastestCleanLapOf(laps: readonly Lap[], driver: string): Lap | null {
  const own = laps.filter((lap) => lap.driver === driver && lap.timeSec !== null && !lap.deleted);
  own.sort((a, b) => (a.timeSec as number) - (b.timeSec as number));
  return own[0] ?? null;
}

/**
 * Best lap of every other stint, per driver in the set (ROADMAP 2.2). A lap whose file is missing or
 * that fails the set's gates is simply not offered in the picker: the duel still has the best lap.
 */
async function loadStintLaps(session: RaceSession, set: TelemetrySet, telemetry: TelemetryPort): Promise<Record<string, StintLapTrace[]>> {
  const out: Record<string, StintLapTrace[]> = {};
  for (const [driver, best] of Object.entries(set.drivers)) {
    const candidates = stintBestLaps(session, driver, best.lap);
    const loaded = await Promise.all(candidates.map(async (lap) => ({ lap, result: await telemetry.loadLap(driver, lap.lap) })));
    const traces: StintLapTrace[] = [];
    for (const { lap, result } of loaded) {
      if (!result.ok || lap.timeSec === null) continue;
      const fitted = stintLapTrace(set, { driver, lap: lap.lap, lapTimeSec: lap.timeSec, compound: lap.compound, samples: result.samples }, lap.stint);
      if (fitted.ok) traces.push(fitted.trace);
    }
    if (traces.length > 0) out[driver] = traces;
  }
  return out;
}

/**
 * Fuel correction for tyre wear (docs/methods.md): ~0.03 s of lap time per kg (a common rule of
 * thumb: "10 kg ≈ 0.3 s"), and the race fuel allowance per season (110 kg up to 2025; 70 kg from 2026).
 */
export const SECONDS_PER_KG = 0.03;
export const RACE_FUEL_KG: Readonly<Record<number, number>> = { 2025: 110, 2026: 70 };

const nonEmpty = <T>(list: readonly T[]): readonly T[] | null => (list.length === 0 ? null : list);

/** `generatedAt` is injected (not read from the clock) so the same inputs always produce the same dataset. */
export async function buildDebrief(session: RaceSession, telemetry: TelemetryPort, source: string, generatedAt: Date): Promise<Debrief> {
  if (session.laps.length === 0) throw new DebriefError('Session has no laps — has the race been published yet?');

  // Unserved time penalties are added after the finish, as in the official result.
  const classification = flagTimingGlitches(applyPostRacePenalties(classify(session), unservedTimePenalties(session)));
  const winner = classification[0];
  if (winner === undefined) throw new DebriefError('Could not classify any driver');
  const totalLaps = session.totalLaps ?? winner.lapsCompleted;

  const phases = detectPhases(session, totalLaps);
  const positions = positionsByLap(session, totalLaps);
  const virtualGaps = gapsToVirtualLeader(session, totalLaps);
  const switchWindows = phases
    .slice(1)
    .map((phase, index) => analyseSwitchWindow(session, phases[index]!, phase, virtualGaps, positions))
    .filter((window): window is SwitchWindow => window !== null);

  // Dry pace: the longest slick phase, if any.
  const dryPhase = [...phases].filter((phase) => phase.family === 'slick').sort((a, b) => b.toLap - b.fromLap - (a.toLap - a.fromLap))[0];
  const finishers = new Set(classification.filter((row) => row.status !== 'DNF').map((row) => row.driver));
  const dryPace = dryPhase === undefined ? [] : dryPaceRanking(session, dryPhase, finishers);

  const lapTimes: Record<string, { lap: number; timeSec: number | null; compound: Compound }[]> = {};
  for (const lap of session.laps) {
    const list = lapTimes[lap.driver] ?? [];
    list.push({ lap: lap.lap, timeSec: lap.timeSec, compound: lap.compound });
    lapTimes[lap.driver] = list;
  }
  for (const list of Object.values(lapTimes)) list.sort((a, b) => a.lap - b.lap);

  // Telemetry: fastest clean lap of every classified driver, so the page can compare any pair.
  const inputs: LapTelemetryInput[] = [];
  const missing: TelemetryGap[] = [];
  const loads = classification.map(async (row) => {
    const fastest = fastestCleanLapOf(session.laps, row.driver);
    if (fastest === null || fastest.timeSec === null) {
      missing.push({ driver: row.driver, reason: { code: 'no-timed-lap' } });
      return;
    }
    const result = await telemetry.loadLap(row.driver, fastest.lap);
    if (result.ok) inputs.push({ driver: row.driver, lap: fastest.lap, lapTimeSec: fastest.timeSec, compound: fastest.compound, samples: result.samples });
    else missing.push({ driver: row.driver, reason: result.reason });
  });
  await Promise.all(loads);
  // Promise.all completes in network order: sort so the output is identical on every run.
  const order = new Map(classification.map((row, index) => [row.driver, index]));
  inputs.sort((a, b) => (order.get(a.driver) ?? 0) - (order.get(b.driver) ?? 0));
  missing.sort((a, b) => (order.get(a.driver) ?? 0) - (order.get(b.driver) ?? 0));
  const second = classification[1];
  const bestSet = buildTelemetrySet(inputs, second ? [winner.driver, second.driver] : null, missing);
  const telemetrySet: TelemetrySet | null = bestSet === null || bestSet.unreliable ? bestSet : { ...bestSet, stintLaps: await loadStintLaps(session, bestSet, telemetry) };

  const stops = pitStops(session);

  return {
    schemaVersion: DEBRIEF_SCHEMA_VERSION,
    series: 'f1',
    meta: {
      year: session.year,
      eventName: session.eventName,
      circuitName: session.circuitName,
      dateIso: session.dateIso,
      totalLaps,
      pitLossSec: session.pitLossSec,
      pitLossUnderScSec: session.pitLossUnderScSec,
      pitLossUnderVscSec: session.pitLossUnderVscSec,
      generatedAtIso: generatedAt.toISOString(),
      source,
    },
    drivers: session.drivers,
    classification,
    positionsByLap: positions,
    lapTimes,
    // Gap to whoever led each lap (≥ 0), not to the eventual winner: matches what the chart says.
    gapsToLeader: Object.fromEntries(Object.entries(virtualGaps).map(([driver, series]) => [driver, series.map((gap) => (gap === null ? null : Math.round(gap * 1000) / 1000))])),
    phases,
    rainByLap: rainByLap(session, totalLaps),
    switchWindows,
    stints: stintsByDriver(session),
    pitStops: stops,
    pitBattles: pitBattles(session, stops),
    neutralisedLaps: neutralisedLaps(session, winner.driver),
    dryPace,
    fastestLap: fastestLap(session),
    topSpeed: topSpeed(session),
    penalties: penalties(session),
    telemetry: telemetrySet,
    corners: session.corners,
    setupFingerprint: setupFingerprint(telemetrySet, session.corners),
    qualifying: session.qualifying === null ? null : nonEmpty(qualifyingOrder(session.qualifying, session.drivers.map((driver) => driver.code))),
    raceControl: raceControlTimeline(session.raceControl, totalLaps),
    compoundPace: RACE_FUEL_KG[session.year] === undefined ? null : compoundPace(session, fuelCorrectionPerLap(SECONDS_PER_KG, RACE_FUEL_KG[session.year] ?? 0, totalLaps)),
    sectors: sectorAnalysis(session),
    tyreWear: RACE_FUEL_KG[session.year] === undefined ? null : tyreWear(session, phases, fuelCorrectionPerLap(SECONDS_PER_KG, RACE_FUEL_KG[session.year] ?? 0, totalLaps)),
    weather: session.weather,
  };
}
