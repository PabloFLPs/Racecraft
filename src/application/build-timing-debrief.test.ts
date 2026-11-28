import { describe, expect, it } from 'vitest';
import type { TimingLap } from '../core/race/timing.ts';
import { DEBRIEF_SCHEMA_VERSION } from '../core/race/types.ts';
import { DebriefError } from './build-debrief.ts';
import { buildTimingDebrief, displayName, NEUTRAL_COLOR, TEAM_PALETTE, type TimingRaceInput } from './build-timing-debrief.ts';

const GENERATED = new Date('2026-11-24T00:00:00Z');

/** Three cars, 6 laps: A wins after pitting on lap 3, B is a lap down, C stops after 2 laps. */
function laps(): TimingLap[] {
  const out: TimingLap[] = [];
  const add = (driver: string, times: readonly number[], pitLap: number | null, startOffset: number) => {
    let clock = 1000 + startOffset;
    times.forEach((time, index) => {
      clock += time;
      out.push({ driver, lap: index + 1, timeSec: time, pit: index + 1 === pitLap, sectorsSec: [time * 0.3, time * 0.25, time * 0.45], crossingSec: clock });
    });
  };
  add('73', [86, 82, 110, 85, 82.2, 82.4], 3, 0);
  add('38', [86.5, 82.5, 82.6, 112, 86, 83], 4, 0.5);
  add('21', [87, 83], null, 1);
  return out;
}

function input(overrides: Partial<TimingRaceInput> = {}): TimingRaceInput {
  return {
    series: 'stock-car', year: 2026, round: 1, kind: 'sprint', eventName: '1ª Etapa Stock Car Pro Series', circuitName: 'Curvelo', dateIso: '2026-03-07', source: 'Chronon',
    entries: [{ code: '73', name: 'ENZO ELIAS', team: 'AMATTHEIS/TMG' }, { code: '38', name: 'GAETANO DI MAURO', team: 'TEAM RC' }, { code: '21', name: 'THIAGO CAMILO', team: 'TEAM RC' }],
    results: [
      { code: '73', position: 1, laps: 6, totalTimeSec: 527.6, pitStops: 1, classified: true },
      { code: '38', position: 2, laps: 6, totalTimeSec: 533.1, pitStops: 1, classified: true },
      { code: '21', position: null, laps: 2, totalTimeSec: 170, pitStops: 0, classified: false },
    ],
    session: { series: 'stock-car', laps: laps() },
    startOrder: ['38', '73', '21'],
    notes: [{ code: 'inverted-grid', positions: 12 }],
    lapCountMismatches: [],
    stewardsNotes: ['#73 - ADVERTÊNCIA'],
    ...overrides,
  };
}

describe('buildTimingDebrief', () => {
  it('classifies from the results: gaps from total times, places gained from the start order, not-classified last', () => {
    const debrief = buildTimingDebrief(input(), GENERATED);
    expect(debrief.schemaVersion).toBe(DEBRIEF_SCHEMA_VERSION);
    expect(debrief.series).toBe('stock-car');
    expect(debrief.classification.map((row) => [row.driver, row.finalPosition, row.status, row.gapToWinnerSec, row.positionsGained, row.pitStops])).toEqual([
      ['73', 1, 'Finished', 0, 1, 1],
      ['38', 2, 'Finished', 5.5, -1, 1],
      ['21', 3, 'NC', null, null, 0],
    ]);
    expect(debrief.meta.totalLaps).toBe(6);
  });

  it('a disqualified car is listed after the not-classified ones, with status DQ and no gap', () => {
    const results = [
      { code: '38', position: null, laps: 6, totalTimeSec: 520, pitStops: 1, classified: false, disqualified: true },
      { code: '73', position: 1, laps: 6, totalTimeSec: 527.6, pitStops: 1, classified: true },
      { code: '21', position: null, laps: 2, totalTimeSec: 170, pitStops: 0, classified: false },
    ];
    const debrief = buildTimingDebrief(input({ results }), GENERATED);
    expect(debrief.classification.map((row) => [row.driver, row.finalPosition, row.status, row.gapToWinnerSec, row.positionsGained])).toEqual([
      ['73', 1, 'Finished', 0, 1],
      ['21', 2, 'NC', null, null],
      ['38', 3, 'DQ', null, null],
    ]);
  });

  it('takes positions and gaps from the line crossings, stints and stops from the pit laps, with no compounds', () => {
    const debrief = buildTimingDebrief(input(), GENERATED);
    expect(debrief.positionsByLap['73']?.slice(0, 4)).toEqual([1, 1, 2, 1]);
    expect(debrief.classification[0]?.positionAfterLap1).toBe(1);
    expect(debrief.stints['73']).toEqual([{ stint: 1, fromLap: 1, toLap: 3, compound: 'UNKNOWN', startTyreLife: null }, { stint: 2, fromLap: 4, toLap: 6, compound: 'UNKNOWN', startTyreLife: null }]);
    expect(debrief.pitStops.map((stop) => [stop.driver, stop.inLap, stop.pitLaneSec])).toEqual([['73', 3, null], ['38', 4, null]]);
    expect(debrief.fastestLap).toMatchObject({ driver: '73', lap: 2, timeSec: 82 });
  });

  it('leaves every F1-only block empty or null', () => {
    const debrief = buildTimingDebrief(input(), GENERATED);
    expect([debrief.telemetry, debrief.qualifying, debrief.tyreWear, debrief.compoundPace, debrief.setupFingerprint, debrief.topSpeed]).toEqual([null, null, null, null, null, null]);
    expect([debrief.phases, debrief.raceControl, debrief.penalties, debrief.switchWindows, debrief.neutralisedLaps, debrief.pitBattles, debrief.dryPace]).toEqual([[], [], [], [], [], [], []]);
  });

  it('keeps the timing-only block: notes, race kind, start order and any lap-count mismatch', () => {
    const mismatch = { driver: '21', lapSheet: 2, results: 3 };
    const timing = buildTimingDebrief(input({ lapCountMismatches: [mismatch] }), GENERATED).timingOnly;
    expect(timing).toMatchObject({ notes: [{ code: 'inverted-grid', positions: 12 }], race: { round: 1, kind: 'sprint' }, startOrder: ['38', '73', '21'], lapCountMismatches: [mismatch], stewardsNotes: ['#73 - ADVERTÊNCIA'] });
  });

  it('colours teams in the order of their best finish; teammates share one; names lose only their capitals', () => {
    const drivers = buildTimingDebrief(input(), GENERATED).drivers;
    expect(drivers.map((driver) => [driver.code, driver.firstName, driver.lastName, driver.teamColor])).toEqual([
      ['73', 'Enzo', 'Elias', TEAM_PALETTE[0]],
      ['38', 'Gaetano', 'Di Mauro', TEAM_PALETTE[1]],
      ['21', 'Thiago', 'Camilo', TEAM_PALETTE[1]],
    ]);
  });

  it('follows a given team order, so a team keeps its colour across the races of a round', () => {
    const drivers = buildTimingDebrief(input({ teamOrder: ['TEAM RC', 'AMATTHEIS/TMG'] }), GENERATED).drivers;
    expect(drivers.find((driver) => driver.code === '38')?.teamColor).toBe(TEAM_PALETTE[0]);
    expect(drivers.find((driver) => driver.code === '73')?.teamColor).toBe(TEAM_PALETTE[1]);
  });

  it('gives teams past the palette the neutral colour instead of a generated hue', () => {
    const entries = Array.from({ length: TEAM_PALETTE.length + 1 }, (_, index) => ({ code: String(index + 1), name: `DRIVER ${index + 1}`, team: `TEAM ${index + 1}` }));
    const results = entries.map((entry, index) => ({ code: entry.code, position: index + 1, laps: 1, totalTimeSec: 90 + index, pitStops: 0, classified: true }));
    const session = { series: 'stock-car' as const, laps: entries.map((entry, index) => ({ driver: entry.code, lap: 1, timeSec: 90 + index, pit: false, crossingSec: 90 + index })) };
    const drivers = buildTimingDebrief(input({ entries, results, session, startOrder: null }), GENERATED).drivers;
    expect(drivers.at(-1)?.teamColor).toBe(NEUTRAL_COLOR);
  });

  it('throws a DebriefError without laps or without a classified car', () => {
    expect(() => buildTimingDebrief(input({ session: { series: 'stock-car', laps: [] } }), GENERATED)).toThrow(DebriefError);
    expect(() => buildTimingDebrief(input({ results: input().results.map((row) => ({ ...row, classified: false, position: null })) }), GENERATED)).toThrow(DebriefError);
  });
});

describe('displayName', () => {
  it('changes case only', () => {
    expect(['NELSON PIQUET JR', 'VALDA-CAVALEIRO', 'CACA BUENO'].map(displayName)).toEqual(['Nelson Piquet Jr', 'Valda-Cavaleiro', 'Caca Bueno']);
  });
});
