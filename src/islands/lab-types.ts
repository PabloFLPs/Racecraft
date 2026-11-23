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

/**
 * Ask the challenge to show a zone. The request lives on the #challenge section (data-zone) so it
 * survives until the island hydrates (client:visible): the island reads it on mount and on each event.
 */
export function requestChallengeZone(zoneKey: string): void {
  document.getElementById('challenge')?.setAttribute('data-zone', zoneKey);
  window.dispatchEvent(new CustomEvent<string>(CHALLENGE_EVENT, { detail: zoneKey }));
}

export function requestedChallengeZone(): string | null {
  return document.getElementById('challenge')?.getAttribute('data-zone') ?? null;
}
