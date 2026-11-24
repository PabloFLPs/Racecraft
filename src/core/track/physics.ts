// Point-mass braking physics at the grip limit. Pure and dependency-free: pages, islands and tests
// import this same module, so the browser runs exactly the code the tests exercise.

export interface CarModel {
  readonly massKg: number;
  readonly mu: number; // tyre friction coefficient
  readonly liftAreaM2: number; // ClA (downforce coefficient × area)
  readonly dragAreaM2: number; // CdA
  readonly entryFactor: number; // scenario speeds relative to the F1 reference lap
  readonly exitFactor: number;
}

export const GRAVITY = 9.81;
/** Default air density, ~760 m altitude (Interlagos). Sea level would be ~1.225. Pages use airDensityAt(). */
export const AIR_DENSITY = 1.12;

/** ISA-style exponential atmosphere (scale height ~8.4 km): good to ~1% below 3,000 m. */
export function airDensityAt(altitudeM: number): number {
  return 1.225 * Math.exp(-altitudeM / 8434);
}

/** Illustrative parameters, not manufacturer data: good for comparing effects, not for lap times. */
export const CARS: Readonly<Record<'road' | 'gt3' | 'f1', CarModel>> = {
  road: { massKg: 1250, mu: 1.0, liftAreaM2: 0, dragAreaM2: 0.65, entryFactor: 0.6, exitFactor: 0.72 },
  gt3: { massKg: 1300, mu: 1.55, liftAreaM2: 2.6, dragAreaM2: 0.95, entryFactor: 0.8, exitFactor: 0.87 },
  f1: { massKg: 800, mu: 1.6, liftAreaM2: 3.8, dragAreaM2: 1.1, entryFactor: 1.0, exitFactor: 1.0 },
};

/**
 * Deceleration in m/s² (positive) while braking at the limit.
 * gradient = rise/run (+ uphill); verticalCurvature in 1/m (+ = compression/sag, − = crest).
 */
export function deceleration(speedMs: number, gradient: number, verticalCurvature: number, car: CarModel, airDensity = AIR_DENSITY): number {
  const parts = decelerationParts(speedMs, gradient, verticalCurvature, car, airDensity);
  return parts.tyres + parts.dragAndSlope;
}

/** The same deceleration split into what the tyres provide and what drag and the slope add (m/s²). */
export function decelerationParts(speedMs: number, gradient: number, verticalCurvature: number, car: CarModel, airDensity = AIR_DENSITY): { readonly tyres: number; readonly dragAndSlope: number } {
  const theta = Math.atan(gradient);
  const dynamicPressure = 0.5 * airDensity * speedMs * speedMs;
  const normalForce = car.massKg * GRAVITY * Math.cos(theta) + car.massKg * speedMs * speedMs * verticalCurvature + dynamicPressure * car.liftAreaM2;
  return { tyres: (car.mu * Math.max(normalForce, 0)) / car.massKg, dragAndSlope: (dynamicPressure * car.dragAreaM2 + car.massKg * GRAVITY * Math.sin(theta)) / car.massKg };
}

/** Distance (m) to slow from v1 to v2 on a constant gradient/curvature. */
export function brakingDistance(v1Kmh: number, v2Kmh: number, gradient: number, verticalCurvature: number, car: CarModel, airDensity = AIR_DENSITY): number {
  if (v2Kmh >= v1Kmh) return 0;
  const target = v2Kmh / 3.6;
  const step = 0.02;
  let speed = v1Kmh / 3.6;
  let distance = 0;
  while (speed > target) {
    const decel = deceleration(speed, gradient, verticalCurvature, car, airDensity);
    if (decel <= 0) return Number.POSITIVE_INFINITY; // cannot slow down (e.g. absurd downhill with no grip)
    distance += (speed * step) / decel;
    speed -= step;
  }
  return distance;
}

/** 1 = flat; > 1 compression (car feels heavier); < 1 crest (lighter). */
export function verticalLoad(speedKmh: number, verticalCurvature: number): number {
  const speed = speedKmh / 3.6;
  return 1 + (speed * speed * verticalCurvature) / GRAVITY;
}

/**
 * "Realistic" terms (ROADMAP 3.3), off by default so the lessons keep the simple model.
 * - Trail braking: in the last `trailShare` of the speed-energy drop (v² − v_target²) the driver
 *   turns in and eases off; braking force tapers linearly to `trailFloor` of the limit at the target
 *   speed. Braking starts earlier and the zone gets longer, as real braking zones are.
 * - Energy recovery (F1 only): the MGU-K harvests up to `maxPowerW` from the rear axle's share of the
 *   braking force. At the grip limit it replaces friction braking, so it does not move the braking
 *   point; it is reported as energy recovered in the zone.
 * Parameter values are illustrative (docs/methods.md); teams publish none of them.
 */
export interface RealisticTerms {
  readonly trailShare: number;
  readonly trailFloor: number;
  readonly ers: { readonly maxPowerW: number; readonly rearShare: number } | null;
}

export const TRAIL_BRAKING = { trailShare: 0.35, trailFloor: 0.4 } as const;
/** 2026 MGU-K: 350 kW; rear share of braking force illustrative (brake balance is set per car and corner). */
export const F1_ERS = { maxPowerW: 350_000, rearShare: 0.4 } as const;

export function realisticTerms(carKey: 'road' | 'gt3' | 'f1'): RealisticTerms {
  return { ...TRAIL_BRAKING, ers: carKey === 'f1' ? F1_ERS : null };
}

export interface ApproachScenario {
  readonly car: CarModel;
  readonly entryKmh: number;
  readonly targetKmh: number;
  readonly approachM: number; // simulated distance before the apex
  /** Track shape at `metresBeforeApex`. */
  readonly gradientAt: (metresBeforeApex: number) => number;
  readonly curvatureAt: (metresBeforeApex: number) => number;
  readonly airDensity?: number;
  /** Absent or null: the simple model (full braking force until the target speed). */
  readonly realistic?: RealisticTerms | null;
}

export interface ApproachResult {
  readonly apexKmh: number;
  readonly timeSec: number;
  /** Energy the MGU-K recovered in the zone (J); null without energy recovery. */
  readonly recoveredJ: number | null;
  readonly samples: readonly { readonly metresBeforeApex: number; readonly speedKmh: number }[]; // every 5 m, for animation
}

/**
 * Drive the approach at entry speed, brake at the limit from `brakeAtM` metres before the apex,
 * release once the target speed is reached. The car never re-accelerates (keeps the target speed).
 */
export function simulateApproach(scenario: ApproachScenario, brakeAtM: number, flatTrack = false): ApproachResult {
  const step = 0.5;
  const target = scenario.targetKmh / 3.6;
  let speed = scenario.entryKmh / 3.6;
  let timeSec = 0;
  const realistic = scenario.realistic ?? null;
  const energyDrop = Math.max(0, speed * speed - target * target);
  let recoveredJ = realistic?.ers === null || realistic === null ? null : 0;
  const samples: { metresBeforeApex: number; speedKmh: number }[] = [];
  for (let s = scenario.approachM; s > 0; s -= step) {
    if (s <= brakeAtM && speed > target) {
      const gradient = flatTrack ? 0 : scenario.gradientAt(s);
      const curvature = flatTrack ? 0 : scenario.curvatureAt(s);
      const parts = decelerationParts(speed, gradient, curvature, scenario.car, scenario.airDensity ?? AIR_DENSITY);
      // Trail braking eases the tyres' share only: drag and the slope keep acting.
      let tyres = parts.tyres;
      if (realistic !== null && energyDrop > 0) {
        const left = (speed * speed - target * target) / (realistic.trailShare * energyDrop);
        if (left < 1) tyres *= realistic.trailFloor + (1 - realistic.trailFloor) * Math.max(0, left);
      }
      const before = speed;
      speed = Math.sqrt(Math.max(speed * speed - 2 * (tyres + parts.dragAndSlope) * step, target * target));
      if (recoveredJ !== null && realistic?.ers) {
        const dt = step / ((before + speed) / 2);
        const brakingPowerW = scenario.car.massKg * tyres * ((before + speed) / 2);
        recoveredJ += Math.min(realistic.ers.maxPowerW, realistic.ers.rearShare * brakingPowerW) * dt;
      }
    }
    timeSec += step / speed;
    if (Math.abs(s / 5 - Math.round(s / 5)) < 1e-9) samples.push({ metresBeforeApex: s, speedKmh: speed * 3.6 });
  }
  return { apexKmh: speed * 3.6, timeSec, recoveredJ, samples };
}

/** Latest braking point (m before apex) that still reaches the apex within `toleranceKmh` of the target. */
export function idealBrakePoint(scenario: ApproachScenario, flatTrack = false, toleranceKmh = 0.3): number {
  let low = 0;
  let high = scenario.approachM;
  for (let iteration = 0; iteration < 40; iteration++) {
    const middle = (low + high) / 2;
    if (simulateApproach(scenario, middle, flatTrack).apexKmh > scenario.targetKmh + toleranceKmh) low = middle;
    else high = middle;
  }
  return high;
}

export type CorneringLimit =
  | { readonly kind: 'grip-limited'; readonly speedMs: number; readonly lateralG: number }
  /** Downforce grows faster than the force needed to turn: this model has no grip limit at this radius. */
  | { readonly kind: 'no-grip-limit'; readonly criticalRadiusM: number };

export interface CorneringInput {
  readonly radiusM: number;
  readonly mu: number;
  readonly massKg: number;
  /** C_L·A in m² (0 = no downforce). */
  readonly liftAreaM2: number;
  readonly airDensity: number;
}

/**
 * Steady flat corner at the grip limit with downforce: m·v²/r = μ(m·g + ½ρ·C_L·A·v²), so
 * v² = μ·m·g / (m/r − ½μρ·C_L·A). When the denominator reaches zero (r ≥ 2m / (μρ·C_L·A)) the
 * downforce outgrows the need for grip and the model gives no speed limit: power and drag set it.
 * A lesson model (no load sensitivity, banking or tyre temperature), not a lap-time predictor.
 */
export function corneringLimit({ radiusM, mu, massKg, liftAreaM2, airDensity }: CorneringInput): CorneringLimit {
  if (!(radiusM > 0) || !(mu > 0) || !(massKg > 0)) throw new RangeError(`corneringLimit needs positive radius, μ and mass (got r=${radiusM}, μ=${mu}, m=${massKg})`);
  const aeroPerSpeedSquared = 0.5 * mu * airDensity * Math.max(0, liftAreaM2);
  const denominator = massKg / radiusM - aeroPerSpeedSquared;
  if (denominator <= 0) return { kind: 'no-grip-limit', criticalRadiusM: (2 * massKg) / (mu * airDensity * liftAreaM2) };
  const speedMs = Math.sqrt((mu * massKg * GRAVITY) / denominator);
  return { kind: 'grip-limited', speedMs, lateralG: speedMs ** 2 / radiusM / GRAVITY };
}
