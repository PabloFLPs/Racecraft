// Use case: turn raw lap traces + circuit info into a trustworthy track page.
// No I/O here: the CLI loads data through the infrastructure adapter and renders the result.

import { buildProfile, implausibleTraceReason, TrackDataError, type CornerMarker, type LapTrace, type TrackProfile } from '../core/track/profile.ts';

/** Bump when the TrackPage shape changes: the web build refuses datasets from another version. */
export const TRACK_SCHEMA_VERSION = 1;

export interface TrackPage {
  readonly schemaVersion: typeof TRACK_SCHEMA_VERSION;
  readonly meta: {
    readonly year: number;
    readonly eventName: string;
    readonly circuitName: string;
    readonly session: string;
    readonly raceDateIso: string;
    readonly source: string;
    readonly generatedAtIso: string;
  };
  readonly corners: readonly CornerMarker[];
  readonly profile: TrackProfile;
}

export interface TrackInputs {
  readonly year: number;
  readonly eventName: string;
  readonly session: string;
  readonly circuitName: string;
  readonly raceDateIso: string;
  readonly rotationDeg: number;
  readonly corners: readonly CornerMarker[];
  readonly traces: readonly LapTrace[]; // candidate laps, fastest first
  readonly skipped: readonly string[]; // laps that could not even be loaded, with the reason
}

/** Max lap-to-lap height spread (m) accepted for a published profile. */
const MAX_HEIGHT_SPREAD_M = 1;

/** `generatedAt` is injected so the same inputs always produce the same dataset. */
export function buildTrackPage(inputs: TrackInputs, lapCount: number, source: string, generatedAt: Date): TrackPage {
  const skipped = [...inputs.skipped];
  const lengths = inputs.traces.map((trace) => trace.distanceM[trace.distanceM.length - 1] ?? 0).sort((a, b) => a - b);
  const medianLength = lengths[Math.floor(lengths.length / 2)] ?? 0;
  // Physical plausibility gate: drop glitchy GPS traces before they can invent hills.
  const plausible = inputs.traces.filter((trace) => {
    const reason = implausibleTraceReason(trace, medianLength);
    if (reason !== null) skipped.push(`${trace.label}: ${reason}`);
    return reason === null;
  });
  if (plausible.length < 2) {
    throw new TrackDataError(`Fewer than 2 plausible laps in ${inputs.eventName} ${inputs.session}. Skipped: ${skipped.join('; ')}`);
  }
  const profile = buildProfile(plausible.slice(0, lapCount + 2), [...inputs.corners], inputs.rotationDeg);
  if (profile.lapToLapElevationStdM > MAX_HEIGHT_SPREAD_M) {
    throw new TrackDataError(`Inconsistent heights between laps in ${inputs.eventName} ${inputs.session} (spread ${profile.lapToLapElevationStdM} m)`);
  }
  return {
    schemaVersion: TRACK_SCHEMA_VERSION,
    meta: {
      year: inputs.year,
      eventName: inputs.eventName,
      circuitName: inputs.circuitName,
      session: inputs.session,
      raceDateIso: inputs.raceDateIso,
      source,
      generatedAtIso: generatedAt.toISOString(),
    },
    corners: inputs.corners,
    profile,
  };
}
