import type { BrakingZone, TrackProfile } from '../core/track/profile.ts';

/** The profile arrays the track explorer needs, without the rest of the dataset. */
export type ExplorerProfile = Pick<TrackProfile,
  'lengthM' | 'stepM' | 'baseAltitudeM' | 'distanceM' | 'elevationM' | 'gradientPct' | 'referenceSpeedKmh' | 'referenceBrake' | 'mapX' | 'mapY'>;

/** The profile arrays the braking challenge needs. */
export type ChallengeProfile = Pick<TrackProfile, 'stepM' | 'baseAltitudeM' | 'gradientPct' | 'verticalCurvature' | 'elevationM'> & { readonly brakingZones: readonly BrakingZone[] };

/** Cross-island event: "show this distance on the track" (zones table, extremes table → explorer). */
export const CURSOR_EVENT = 'racecraft:cursor';
export const CHALLENGE_EVENT = 'racecraft:challenge-zone';

export function emitCursor(distanceM: number): void {
  window.dispatchEvent(new CustomEvent<number>(CURSOR_EVENT, { detail: distanceM }));
}
