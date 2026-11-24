// Braking lessons on a real track: turn a braking zone of a TrackProfile into a physics scenario,
// measure what the elevation changes, and judge a player's attempt. Pure; shared by pages, islands and tests.

import { airDensityAt, CARS, idealBrakePoint, simulateApproach, verticalLoad, type ApproachResult, type ApproachScenario, type CarModel } from './physics.ts';
import type { BrakingZone, TrackProfile } from './profile.ts';

export type CarKey = keyof typeof CARS;
export const CAR_KEYS: readonly CarKey[] = ['road', 'gt3', 'f1'];

/** Simulated distance before the apex. Long enough for the longest F1 braking zone at 340 km/h. */
export const APPROACH_M = 420;

/** The profile arrays a braking scenario needs (a subset of TrackProfile, so islands get small props). */
export type ShapeSource = Pick<TrackProfile, 'stepM' | 'gradientPct' | 'verticalCurvature' | 'elevationM' | 'baseAltitudeM'>;

export interface ZoneScenario extends ApproachScenario {
  readonly apexM: number;
}

function indexAt(shape: ShapeSource, distanceM: number): number {
  const count = shape.gradientPct.length;
  const index = Math.round(distanceM / shape.stepM);
  return ((index % count) + count) % count;
}

/** Air density at mid-track altitude: thinner air means less downforce and less drag (Mexico City vs Monza). */
export function trackAirDensity(shape: ShapeSource): number {
  return airDensityAt(shape.baseAltitudeM + Math.max(0, ...shape.elevationM) / 2);
}

export function elevationAt(shape: ShapeSource, distanceM: number): number {
  return shape.elevationM[indexAt(shape, distanceM)] ?? 0;
}

/** Real zone → scenario for one car. Entry/exit speeds are scaled from the F1 reference by the car's factors. */
export function zoneScenario(shape: ShapeSource, zone: BrakingZone, car: CarModel): ZoneScenario {
  const apexM = zone.endM;
  return {
    car,
    apexM,
    entryKmh: Math.round(zone.entryKmh * car.entryFactor),
    targetKmh: Math.round(zone.exitKmh * car.exitFactor),
    approachM: APPROACH_M,
    gradientAt: (metresBeforeApex) => (shape.gradientPct[indexAt(shape, apexM - metresBeforeApex)] ?? 0) / 100,
    curvatureAt: (metresBeforeApex) => shape.verticalCurvature[indexAt(shape, apexM - metresBeforeApex)] ?? 0,
    airDensity: trackAirDensity(shape),
  };
}

/** Metres the elevation moves the ideal braking point: + = brake earlier than on a flat track. */
export function elevationEffectM(scenario: ApproachScenario): number {
  return idealBrakePoint(scenario) - idealBrakePoint(scenario, true);
}

/** Zones worth a challenge: a real stop for the F1 car and still a stop for a GT3. */
export function challengeZones(shape: ShapeSource, zones: readonly BrakingZone[]): BrakingZone[] {
  const picked = zones.filter((zone) => {
    if (zone.entryKmh - zone.exitKmh <= 80) return false;
    const scenario = zoneScenario(shape, zone, CARS.gt3);
    return scenario.targetKmh < scenario.entryKmh - 20;
  });
  const first = zones[0];
  return picked.length > 0 || first === undefined ? picked : [first];
}

export interface CourseStop {
  /** Index in the profile's braking zones (the challenge's zone key is `Z<index>`). */
  readonly zoneIndex: number;
  readonly zone: BrakingZone;
  /** True when the zone is in the challenge: the stop has an exercise; otherwise it is to look at. */
  readonly exercise: boolean;
}

export const COURSE_SIZE = { min: 5, max: 7 } as const;

/**
 * A short course (ROADMAP 3.2): the zones where elevation moves the GT3's braking point most. Challenge
 * zones come first (they carry the exercise), up to 7; when fewer than 5 qualify, the remaining zones
 * fill in (ranked the same way) as stops to look at. Returned in lap order.
 */
export function courseStops(shape: ShapeSource, zones: readonly BrakingZone[]): CourseStop[] {
  const inChallenge = new Set(challengeZones(shape, zones));
  const ranked = zones
    .map((zone, zoneIndex) => ({ zone, zoneIndex, exercise: inChallenge.has(zone), weight: Math.abs(readZone(shape, zone).gt3.effectM) }))
    .sort((a, b) => b.weight - a.weight || a.zone.startM - b.zone.startM);
  const exercises = ranked.filter((stop) => stop.exercise).slice(0, COURSE_SIZE.max);
  const fill = ranked.filter((stop) => !stop.exercise).slice(0, Math.max(0, COURSE_SIZE.min - exercises.length));
  return [...exercises, ...fill]
    .sort((a, b) => a.zone.startM - b.zone.startM)
    .map(({ zone, zoneIndex, exercise }) => ({ zone, zoneIndex, exercise }));
}

export interface ZoneReading {
  readonly slope: 'downhill' | 'uphill' | null;
  readonly vertical: 'crest' | 'compression' | null;
  /** GT3 barely brakes here (entry within 5 km/h of target): elevation hardly matters. */
  readonly barelyBrakes: boolean;
  readonly gt3: { readonly entryKmh: number; readonly targetKmh: number; readonly effectM: number };
  /** The two effects point opposite ways and the vertical one wins. */
  readonly twist: 'crest-beats-climb' | 'compression-beats-descent' | null;
}

export const ZONE_THRESHOLDS = { slopePct: 2, crestLoad: 0.93, compressionLoad: 1.05, smallEffectM: 2 } as const;

/** What a braking zone's shape means for the driver, as facts the UI words per locale. */
export function readZone(shape: ShapeSource, zone: BrakingZone): ZoneReading {
  const slope = zone.meanGradientPct <= -ZONE_THRESHOLDS.slopePct ? 'downhill' : zone.meanGradientPct >= ZONE_THRESHOLDS.slopePct ? 'uphill' : null;
  const vertical = zone.meanVerticalLoadFactor <= ZONE_THRESHOLDS.crestLoad ? 'crest' : zone.meanVerticalLoadFactor >= ZONE_THRESHOLDS.compressionLoad ? 'compression' : null;
  const scenario = zoneScenario(shape, zone, CARS.gt3);
  const barelyBrakes = scenario.targetKmh >= scenario.entryKmh - 5;
  const effectM = barelyBrakes ? 0 : elevationEffectM(scenario);
  // Only name a twist when the vertical shape that explains it is really there.
  const twist =
    slope === 'uphill' && vertical === 'crest' && effectM > ZONE_THRESHOLDS.smallEffectM ? 'crest-beats-climb'
    : slope === 'downhill' && vertical === 'compression' && effectM < -ZONE_THRESHOLDS.smallEffectM ? 'compression-beats-descent'
    : null;
  return { slope, vertical, barelyBrakes, gt3: { entryKmh: scenario.entryKmh, targetKmh: scenario.targetKmh, effectM }, twist };
}

export type AttemptVerdict = 'overshoot' | 'early' | 'on-target';

export interface AttemptJudgement {
  readonly verdict: AttemptVerdict;
  readonly attempt: ApproachResult;
  readonly idealBrakeM: number;
  readonly flatBrakeM: number;
  /** Apex speed above target (km/h); > OVERSHOOT_KMH means off the track. */
  readonly overKmh: number;
  /** Time lost vs braking at the ideal point (s), ≥ 0. */
  readonly lossSec: number;
  /** Player's point minus ideal (m): + = braked earlier. */
  readonly missM: number;
}

export const OVERSHOOT_KMH = 3;
export const EARLY_TOLERANCE_M = 6;

export function judgeAttempt(scenario: ApproachScenario, brakeAtM: number): AttemptJudgement {
  const attempt = simulateApproach(scenario, brakeAtM);
  const idealBrakeM = idealBrakePoint(scenario);
  const flatBrakeM = idealBrakePoint(scenario, true);
  const best = simulateApproach(scenario, idealBrakeM);
  const overKmh = attempt.apexKmh - scenario.targetKmh;
  const missM = brakeAtM - idealBrakeM;
  const verdict: AttemptVerdict = overKmh > OVERSHOOT_KMH ? 'overshoot' : missM > EARLY_TOLERANCE_M ? 'early' : 'on-target';
  return { verdict, attempt, idealBrakeM, flatBrakeM, overKmh, lossSec: Math.max(0, attempt.timeSec - best.timeSec), missM };
}

export interface BestAttempt {
  readonly ok: boolean;
  readonly lossSec: number;
  readonly attempts: number;
}

/** Personal-best rule: a clean run beats any overshoot; between clean runs, less time lost wins. */
export function mergeBest(previous: BestAttempt | undefined, attempt: { readonly ok: boolean; readonly lossSec: number }): { readonly best: BestAttempt; readonly improved: boolean } {
  const attempts = (previous?.attempts ?? 0) + 1;
  const better = previous === undefined || (attempt.ok && (!previous.ok || attempt.lossSec < previous.lossSec));
  return { best: better ? { ...attempt, attempts } : { ...previous, attempts }, improved: better && previous !== undefined };
}

export interface VerticalExtreme {
  readonly index: number;
  readonly distanceM: number;
  readonly kind: 'crest' | 'compression';
  /** Vertical load factor at the reference car's real speed (1 = flat). */
  readonly load: number;
  readonly speedKmh: number;
  readonly radiusM: number;
}

/** Strongest crests and compressions at real speed: local peaks of |load − 1| ≥ 8%, at least 250 m apart. */
export function verticalExtremes(
  profile: Pick<TrackProfile, 'distanceM' | 'verticalCurvature' | 'referenceSpeedKmh'>,
  count = 5,
): VerticalExtreme[] {
  const n = profile.distanceM.length;
  const loads = profile.referenceSpeedKmh.map((speed, i) => verticalLoad(speed, profile.verticalCurvature[i] ?? 0));
  const deviation = (i: number): number => (loads[((i % n) + n) % n] ?? 1) - 1;
  const candidates: number[] = [];
  for (let i = 0; i < n; i++) {
    const value = deviation(i);
    if (Math.abs(value) < 0.08) continue;
    let isPeak = true;
    for (let k = -10; k <= 10 && isPeak; k++) if (k !== 0 && Math.sign(value) * deviation(i + k) > Math.abs(value)) isPeak = false;
    if (isPeak) candidates.push(i);
  }
  // Strongest first, then keep a peak only if it is 250 m away from every stronger one already kept.
  const peaks: number[] = [];
  for (const i of candidates.sort((a, b) => Math.abs(deviation(b)) - Math.abs(deviation(a)))) {
    if (!peaks.some((p) => Math.abs((profile.distanceM[p] ?? 0) - (profile.distanceM[i] ?? 0)) < 250)) peaks.push(i);
  }
  return peaks
    .slice(0, count)
    .map((index) => {
      const load = loads[index] ?? 1;
      return {
        index,
        distanceM: profile.distanceM[index] ?? 0,
        kind: load < 1 ? 'crest' : 'compression',
        load,
        speedKmh: profile.referenceSpeedKmh[index] ?? 0,
        radiusM: Math.abs(1 / (profile.verticalCurvature[index] ?? Number.POSITIVE_INFINITY)),
      };
    });
}
