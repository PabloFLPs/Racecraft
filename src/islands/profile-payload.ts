// Compact transport for track profiles to the lab islands (same reason as lap-payload.ts: Astro
// serialises every array element of island props). Distances are rebuilt from the step, numbers are
// rounded to what the charts and physics need, and braking flags travel as a "0101" string.

import type { ChallengeProfile, ExplorerProfile } from './lab-types.ts';

const round = (values: readonly number[], digits: number): number[] => {
  const scale = 10 ** digits;
  return values.map((value) => Math.round(value * scale) / scale);
};

/** Curvature is ~1e-4 1/m: keep 4 significant digits instead of fixed decimals. */
const significant = (values: readonly number[]): number[] => values.map((value) => Number(value.toPrecision(4)));

export function encodeExplorerProfile(profile: ExplorerProfile): string {
  return JSON.stringify({
    l: profile.lengthM, s: profile.stepM, b: profile.baseAltitudeM, n: profile.distanceM.length,
    e: round(profile.elevationM, 2), g: round(profile.gradientPct, 2), v: round(profile.referenceSpeedKmh, 0),
    k: profile.referenceBrake.map((on) => (on ? '1' : '0')).join(''), x: round(profile.mapX, 1), y: round(profile.mapY, 1),
  });
}

export function decodeExplorerProfile(json: string): ExplorerProfile {
  const w = JSON.parse(json) as { l: number; s: number; b: number; n: number; e: number[]; g: number[]; v: number[]; k: string; x: number[]; y: number[] };
  return {
    lengthM: w.l, stepM: w.s, baseAltitudeM: w.b, distanceM: Array.from({ length: w.n }, (_, i) => i * w.s),
    elevationM: w.e, gradientPct: w.g, referenceSpeedKmh: w.v, referenceBrake: [...w.k].map((bit) => bit === '1'), mapX: w.x, mapY: w.y,
  };
}

export function encodeChallengeProfile(profile: ChallengeProfile): string {
  return JSON.stringify({ s: profile.stepM, b: profile.baseAltitudeM, e: round(profile.elevationM, 2), g: round(profile.gradientPct, 3), c: significant(profile.verticalCurvature), z: profile.brakingZones });
}

export function decodeChallengeProfile(json: string): ChallengeProfile {
  const w = JSON.parse(json) as { s: number; b: number; e: number[]; g: number[]; c: number[]; z: ChallengeProfile['brakingZones'] };
  return { stepM: w.s, baseAltitudeM: w.b, elevationM: w.e, gradientPct: w.g, verticalCurvature: w.c, brakingZones: w.z };
}
