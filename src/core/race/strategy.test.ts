import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import { neutralisationOf, neutralisedLaps, pitBattles, pitStopCounts, pitStops, stintsByDriver, undercutValue } from './strategy.ts';
import type { PitBattle } from './types.ts';
import { buildSession, repeat } from './test-fixtures.ts';

const medium = (n: number) => repeat(0, n).map(() => 'MEDIUM' as const);
const hard = (n: number) => repeat(0, n).map(() => 'HARD' as const);

describe('neutralisationOf', () => {
  it('maps FastF1 track status codes', () => {
    assert.equal(neutralisationOf('1'), null);
    assert.equal(neutralisationOf('2'), null); // yellow flag only
    assert.equal(neutralisationOf('124'), 'SC');
    assert.equal(neutralisationOf('67'), 'VSC');
    assert.equal(neutralisationOf('45'), 'RED');
  });
});

describe('stints and pit stops', () => {
  const session = buildSession([
    { driver: 'AAA', lapTimes: [...repeat(80, 10), 100, ...repeat(79, 9)], compounds: [...medium(11), ...hard(9)], pits: [{ inLap: 11, pitLaneSec: 22 }] },
    { driver: 'BBB', lapTimes: [...repeat(80, 12), 100, ...repeat(79, 7)], compounds: [...medium(13), ...hard(7)], pits: [{ inLap: 13, pitLaneSec: 30 }], startOffsetSec: 3 },
  ]);
  const stops = pitStops(session);

  it('splits stints at compound changes', () => {
    const stints = stintsByDriver(session)['AAA']!;
    assert.deepEqual(stints.map((s) => [s.compound, s.fromLap, s.toLap]), [['MEDIUM', 1, 11], ['HARD', 12, 20]]);
  });
  it('measures pit-lane time and compares it with the median', () => {
    const aaa = stops.find((stop) => stop.driver === 'AAA')!;
    const bbb = stops.find((stop) => stop.driver === 'BBB')!;
    assert.equal(aaa.inLap, 11);
    assert.ok(Math.abs((aaa.pitLaneSec ?? 0) - 22) < 1e-9);
    assert.ok(Math.abs((bbb.pitLaneSec ?? 0) - 30) < 1e-9);
    assert.equal(bbb.deltaToMedianSec, null); // two stops are not enough for a reference median
  });
});

describe('pit stop anomalies', () => {
  it('flags a garage repair and keeps it out of the battles', () => {
    const cars = ['AAA', 'BBB', 'CCC', 'DDD'].map((driver, index) => ({
      driver,
      lapTimes: [...repeat(80, 9), 100, ...repeat(79, 10)],
      compounds: [...medium(10), ...hard(10)],
      pits: [{ inLap: 10, pitLaneSec: driver === 'DDD' ? 300 : 22 + index * 0.1 }],
      startOffsetSec: index * 1.2,
    }));
    const stops = pitStops(buildSession(cars));
    assert.equal(stops.find((stop) => stop.driver === 'DDD')!.anomaly, 'long');
    assert.equal(stops.filter((stop) => stop.anomaly === null).length, 3);
    assert.deepEqual(pitStopCounts(stops), { AAA: 1, BBB: 1, CCC: 1, DDD: 1 });
  });
  it('uses no median with fewer than 3 timed stops', () => {
    const stops = pitStops(buildSession([{ driver: 'AAA', lapTimes: [...repeat(80, 9), 100, ...repeat(79, 10)], compounds: [...medium(10), ...hard(10)], pits: [{ inLap: 10, pitLaneSec: 22 }] }]));
    assert.equal(stops[0]!.deltaToMedianSec, null);
    assert.equal(stops[0]!.anomaly, null);
  });
});

describe('pitBattles', () => {
  it('detects a successful undercut', () => {
    // BBB is 1.5 s behind AAA, pits first (lap 10) and gains on fresh tyres while AAA stays out on old ones.
    const session = buildSession([
      { driver: 'AAA', lapTimes: [...repeat(80, 9), 81, 82, 83, 100, ...repeat(78, 7)], compounds: [...medium(13), ...hard(7)], pits: [{ inLap: 13, pitLaneSec: 22 }] },
      { driver: 'BBB', lapTimes: [...repeat(80, 9), 100, ...repeat(78, 10)], compounds: [...medium(10), ...hard(10)], pits: [{ inLap: 10, pitLaneSec: 22 }], startOffsetSec: 1.5 },
    ]);
    const battles = pitBattles(session, pitStops(session));
    assert.equal(battles.length, 1);
    const [battle] = battles;
    assert.equal(battle!.firstStopper, 'BBB');
    assert.equal(battle!.outcome, 'undercut');
    assert.ok(Math.abs(battle!.gapBeforeSec - 1.5) < 1e-9);
    assert.ok(battle!.gapAfterSec < 0);
  });

  it('ignores weather calls (inters to slicks), which belong to the switch-window analysis', () => {
    const inter = (n: number) => repeat(0, n).map(() => 'INTERMEDIATE' as const);
    const session = buildSession([
      { driver: 'AAA', lapTimes: [...repeat(90, 12), 110, ...repeat(80, 7)], compounds: [...inter(13), ...medium(7)], pits: [{ inLap: 13, pitLaneSec: 22 }] },
      { driver: 'BBB', lapTimes: [...repeat(90, 9), 110, ...repeat(80, 10)], compounds: [...inter(10), ...medium(10)], pits: [{ inLap: 10, pitLaneSec: 22 }], startOffsetSec: 1.5 },
    ]);
    assert.equal(pitBattles(session, pitStops(session)).length, 0);
  });

  it('ignores stops under a safety car', () => {
    const status = repeat(0, 20).map((_, index) => (index === 9 || index === 10 ? '14' : '1'));
    const session = buildSession([
      { driver: 'AAA', lapTimes: [...repeat(80, 12), 100, ...repeat(78, 7)], compounds: [...medium(13), ...hard(7)], pits: [{ inLap: 13, pitLaneSec: 22 }], trackStatus: status },
      { driver: 'BBB', lapTimes: [...repeat(80, 9), 100, ...repeat(78, 10)], compounds: [...medium(10), ...hard(10)], pits: [{ inLap: 10, pitLaneSec: 22 }], startOffsetSec: 1.5, trackStatus: status },
    ]);
    assert.equal(pitBattles(session, pitStops(session)).length, 0);
    assert.deepEqual(neutralisedLaps(session, 'AAA').map((entry) => entry.lap), [10, 11]);
  });
});

describe('undercutValue', () => {
  const battle = (gain: number, outcome: PitBattle['outcome'] = 'undercut'): PitBattle => ({
    firstStopper: 'AAA', secondStopper: 'BBB', firstInLap: 20, secondInLap: 22, firstWasAhead: false,
    gapBeforeSec: 1, gapAfterSec: 1 - gain, firstStopperGainSec: gain, outcome, comparedAtLap: 24,
  });
  it('is the median gain of whoever stopped first, same-lap stops left out', () => {
    expect(undercutValue([battle(1.2), battle(-0.4, 'undercut-failed'), battle(2.0), battle(9, 'same-lap')])).toEqual({ battles: 3, medianGainSec: 1.2, minGainSec: -0.4, maxGainSec: 2 });
  });
  it('needs two duels', () => {
    expect(undercutValue([battle(1.2)])).toBeNull();
  });
});
