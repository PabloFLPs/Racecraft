import { describe, expect, it } from 'vitest';
import { decodeChallengeProfile, decodeExplorerProfile, encodeChallengeProfile, encodeExplorerProfile, packDeltas, unpackDeltas } from './profile-payload.ts';

describe('profile payloads', () => {
  it('round-trips the explorer profile, rebuilding distances from the step', () => {
    const profile = { lengthM: 15, stepM: 5, baseAltitudeM: 760, distanceM: [0, 5, 10], elevationM: [1.234, 2, 3], gradientPct: [0.5, -1.257, 0], referenceSpeedKmh: [250.4, 120, 90], referenceBrake: [false, true, true], mapX: [0.04, 1, 2], mapY: [0, 1, 2] };
    expect(decodeExplorerProfile(encodeExplorerProfile(profile))).toEqual({ ...profile, elevationM: [1.23, 2, 3], gradientPct: [0.5, -1.26, 0], referenceSpeedKmh: [250, 120, 90], mapX: [0, 1, 2] });
  });
  it('keeps curvature precision for the physics', () => {
    const profile = { stepM: 5, baseAltitudeM: 0, elevationM: [0], gradientPct: [1.2345], verticalCurvature: [0.000123456], brakingZones: [] };
    expect(decodeChallengeProfile(encodeChallengeProfile(profile)).verticalCurvature[0]).toBeCloseTo(0.00012346, 10);
  });
  it('sends small integer deltas and rebuilds the same rounded values', () => {
    expect(packDeltas([102.34, 102.36, 102.31], 2)).toEqual([10234, 2, -5]);
    expect(unpackDeltas(packDeltas([102.34, 102.36, 102.31, -0.07], 2), 2)).toEqual([102.34, 102.36, 102.31, -0.07]);
  });
});
