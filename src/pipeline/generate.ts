// Use-case wiring: load upstream data through the adapters and hand it to the application layer.
// Data problems (a missing lap, a broken GPS trace) are reported inside the dataset; anything else throws.

import { buildDebrief, type TelemetryResult } from '../application/build-debrief.ts';
import { buildTrackPage, type TrackPage } from '../application/build-track.ts';
import type { Debrief } from '../core/race/types.ts';
import type { LapTrace } from '../core/track/profile.ts';
import { loadLapTelemetry, loadRaceSession } from './adapters/race-session.ts';
import { loadCircuitInfo, loadLapTrace, pickFastestLaps } from './adapters/track-laps.ts';
import { DataSourceError, type SessionRef, type TracingInsightsClient } from './source/client.ts';

export const SOURCE_CREDIT = (year: number): string => `TracingInsights/${year} (Apache-2.0), via FastF1`;

export async function generateDebrief(client: TracingInsightsClient, ref: SessionRef, generatedAt: Date): Promise<Debrief> {
  const session = await loadRaceSession(client, ref);
  const loadLap = async (driver: string, lap: number): Promise<TelemetryResult> => {
    try {
      return { ok: true, samples: await loadLapTelemetry(client, ref, driver, lap) };
    } catch (error: unknown) {
      // A data problem on one lap is reported in the duel ("why is X missing?"); it never aborts the race.
      if (error instanceof DataSourceError) return { ok: false, reason: { code: 'source-unavailable', detail: error.message } };
      throw error;
    }
  };
  return buildDebrief(session, { loadLap }, SOURCE_CREDIT(ref.year), generatedAt);
}

/** Candidate laps for the relief: fastest first, with spares because some laps have no position data. */
export async function generateTrack(client: TracingInsightsClient, ref: SessionRef, generatedAt: Date, lapCount = 4): Promise<TrackPage> {
  const [circuit, candidates] = await Promise.all([loadCircuitInfo(client, ref), pickFastestLaps(client, ref, (lapCount + 2) * 3)]);
  const traces: LapTrace[] = [];
  const skipped: string[] = [];
  for (const { driver, lap } of candidates) {
    if (traces.length === (lapCount + 2) * 2) break;
    try {
      traces.push(await loadLapTrace(client, ref, driver, lap));
    } catch (error: unknown) {
      if (!(error instanceof DataSourceError)) throw error;
      skipped.push(`${driver} L${lap}: ${error.message}`);
    }
  }
  return buildTrackPage(
    { year: ref.year, eventName: ref.eventName, session: ref.sessionName, circuitName: circuit.circuitName, raceDateIso: circuit.raceDateIso, rotationDeg: circuit.rotationDeg, corners: circuit.corners, traces, skipped },
    lapCount,
    SOURCE_CREDIT(ref.year),
    generatedAt,
  );
}
