// Domain types for a post-race debrief. Pure data — no I/O here.
import type { QualifyingLap, QualifyingRow } from './qualifying.ts';
import type { TyreWear } from './tyre-wear.ts';
import type { RaceControlEvent } from './race-control.ts';
import type { CompoundPace } from './compound-pace.ts';
import type { SectorAnalysis } from './sectors.ts';
import type { Series, SlowLapEstimate, StintBestLap, StintPaceDrop } from './timing.ts';
import type { RaceConditions } from '../weather/race-conditions.ts';

export type Compound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET' | 'UNKNOWN';
export type TyreFamily = 'slick' | 'inter' | 'wet' | 'unknown';

export interface Driver {
  readonly code: string;
  readonly number: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly team: string;
  readonly teamColor: string; // hex without '#'
}

export interface Lap {
  readonly driver: string;
  readonly lap: number;
  readonly timeSec: number | null;
  readonly compound: Compound;
  readonly stint: number;
  readonly tyreLife: number | null;
  readonly position: number | null;
  readonly trackStatus: string; // e.g. "1", "216"
  readonly sessionTimeEndSec: number | null;
  readonly pitInSec: number | null;
  readonly pitOutSec: number | null;
  readonly topSpeedKmh: number | null;
  readonly rainfall: boolean | null;
  readonly deleted: boolean;
  /** Sector 1–3 times (s); null when the feed has none for that sector. */
  readonly sectorsSec: readonly [number | null, number | null, number | null];
}

export interface TelemetrySample {
  readonly distanceM: number;
  readonly timeSec: number;
  readonly speedKmh: number;
  readonly throttlePct: number;
  readonly brake: boolean;
  readonly gear: number;
  /** Position-feed x/y (1/10 m). Good only for *where along the lap* (docs/data-sources.md); null if absent. */
  readonly x: number | null;
  readonly y: number | null;
}

export interface Corner {
  readonly number: number;
  readonly distanceM: number;
}

export interface RaceControlMessage {
  readonly lap: number | null;
  readonly message: string;
}

/** Medians over the race session's weather samples (about one a minute). */
export interface RaceWeather {
  readonly trackTempC: number;
  readonly airTempC: number;
  readonly trackTempMinC: number;
  readonly trackTempMaxC: number;
  readonly samples: number;
}

export interface RaceSession {
  readonly year: number;
  readonly eventName: string;
  readonly circuitName: string;
  readonly dateIso: string;
  readonly totalLaps: number | null;
  readonly pitLossSec: number | null;
  readonly pitLossUnderScSec: number | null;
  readonly pitLossUnderVscSec: number | null;
  readonly drivers: readonly Driver[];
  readonly laps: readonly Lap[];
  readonly corners: readonly Corner[];
  readonly raceControl: readonly RaceControlMessage[];
  /** The Grand Prix's qualifying laps; null when the session is not available. */
  readonly qualifying: readonly QualifyingLap[] | null;
  /** Race-session weather from the timing feed; null when the source has none. */
  readonly weather: RaceWeather | null;
}

// ---------- Analysis output (what the web page consumes) ----------

export interface ClassificationRow {
  readonly driver: string;
  readonly finalPosition: number;
  readonly lapsCompleted: number;
  readonly finishSessionTimeSec: number | null;
  readonly status: string; // "Finished" | "+1 Lap" | "DNF"
  readonly positionAfterLap1: number | null;
  readonly positionsGained: number | null;
  readonly gapToWinnerSec: number | null; // only for lead-lap finishers, unserved penalties included
  readonly pitStops: number;
  /** Time penalties not served in a stop, added after the finish (s); 0 when none. */
  readonly postRacePenaltySec: number;
  /** The feed's finish time contradicts the order (a gap larger than the car behind): gap withheld. */
  readonly timingGlitch: boolean;
}

export interface Phase {
  readonly fromLap: number;
  readonly toLap: number;
  readonly family: TyreFamily;
}

export interface SwitchEntry {
  readonly driver: string;
  readonly switchOutLap: number; // first lap on the new tyre family
  readonly positionBefore: number | null;
  readonly positionAfter: number | null;
  readonly gapChangeSec: number | null; // change in gap to the field's median gap across the window (+ = lost time)
  readonly expectedGapChangeSec: number | null; // what the pre-window pace trend predicted
  readonly netGainVsFieldSec: number | null; // + = gained vs the field, after removing the pace trend
  readonly pitLaneSec: number | null; // pit entry to pit exit
  readonly pitLaneDeltaSec: number | null; // vs field median (+ = slower)
  readonly outLapDeltaSec: number | null; // out-lap time vs field median (+ = slower)
}

export interface SwitchLapGroup {
  readonly switchOutLap: number;
  readonly drivers: readonly string[];
  readonly meanNetGainSec: number;
}

/**
 * A change of conditions (e.g. inters -> slicks). The window spans from the lap before the first
 * switch to the lap after the last switch, so every driver's stop is inside it.
 */
export interface SwitchWindow {
  readonly fromFamily: TyreFamily;
  readonly toFamily: TyreFamily;
  readonly windowStartLap: number;
  readonly windowEndLap: number;
  readonly entries: readonly SwitchEntry[];
  readonly bySwitchLap: readonly SwitchLapGroup[];
  /** SC/VSC/red flag inside the window or its trend laps: bunching makes the comparison unreliable. */
  readonly neutralised: Neutralisation | null;
  /** False when no driver has enough laps before the window to compute a pace trend (e.g. a switch on lap 1). */
  readonly hasData: boolean;
}

export interface PaceRankingRow {
  readonly driver: string;
  readonly medianLapSec: number;
  readonly cleanLaps: number;
  readonly deltaToBestSec: number;
}

/** Why a driver is missing from the telemetry duel. A code, not prose: each locale words it (src/i18n). */
export type TelemetryGapReason =
  | { readonly code: 'no-timed-lap' }
  | { readonly code: 'source-unavailable'; readonly detail: string }
  | { readonly code: 'distance-mismatch'; readonly lengthM: number; readonly medianLengthM: number }
  | { readonly code: 'slower-than-107'; readonly lapTimeSec: number }
  | { readonly code: 'warped-profile'; readonly deviationPct: number };

export interface TelemetryGap {
  readonly driver: string;
  readonly reason: TelemetryGapReason;
}

/** One driver's fastest race lap, resampled onto the shared distance grid of a TelemetrySet. */
export interface DriverLapTrace {
  readonly lap: number;
  readonly lapTimeSec: number;
  readonly compound: Compound;
  readonly speedKmh: readonly number[]; // integer km/h per grid point
  readonly brake: string; // "0"/"1" per grid point (compact: ~400 points × 22 drivers per page)
  readonly timeSec: readonly number[]; // elapsed lap time at each grid point, millisecond precision
}

/** A stint's best lap (ROADMAP 2.2) on the same grid as the best laps, fetched per driver on demand. */
export interface StintLapTrace extends DriverLapTrace {
  readonly stint: number;
}

export interface TrackPath {
  readonly x: readonly number[];
  readonly y: readonly number[];
}

/**
 * Fastest race lap of every driver on one distance grid, so the page can compare any two drivers:
 * delta(d) = timeB(d) − timeA(d). Drivers whose telemetry could not be loaded are listed with the reason.
 */
export interface TelemetrySet {
  readonly stepM: number;
  readonly distanceM: readonly number[];
  readonly defaultPair: readonly [string, string] | null; // P1 × P2 when both are available
  readonly drivers: Readonly<Record<string, DriverLapTrace>>;
  /**
   * The track path on the same grid: median x/y of the drivers' laps, rounded to the feed's units.
   * One path for everyone on purpose: the feed puts every car on (almost) the same line, so it can
   * place a car *along* the lap, never show its line. null when the feed had no positions.
   */
  readonly path: TrackPath | null;
  readonly missing: readonly TelemetryGap[];
  /**
   * Best lap of each other stint per driver (the overall best is in `drivers`), sorted by lap.
   * Served as /data/telemetry/<year>/<slug>/<DRV>.json, not in the main telemetry file.
   */
  readonly stintLaps: Readonly<Record<string, readonly StintLapTrace[]>>;
  /** True when the race's public telemetry is too inconsistent to compare anyone (drivers is empty). */
  readonly unreliable: boolean;
}

// ---------- setup fingerprint (ROADMAP 2.11) ----------

export type CornerClass = 'slow' | 'medium' | 'fast';

export interface CornerReading {
  readonly number: number;
  readonly distanceM: number;
  /** Field-median minimum speed in the corner's segment, km/h. */
  readonly minSpeedKmh: number;
  /** null: taken flat out (the field slows by less than the threshold), left out of the times. */
  readonly cornerClass: CornerClass | null;
}

export interface SetupFingerprintEntry {
  readonly driver: string;
  /** Highest speed on the best lap (the trace, not the speed trap), km/h. */
  readonly topSpeedKmh: number;
  readonly topSpeedVsMedianKmh: number;
  /** Mean of the minimum speeds in fast corners; null when the track has too few. */
  readonly fastCornerMinKmh: number | null;
  readonly fastCornerMinVsMedianKmh: number | null;
  /** Time vs the field median summed over each class, rounded to 0.05 s; negative = gained. */
  readonly deltaSec: Readonly<Record<CornerClass, number | null>>;
}

export interface SetupFingerprint {
  readonly reference: 'field-median';
  readonly corners: readonly CornerReading[];
  readonly cornerCounts: Readonly<Record<CornerClass, number>>;
  readonly medianTopSpeedKmh: number;
  readonly medianFastCornerMinKmh: number | null;
  readonly entries: readonly SetupFingerprintEntry[];
}

// ---------- strategy (works for dry races too) ----------

export interface Stint {
  readonly stint: number;
  readonly compound: Compound;
  readonly fromLap: number;
  readonly toLap: number;
  readonly startTyreLife: number | null; // laps already on the set when fitted (0 = new)
}

export type Neutralisation = 'SC' | 'VSC' | 'RED';

export interface PitStop {
  readonly driver: string;
  readonly inLap: number;
  readonly fromCompound: Compound;
  readonly toCompound: Compound;
  readonly pitLaneSec: number | null;
  readonly deltaToMedianSec: number | null; // vs the reference median (green-flag stops if ≥ 3, else all stops); + = slower
  readonly underNeutralisation: Neutralisation | null;
  /** Pit-lane time far from the reference (< 0.7× or > 2×): garage repair or a timing glitch, not a normal stop. */
  readonly anomaly: 'long' | 'short' | null;
}

export type BattleOutcome = 'undercut' | 'undercut-failed' | 'overcut' | 'covered' | 'same-lap';

/** Two cars within a few seconds where one pits first and the other within the next laps. */
export interface PitBattle {
  readonly firstStopper: string;
  readonly secondStopper: string;
  readonly firstInLap: number;
  readonly secondInLap: number;
  readonly firstWasAhead: boolean;
  readonly gapBeforeSec: number; // first stopper relative to rival, + = first stopper behind
  readonly gapAfterSec: number;
  readonly firstStopperGainSec: number; // gapBefore - gapAfter
  readonly outcome: BattleOutcome;
  readonly comparedAtLap: number;
}

export type PenaltyReason =
  | 'leaving-track-advantage' | 'track-limits' | 'unsafe-rejoin' | 'causing-collision' | 'false-start'
  | 'pit-speeding' | 'unsafe-release' | 'forcing-off' | 'pit-lane' | 'yellow-flag' | 'safety-car'
  | 'erratic-driving' | 'change-of-direction' | 'blue-flags' | 'start-procedure' | 'race-director' | 'serving-penalty'
  /** The penalty names only an incident (no reason anywhere in the feed); rawReason holds the incident. */
  | 'incident'
  | 'other';

/** Race penalties grouped by driver, length and reason ("STR +5s ×3, track limits"). */
export interface PenaltyGroup {
  readonly driver: string;
  readonly seconds: number;
  /** Drive-through and stop-and-go without a length have seconds = 0. */
  readonly kind: 'time' | 'stop-go' | 'drive-through';
  readonly reason: PenaltyReason;
  /** Upstream wording, kept for 'other' so nothing is lost in translation. */
  readonly rawReason: string;
  readonly count: number;
}

/** Bump when the Debrief shape changes: the web build refuses datasets from another version. */
export const DEBRIEF_SCHEMA_VERSION = 21; // 21: timingOnly.conditions (weather, measured and estimated track temperature); 20: SeriesNote 'laps-from-csv'; 19: Stock Car qualifying order, SeriesNote 'results-revised-later'; 18: SeriesNote 'results-revised'; 17: weather (track/air temperature medians); 16: timingOnly.stewardsNotes; 15: timingOnly.race, startOrder, lapCountMismatches; 14: series, optional timingOnly (ADR 0016); 13: compoundPace, sectors; 12: classification timingGlitch; 11: unserved time penalties applied to the classification; 10: topSpeed.drivers (ties); 9: penalty kinds (drive-through) and reasons; 8: raceControl timeline; 7: tyreWear; 6: qualifying order; 5: telemetry.stintLaps (best lap per stint); 4: setupFingerprint; 3: telemetry.path (shared x/y for the ghost duel); 2: gapsToLeader is the gap to the lap leader

/** A fact about the series' rules that changes how a race reads. A code, not prose (src/i18n words it). */
export type SeriesNote =
  /** The race started from a grid that reversed the top N of qualifying (Stock Car sprint, Art. 8.2). */
  | { readonly code: 'inverted-grid'; readonly positions: number }
  /** The only published results are a revision by the sports court (STJD), issued on `issuedIso`. */
  | { readonly code: 'results-revised'; readonly issuedIso: string }
  /**
   * The STJD later revised these results; the page keeps the original sheet and links the revision.
   * `dropped`: cars the revision moved down (the others only moved up behind them); position null = not classified.
   */
  | { readonly code: 'results-revised-later'; readonly url: string; readonly dropped: readonly { readonly driver: string; readonly from: number | null; readonly to: number | null }[] }
  /** The laps come from the timing's CSV export (the lap PDF is not published): same table, no lap chart, so no start order. */
  | { readonly code: 'laps-from-csv' };

/** Analyses for series with timing sheets only (ADR 0016). Absent for F1, so F1 datasets don't change. */
export interface TimingOnlyAnalysis {
  /** Probable safety car, estimated from lap times (no race-control feed); null with too few timed laps. */
  readonly slowLaps: SlowLapEstimate | null;
  /** Pace drop per lap of stint: tyre wear and fuel burn together, not separable. */
  readonly stintPace: StintPaceDrop;
  readonly stintBestLaps: Readonly<Record<string, readonly StintBestLap[]>>;
  readonly notes: readonly SeriesNote[];
  /** Which race of the round: a sprint or the main race. */
  readonly race: { readonly round: number; readonly kind: 'sprint' | 'main' };
  /** Weather and track temperature over the race (ADR 0025 addendum); absent when nothing could be had. */
  readonly conditions?: RaceConditions;
  /**
   * Car codes in the order the timing recorded at the start (lap 0 of the source's own lap chart);
   * null when the source has no lap chart. Not the qualifying order: grid changes are already in it.
   */
  readonly startOrder: readonly string[] | null;
  /** Cars whose lap count differs between the lap-by-lap sheet and the classification (empty = none). */
  readonly lapCountMismatches: readonly { readonly driver: string; readonly lapSheet: number; readonly results: number | null }[];
  /** The stewards' notes printed on the results sheet, verbatim, one per note (empty = none printed). */
  readonly stewardsNotes: readonly string[];
}

export interface Debrief {
  readonly schemaVersion: typeof DEBRIEF_SCHEMA_VERSION;
  readonly series: Series;
  readonly meta: {
    readonly year: number;
    readonly eventName: string;
    readonly circuitName: string;
    readonly dateIso: string;
    readonly totalLaps: number | null;
    readonly pitLossSec: number | null;
    readonly pitLossUnderScSec: number | null;
    readonly pitLossUnderVscSec: number | null;
    readonly generatedAtIso: string;
    readonly source: string;
  };
  readonly drivers: readonly Driver[];
  readonly classification: readonly ClassificationRow[];
  readonly positionsByLap: Readonly<Record<string, readonly (number | null)[]>>;
  readonly lapTimes: Readonly<Record<string, readonly { lap: number; timeSec: number | null; compound: Compound }[]>>;
  /** Seconds behind whoever led at the end of each lap (≥ 0). */
  readonly gapsToLeader: Readonly<Record<string, readonly (number | null)[]>>;
  readonly phases: readonly Phase[];
  readonly rainByLap: readonly (boolean | null)[];
  readonly switchWindows: readonly SwitchWindow[];
  readonly stints: Readonly<Record<string, readonly Stint[]>>;
  readonly pitStops: readonly PitStop[];
  readonly pitBattles: readonly PitBattle[];
  readonly neutralisedLaps: readonly { readonly lap: number; readonly kind: Neutralisation }[];
  readonly dryPace: readonly PaceRankingRow[];
  readonly fastestLap: { readonly driver: string; readonly lap: number; readonly timeSec: number; readonly compound: Compound } | null;
  /** Speed-trap maximum and every driver who reached it (sorted by code). */
  readonly topSpeed: { readonly drivers: readonly string[]; readonly speedKmh: number } | null;
  readonly penalties: readonly PenaltyGroup[];
  readonly telemetry: TelemetrySet | null;
  readonly corners: readonly Corner[];
  /** null when the telemetry can't support it (see setup-fingerprint.ts gates). */
  readonly setupFingerprint: SetupFingerprint | null;
  /** Qualifying order (not the grid: penalties are not in the data); null without a qualifying session. */
  readonly qualifying: readonly QualifyingRow[] | null;
  /** Fuel-corrected wear per slick stint; null when the season's fuel allowance is not known. */
  readonly tyreWear: TyreWear | null;
  readonly weather: RaceWeather | null;
  /** Race-control messages that shaped the race (SC/VSC, investigations, penalties), per lap. */
  readonly raceControl: readonly RaceControlEvent[];
  /** New-tyre pace and wear per slick compound, net of drivers and fuel; null with < 2 fit compounds. */
  readonly compoundPace: CompoundPace | null;
  /** Best sectors and theoretical best laps; null when the feed has no sector times. */
  readonly sectors: SectorAnalysis | null;
  readonly timingOnly?: TimingOnlyAnalysis;
}
