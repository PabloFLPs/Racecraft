import { describe, expect, it } from 'vitest';
import { insightsOf, neutralPeriods } from './insights.ts';
import { DEBRIEF_SCHEMA_VERSION, type ClassificationRow, type Debrief, type PitStop } from './types.ts';

const row = (driver: string, finalPosition: number, extra: Partial<ClassificationRow> = {}): ClassificationRow => ({
  driver, finalPosition, lapsCompleted: 50, finishSessionTimeSec: null, status: 'Finished', positionAfterLap1: finalPosition,
  positionsGained: 0, gapToWinnerSec: finalPosition === 1 ? null : finalPosition * 2, pitStops: 1, postRacePenaltySec: 0, timingGlitch: false, ...extra,
});
const stop = (driver: string, inLap: number, extra: Partial<PitStop> = {}): PitStop => ({
  driver, inLap, fromCompound: 'MEDIUM', toCompound: 'HARD', pitLaneSec: 22, deltaToMedianSec: 0, underNeutralisation: null, anomaly: null, ...extra,
});
const debrief = (overrides: Partial<Debrief> = {}): Debrief => ({
  schemaVersion: DEBRIEF_SCHEMA_VERSION,
  series: 'f1',
  meta: { year: 2026, eventName: 'Test GP', circuitName: 'Test', dateIso: '2026-01-01T00:00:00', totalLaps: 50, pitLossSec: 22, pitLossUnderScSec: 12, pitLossUnderVscSec: 16, generatedAtIso: '', source: '' },
  drivers: [], classification: [row('AAA', 1), row('BBB', 2), row('CCC', 3, { positionAfterLap1: 9, positionsGained: 6 })],
  positionsByLap: {}, lapTimes: {}, gapsToLeader: {}, phases: [{ fromLap: 1, toLap: 50, family: 'slick' }], rainByLap: [], switchWindows: [],
  stints: { AAA: [{ stint: 1, compound: 'MEDIUM', fromLap: 1, toLap: 25, startTyreLife: 0 }, { stint: 2, compound: 'HARD', fromLap: 26, toLap: 50, startTyreLife: 0 }] },
  pitStops: [], pitBattles: [], neutralisedLaps: [], dryPace: [], fastestLap: null, topSpeed: null, penalties: [], telemetry: null, corners: [], setupFingerprint: null, qualifying: null, tyreWear: null, weather: null, raceControl: [], compoundPace: null, sectors: null,
  ...overrides,
});

describe('neutralPeriods', () => {
  it('merges consecutive laps of the same kind', () => {
    expect(neutralPeriods([{ lap: 3, kind: 'SC' }, { lap: 4, kind: 'SC' }, { lap: 5, kind: 'VSC' }, { lap: 9, kind: 'SC' }])).toEqual([
      { kind: 'SC', fromLap: 3, toLap: 4 }, { kind: 'VSC', fromLap: 5, toLap: 5 }, { kind: 'SC', fromLap: 9, toLap: 9 },
    ]);
  });
});

describe('insightsOf', () => {
  it('names everyone tied for second on dry pace', () => {
    const pace = (driver: string, deltaToBestSec: number) => ({ driver, medianLapSec: 90 + deltaToBestSec, deltaToBestSec, cleanLaps: 20 });
    const insights = insightsOf(debrief({ dryPace: [pace('AAA', 0), pace('BBB', 0.2), pace('CCC', 0.2), pace('DDD', 0.5)] }));
    expect(insights.find((insight) => insight.kind === 'dry-pace')).toMatchObject({ leader: 'AAA', second: ['BBB', 'CCC'], deltaSec: 0.2 });
  });

  it('opens with the win and the margin, then the biggest climber', () => {
    const [win, climber] = insightsOf(debrief());
    expect(win).toEqual({ kind: 'win', winner: 'AAA', runnerUp: 'BBB', third: 'CCC', marginSec: 4, finishedUnder: null, marginBeforeNeutralisationSec: null });
    expect(climber).toEqual({ kind: 'biggest-climber', climbers: [{ driver: 'CCC', fromPosition: 9, toPosition: 3 }], gained: 6 });
  });

  it('says when the race finished behind the safety car, with the gap before it', () => {
    const [win] = insightsOf(debrief({ neutralisedLaps: [{ lap: 49, kind: 'SC' }, { lap: 50, kind: 'SC' }], gapsToLeader: { BBB: Array.from({ length: 50 }, (_, i) => (i === 47 ? 32.5 : 1)) } }));
    expect(win).toMatchObject({ finishedUnder: 'SC', marginBeforeNeutralisationSec: 32.5 });
  });

  it('names a retirement from the front', () => {
    const insights = insightsOf(debrief({
      classification: [row('AAA', 1), row('BBB', 2), row('DDD', 3, { status: 'DNF', lapsCompleted: 47 })],
      positionsByLap: { DDD: Array.from({ length: 47 }, () => 3) },
    }));
    expect(insights.find((insight) => insight.kind === 'retirement')).toEqual({ kind: 'retirement', driver: 'DDD', lap: 48, position: 3 });
  });

  it('tells the safety-car story only when enough drivers used it, with the SC discount', () => {
    const neutralisedLaps = [{ lap: 20, kind: 'SC' as const }, { lap: 21, kind: 'SC' as const }];
    const sc = { underNeutralisation: 'SC' as const };
    const two = insightsOf(debrief({ neutralisedLaps, pitStops: [stop('AAA', 20, sc), stop('BBB', 21, sc)] }));
    expect(two.some((insight) => insight.kind === 'neutralised-stops')).toBe(false);
    const three = insightsOf(debrief({ neutralisedLaps, pitStops: [stop('AAA', 20, sc), stop('BBB', 21, sc), stop('CCC', 19, sc), stop('DDD', 19)] })); // DDD: green in-lap
    expect(three.find((insight) => insight.kind === 'neutralised-stops')).toEqual({ kind: 'neutralised-stops', period: { kind: 'SC', fromLap: 20, toLap: 21 }, stops: 3, savingSec: 10 });
  });

  it('counts each driver once, ignores red-flag tyre changes and shifts lapped cars to the leader lap', () => {
    const neutralisedLaps = [{ lap: 20, kind: 'SC' as const }, { lap: 21, kind: 'SC' as const }];
    const classification = [row('AAA', 1), row('BBB', 2), row('CCC', 3, { lapsCompleted: 48, gapToWinnerSec: null }), row('EEE', 4)];
    const insights = insightsOf(debrief({
      neutralisedLaps, classification,
      pitStops: [stop('AAA', 20, { underNeutralisation: 'SC' }), stop('AAA', 21, { underNeutralisation: 'SC' }), stop('BBB', 21, { underNeutralisation: 'RED' }), stop('CCC', 18, { underNeutralisation: 'SC' }), stop('EEE', 20, { underNeutralisation: 'SC' })],
    }));
    expect(insights.find((insight) => insight.kind === 'neutralised-stops')).toMatchObject({ stops: 3 }); // AAA, CCC (L18 + 2 laps down), EEE
  });

  it('tells SC → red flag → SC as one incident, with who had already stopped (Mexico City 2026)', () => {
    const neutralisedLaps = [{ lap: 44, kind: 'SC' as const }, { lap: 45, kind: 'RED' as const }, { lap: 46, kind: 'SC' as const }, { lap: 60, kind: 'SC' as const }];
    const insights = insightsOf(debrief({ neutralisedLaps, pitStops: [stop('AAA', 44, { underNeutralisation: 'SC' }), stop('BBB', 44, { underNeutralisation: 'SC' }), stop('CCC', 43), stop('AAA', 45, { underNeutralisation: 'RED' })] }));
    expect(insights.filter((insight) => insight.kind === 'neutralised-stops')).toEqual([]); // the SC on L44 is part of the incident
    expect(insights.find((insight) => insight.kind === 'red-flag')).toEqual({
      kind: 'red-flag',
      incidents: [{ redFromLap: 45, redToLap: 45, before: { kind: 'SC', fromLap: 44, toLap: 44 }, after: { kind: 'SC', fromLap: 46, toLap: 46 }, stoppedBefore: 2 }], // CCC pitted on a green in-lap
    });
  });

  it('calls out a slow green-flag stop but never a garage visit', () => {
    const insights = insightsOf(debrief({ pitStops: [stop('AAA', 1, { pitLaneSec: 40, deltaToMedianSec: 18 }), stop('BBB', 30, { pitLaneSec: 28, deltaToMedianSec: 6 }), stop('CCC', 31, { pitLaneSec: 300, deltaToMedianSec: 278, anomaly: 'long' })] }));
    expect(insights.find((insight) => insight.kind === 'costly-stop')).toEqual({ kind: 'costly-stop', driver: 'BBB', lap: 30, pitLaneSec: 28, deltaSec: 6 });
  });

  it('summarises a one-phase race by its most common strategy', () => {
    expect(insightsOf(debrief()).find((insight) => insight.kind === 'common-strategy')).toEqual({ kind: 'common-strategy', stops: 1, drivers: 3, winnerStops: 1, winnerCompounds: ['MEDIUM', 'HARD'], winnerRedFlagChange: false });
  });
});
