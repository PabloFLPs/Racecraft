// Compact transport for track profiles to the lab islands (same reason as lap-payload.ts: Astro
// serialises every array element of island props). Distances are rebuilt from the step, numbers are
// rounded to what the charts and physics need and sent as integer deltas (a profile changes little
// from one 5 m point to the next, so the deltas are small and repeat: gzip packs them far better
// than decimals), and braking flags travel as a "0101" string.

import type { ChallengeProfile, ExplorerProfile } from './lab-types.ts';

/** Values at `digits` decimals as integer deltas: [first, second − first, …]. */
export function packDeltas(values: readonly number[], digits: number): number[] {
  const scale = 10 ** digits;
  let previous = 0;
  return values.map((value) => {
    const scaled = Math.round(value * scale);
    const delta = scaled - previous;
    previous = scaled;
    return delta;
  });
}

export function unpackDeltas(deltas: readonly number[], digits: number): number[] {
  const scale = 10 ** digits;
  let sum = 0;
  return deltas.map((delta) => {
    sum += delta;
    return sum / scale;
  });
}

/** Curvature is ~1e-4 1/m: 8 decimals keep it to 1e-8 (a load-factor error under 0.01% at 300 km/h). */
const CURVATURE_DIGITS = 8;

export function encodeExplorerProfile(profile: ExplorerProfile): string {
  return JSON.stringify({
    l: profile.lengthM, s: profile.stepM, b: profile.baseAltitudeM, n: profile.distanceM.length,
    e: packDeltas(profile.elevationM, 2), g: packDeltas(profile.gradientPct, 2), v: packDeltas(profile.referenceSpeedKmh, 0),
    k: profile.referenceBrake.map((on) => (on ? '1' : '0')).join(''), x: packDeltas(profile.mapX, 1), y: packDeltas(profile.mapY, 1),
  });
}

export function decodeExplorerProfile(json: string): ExplorerProfile {
  const w = JSON.parse(json) as { l: number; s: number; b: number; n: number; e: number[]; g: number[]; v: number[]; k: string; x: number[]; y: number[] };
  return {
    lengthM: w.l, stepM: w.s, baseAltitudeM: w.b, distanceM: Array.from({ length: w.n }, (_, i) => i * w.s),
    elevationM: unpackDeltas(w.e, 2), gradientPct: unpackDeltas(w.g, 2), referenceSpeedKmh: unpackDeltas(w.v, 0),
    referenceBrake: [...w.k].map((bit) => bit === '1'), mapX: unpackDeltas(w.x, 1), mapY: unpackDeltas(w.y, 1),
  };
}

export function encodeChallengeProfile(profile: ChallengeProfile): string {
  return JSON.stringify({ s: profile.stepM, b: profile.baseAltitudeM, e: packDeltas(profile.elevationM, 2), g: packDeltas(profile.gradientPct, 3), c: packDeltas(profile.verticalCurvature, CURVATURE_DIGITS), z: profile.brakingZones });
}

export function decodeChallengeProfile(json: string): ChallengeProfile {
  const w = JSON.parse(json) as { s: number; b: number; e: number[]; g: number[]; c: number[]; z: ChallengeProfile['brakingZones'] };
  return { stepM: w.s, baseAltitudeM: w.b, elevationM: unpackDeltas(w.e, 2), gradientPct: unpackDeltas(w.g, 3), verticalCurvature: unpackDeltas(w.c, CURVATURE_DIGITS), brakingZones: w.z };
}
