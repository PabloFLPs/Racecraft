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
  const theta = Math.atan(gradient);
  const dynamicPressure = 0.5 * airDensity * speedMs * speedMs;
  const normalForce = car.massKg * GRAVITY * Math.cos(theta) + car.massKg * speedMs * speedMs * verticalCurvature + dynamicPressure * car.liftAreaM2;
  return (car.mu * Math.max(normalForce, 0) + dynamicPressure * car.dragAreaM2 + car.massKg * GRAVITY * Math.sin(theta)) / car.massKg;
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

export interface ApproachScenario {
  readonly car: CarModel;
  readonly entryKmh: number;
  readonly targetKmh: number;
  readonly approachM: number; // simulated distance before the apex
  /** Track shape at `metresBeforeApex`. */
  readonly gradientAt: (metresBeforeApex: number) => number;
  readonly curvatureAt: (metresBeforeApex: number) => number;
  readonly airDensity?: number;
}

export interface ApproachResult {
  readonly apexKmh: number;
  readonly timeSec: number;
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
  const samples: { metresBeforeApex: number; speedKmh: number }[] = [];
  for (let s = scenario.approachM; s > 0; s -= step) {
    if (s <= brakeAtM && speed > target) {
      const gradient = flatTrack ? 0 : scenario.gradientAt(s);
      const curvature = flatTrack ? 0 : scenario.curvatureAt(s);
      const decel = deceleration(speed, gradient, curvature, scenario.car, scenario.airDensity ?? AIR_DENSITY);
      speed = Math.sqrt(Math.max(speed * speed - 2 * decel * step, target * target));
    }
    timeSec += step / speed;
    if (Math.abs(s / 5 - Math.round(s / 5)) < 1e-9) samples.push({ metresBeforeApex: s, speedKmh: speed * 3.6 });
  }
  return { apexKmh: speed * 3.6, timeSec, samples };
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
