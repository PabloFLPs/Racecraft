import type { BestAttempt } from '../core/track/braking.ts';
import type { BrakingZone, TrackProfile } from '../core/track/profile.ts';

/** The profile arrays the track explorer needs, without the rest of the dataset. */
export type ExplorerProfile = Pick<TrackProfile,
  'lengthM' | 'stepM' | 'baseAltitudeM' | 'distanceM' | 'elevationM' | 'gradientPct' | 'referenceSpeedKmh' | 'referenceBrake' | 'mapX' | 'mapY'>;

/** The profile arrays the braking challenge needs. */
export type ChallengeProfile = Pick<TrackProfile, 'stepM' | 'baseAltitudeM' | 'gradientPct' | 'verticalCurvature' | 'elevationM'> & { readonly brakingZones: readonly BrakingZone[] };

/** Playback pace of the 3D explorer when the profile has no reference speed (terrain-only circuits). */
export const FIXED_PACE_KMH = 100;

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

/** localStorage `racecraft:challenge:<year>/<slug>`: best attempt per "<zoneKey>|<car>". */
export type ChallengeScores = Record<string, BestAttempt>;

export const isChallengeScores = (value: unknown): value is ChallengeScores =>
  typeof value === 'object' && value !== null && Object.values(value).every((entry: unknown) =>
    typeof entry === 'object' && entry !== null && 'ok' in entry && 'lossSec' in entry && 'attempts' in entry);

/** A zone counts as done once any car has a good attempt there. */
export function zoneDone(scores: ChallengeScores, zoneKey: string): boolean {
  return Object.entries(scores).some(([key, best]) => key.startsWith(`${zoneKey}|`) && best.ok);
}
