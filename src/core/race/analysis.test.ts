import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import { analyseSwitchWindow, buildTelemetrySet, classify, sharedPath, stintBestLaps, stintLapTrace, topSpeed, flagTimingGlitches, detectPhases, dryPaceRanking, gapsToLeader, gapsToVirtualLeader, median, positionsByLap, tyreFamilyOf } from './analysis.ts';
import { buildSession, repeat } from './test-fixtures.ts';

describe('median', () => {
  it('handles odd, even and empty inputs', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), null);
  });
});

describe('tyreFamilyOf', () => {
  it('groups compounds into families', () => {
    assert.equal(tyreFamilyOf('MEDIUM'), 'slick');
    assert.equal(tyreFamilyOf('INTERMEDIATE'), 'inter');
    assert.equal(tyreFamilyOf('WET'), 'wet');
  });
});

describe('classify', () => {
  const session = buildSession([
    { driver: 'AAA', lapTimes: repeat(80, 10) },
    { driver: 'BBB', lapTimes: repeat(80.5, 10) },
    { driver: 'CCC', lapTimes: repeat(90, 9) }, // lapped: crosses the line after the winner finishes
    { driver: 'DDD', lapTimes: repeat(80, 4) }, // retired after lap 4
  ]);
  const rows = classify(session);

  it('orders by laps completed, then position', () => {
    assert.deepEqual(rows.map((row) => row.driver), ['AAA', 'BBB', 'CCC', 'DDD']);
  });
  it('computes the gap to the winner for lead-lap cars', () => {
    assert.ok(Math.abs((rows[1]!.gapToWinnerSec ?? 0) - 5) < 1e-9);
    assert.equal(rows[2]!.gapToWinnerSec, null);
  });
  it('classifies a car with no timed lap at all as retired, not lapped', () => {
    const base = buildSession([
      { driver: 'AAA', lapTimes: repeat(80, 10) },
      { driver: 'ZZZ', lapTimes: [80] }, // out on lap 1: the lap exists but has no time
    ]);
    const withoutTime = { ...base, laps: base.laps.map((lap) => (lap.driver === 'ZZZ' ? { ...lap, timeSec: null, sessionTimeEndSec: null } : lap)) };
    const zzz = classify(withoutTime).find((row) => row.driver === 'ZZZ');
    assert.equal(zzz?.status, 'DNF');
    assert.equal(zzz?.lapsCompleted, 0);
  });
  it('does not count a retirement lap without a time as completed', () => {
    const base = buildSession([
      { driver: 'AAA', lapTimes: repeat(80, 10) },
      { driver: 'BBB', lapTimes: repeat(81, 10) }, // slower, but completes all 10 laps
      { driver: 'CCC', lapTimes: repeat(80.5, 10) }, // retires during lap 10 (no time on it)
    ]);
    const retired = { ...base, laps: base.laps.map((lap) => (lap.driver === 'CCC' && lap.lap === 10 ? { ...lap, timeSec: null } : lap)) };
    const order = classify(retired);
    const ccc = order.find((row) => row.driver === 'CCC')!;
    assert.equal(ccc.lapsCompleted, 9);
    assert.equal(ccc.status, 'DNF');
    assert.ok(order.findIndex((row) => row.driver === 'BBB') < order.findIndex((row) => row.driver === 'CCC'));
  });
  it('does not count red-flag tyre changes as pit stops', () => {
    const status = repeat(0, 10).map((_, index) => (index === 2 ? '5' : '1'));
    const compounds = repeat(0, 10).map((_, index) => (index < 3 ? 'MEDIUM' as const : 'HARD' as const));
    const redFlag = classify(buildSession([{ driver: 'AAA', lapTimes: repeat(80, 10), compounds, trackStatus: status }]));
    assert.equal(redFlag[0]!.pitStops, 0);
  });
  it('tells a lapped car from a retirement', () => {
    assert.equal(rows[2]!.status, '+1 Lap');
    assert.equal(rows[3]!.status, 'DNF');
    assert.equal(rows[3]!.positionsGained, null);
  });
});

describe('detectPhases', () => {
  it('finds inter -> slick and merges a short blip', () => {
    const compounds = [...repeat(0, 6).map(() => 'INTERMEDIATE' as const), ...repeat(0, 9).map(() => 'SOFT' as const)];
    const session = buildSession([
      { driver: 'AAA', lapTimes: repeat(80, 15), compounds },
      { driver: 'BBB', lapTimes: repeat(80, 15), compounds },
      // One car alone on slicks at lap 3 must not create a phase.
      { driver: 'CCC', lapTimes: repeat(80, 15), compounds: compounds.map((c, i) => (i === 2 ? 'SOFT' : c)) },
    ]);
    const phases = detectPhases(session, 15);
    assert.deepEqual(
      phases.map((phase) => [phase.family, phase.fromLap, phase.toLap]),
      [
        ['inter', 1, 6],
        ['slick', 7, 15],
      ],
    );
  });
});

describe('analyseSwitchWindow', () => {
  // Two identical cars; BBB stops one lap later and loses 4 s more on track while doing so.
  const inter = (n: number) => repeat(0, n).map(() => 'INTERMEDIATE' as const);
  const soft = (n: number) => repeat(0, n).map(() => 'SOFT' as const);
  const session = buildSession([
    { driver: 'AAA', lapTimes: [...repeat(90, 9), 110, ...repeat(80, 10)], compounds: [...inter(10), ...soft(10)], pits: [{ inLap: 10, pitLaneSec: 24 }] },
    { driver: 'BBB', lapTimes: [...repeat(90, 10), 114, ...repeat(80, 9)], compounds: [...inter(11), ...soft(9)], pits: [{ inLap: 11, pitLaneSec: 24 }], startOffsetSec: 1 },
    { driver: 'CCC', lapTimes: [...repeat(90, 9), 110, ...repeat(80, 10)], compounds: [...inter(10), ...soft(10)], pits: [{ inLap: 10, pitLaneSec: 24 }], startOffsetSec: 2 },
  ]);
  const phases = detectPhases(session, 20);
  const gaps = gapsToLeader(session, 'AAA', 20);
  const positions = positionsByLap(session, 20);
  const maybeWindow = analyseSwitchWindow(session, phases[0]!, phases[1]!, gaps, positions);
  assert.ok(maybeWindow !== null);
  const window = maybeWindow;

  it('detects the switch laps and the window', () => {
    const byDriver = Object.fromEntries(window.entries.map((entry) => [entry.driver, entry]));
    assert.equal(byDriver['AAA']!.switchOutLap, 11);
    assert.equal(byDriver['BBB']!.switchOutLap, 12);
    assert.equal(window.windowStartLap, 9);
    assert.equal(window.windowEndLap, 13);
  });
  it('scores against a virtual leader, so the eventual winner is not a fixed zero', () => {
    const virtual = gapsToVirtualLeader(session, 20);
    assert.ok(Object.values(virtual).every((series) => series.every((gap) => gap === null || gap >= 0)));
    assert.equal(window.neutralised, null);
    assert.equal(window.hasData, true);
  });
  it('ranks the late stopper last, with a negative net gain', () => {
    const last = window.entries[window.entries.length - 1]!;
    assert.equal(last.driver, 'BBB');
    assert.ok((last.netGainVsFieldSec ?? 0) < -10, `expected a clear loss, got ${last.netGainVsFieldSec}`);
  });
});

describe('buildTelemetrySet', () => {
  // Constant-speed laps: A at 50 m/s, B at 47 m/s over 1,000 m (B's lap is ~1.3 s slower, within 107%).
  const lap = (speedMs: number, length = 1000) =>
    Array.from({ length: length / 20 + 1 }, (_, i) => ({ distanceM: i * 20, timeSec: (i * 20) / speedMs, speedKmh: speedMs * 3.6, throttlePct: 100, brake: i % 10 === 0, gear: 7, x: i * 200, y: 0 }));
  const set = buildTelemetrySet(
    [
      { driver: 'AAA', lap: 5, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) },
      { driver: 'BBB', lap: 7, lapTimeSec: 21.3, compound: 'HARD', samples: lap(47, 980) },
    ],
    ['AAA', 'BBB'],
    [{ driver: 'CCC', reason: { code: 'source-unavailable' as const, detail: 'HTTP 404' } }],
  );

  it('puts every driver on one grid that stops at the shortest lap', () => {
    assert.ok(set !== null);
    assert.equal(set.distanceM[set.distanceM.length - 1], 980);
    assert.equal(set.drivers['AAA']!.timeSec.length, set.distanceM.length);
    assert.equal(set.drivers['BBB']!.brake.length, set.distanceM.length);
  });
  it('lets the page compute any delta from elapsed times', () => {
    const index = set!.distanceM.indexOf(500);
    const delta = set!.drivers['BBB']!.timeSec[index]! - set!.drivers['AAA']!.timeSec[index]!;
    assert.ok(Math.abs(delta - (500 / 47 - 500 / 50)) < 0.002);
  });
  it('drops a lap with a broken distance channel instead of shrinking everyone\'s grid', () => {
    const broken = buildTelemetrySet(
      [
        { driver: 'AAA', lap: 1, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) },
        { driver: 'BBB', lap: 1, lapTimeSec: 21.3, compound: 'SOFT', samples: lap(47) },
        { driver: 'CCC', lap: 1, lapTimeSec: 20.6, compound: 'SOFT', samples: lap(48.5, 500) },
      ],
      null,
      [],
    );
    assert.equal(broken!.distanceM.at(-1), 1000);
    assert.equal(broken!.drivers['CCC'], undefined);
    assert.equal(broken!.missing[0]!.reason.code, 'distance-mismatch');
  });
  it('drops a lap whose elapsed-time profile is warped, and flags a race where nobody is consistent', () => {
    // Same length and lap time, but the time is spent in a different place: a warped distance channel.
    const warped = lap(50).map((sample) => ({ ...sample, timeSec: 20 * (sample.distanceM / 1000) ** 2 }));
    const warpedSet = buildTelemetrySet(
      [
        { driver: 'AAA', lap: 1, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) },
        { driver: 'BBB', lap: 1, lapTimeSec: 21.3, compound: 'SOFT', samples: lap(47) },
        { driver: 'CCC', lap: 1, lapTimeSec: 20, compound: 'SOFT', samples: warped },
      ],
      null,
      [],
    );
    assert.equal(warpedSet!.drivers['CCC'], undefined);
    assert.equal(warpedSet!.missing[0]!.reason.code, 'warped-profile');
    assert.equal(warpedSet!.unreliable, false);
  });
  it('excludes a best lap set in other conditions (slower than 107%)', () => {
    const wetSet = buildTelemetrySet(
      [
        { driver: 'AAA', lap: 1, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) },
        { driver: 'BBB', lap: 1, lapTimeSec: 21, compound: 'SOFT', samples: lap(47.6) },
        { driver: 'WET', lap: 1, lapTimeSec: 25, compound: 'INTERMEDIATE', samples: lap(40) },
      ],
      null,
      [],
    );
    assert.equal(wetSet!.drivers['WET'], undefined);
    assert.equal(wetSet!.missing[0]!.reason.code, 'slower-than-107');
  });
  it('keeps the default pair only when both drivers are present, and reports missing drivers', () => {
    assert.deepEqual(set!.defaultPair, ['AAA', 'BBB']);
    assert.deepEqual(set!.missing, [{ driver: 'CCC', reason: { code: 'source-unavailable' as const, detail: 'HTTP 404' } }]);
    assert.equal(buildTelemetrySet([{ driver: 'AAA', lap: 1, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) }], ['AAA', 'ZZZ'], [])!.defaultPair, null);
  });
});

describe('dryPaceRanking', () => {
  it('never counts lap 1, even when the dry phase starts there', () => {
    const session = buildSession([
      { driver: 'AAA', lapTimes: repeat(80, 8) },
      { driver: 'BBB', lapTimes: repeat(81, 8) },
    ]);
    const rows = dryPaceRanking(session, { fromLap: 1, toLap: 8, family: 'slick' }, new Set(['AAA', 'BBB']));
    assert.deepEqual(rows.map((row) => [row.driver, row.cleanLaps]), [['AAA', 7], ['BBB', 7]]);
  });
});

describe('sharedPath', () => {
  const sample = (distanceM: number, y: number | null) => ({ distanceM, timeSec: distanceM / 50, speedKmh: 180, throttlePct: 100, brake: false, gear: 7, x: y === null ? null : distanceM * 10, y });
  const lap = (driver: string, y: number | null) => ({ driver, lap: 1, lapTimeSec: 20, compound: 'SOFT' as const, samples: [sample(0, y), sample(100, y)] });

  it('takes the median position of the drivers, so one glitched lap does not bend the path', () => {
    const path = sharedPath([lap('AAA', 0), lap('BBB', 2), lap('CCC', 500)], [0, 50, 100]);
    assert.deepEqual(path, { x: [0, 500, 1000], y: [2, 2, 2] });
  });

  it('ignores laps without positions and is null when nobody has them', () => {
    assert.deepEqual(sharedPath([lap('AAA', 4), lap('BBB', null)], [0, 100])?.y, [4, 4]);
    assert.equal(sharedPath([lap('AAA', null)], [0, 100]), null);
  });
});

describe('best lap per stint (ROADMAP 2.2)', () => {
  const lap = (speedMs: number, length = 1000) =>
    Array.from({ length: length / 20 + 1 }, (_, i) => ({ distanceM: i * 20, timeSec: (i * 20) / speedMs, speedKmh: speedMs * 3.6, throttlePct: 100, brake: false, gear: 7, x: null, y: null }));
  const base = buildTelemetrySet(
    [
      { driver: 'AAA', lap: 5, lapTimeSec: 20, compound: 'SOFT', samples: lap(50) },
      { driver: 'BBB', lap: 7, lapTimeSec: 21.3, compound: 'HARD', samples: lap(47) },
      { driver: 'CCC', lap: 9, lapTimeSec: 20.6, compound: 'HARD', samples: lap(48.5) },
    ],
    null,
    [],
  )!;

  it('picks each stint\'s fastest green, non-pit lap, never lap 1 or the overall best', () => {
    // Stint 1 laps 1–4 (lap 4 = in-lap), stint 2 laps 5–8 (lap 5 = out-lap); lap 7 under SC.
    const session = buildSession([{
      driver: 'AAA',
      lapTimes: [80, 90, 91, 70, 95, 89, 85, 88],
      compounds: ['SOFT', 'SOFT', 'SOFT', 'SOFT', 'HARD', 'HARD', 'HARD', 'HARD'],
      pits: [{ inLap: 4, pitLaneSec: 22 }],
      trackStatus: ['1', '1', '1', '1', '1', '1', '4', '1'],
    }]);
    const picked = stintBestLaps(session, 'AAA', null).map((l) => l.lap);
    assert.deepEqual(picked, [2, 8]);
    assert.deepEqual(stintBestLaps(session, 'AAA', 8).map((l) => l.lap), [2]);
  });
  it('puts a stint lap on the set\'s grid with its stint number', () => {
    const fitted = stintLapTrace(base, { driver: 'AAA', lap: 30, lapTimeSec: 20.4, compound: 'HARD', samples: lap(49) }, 2);
    assert.ok(fitted.ok);
    if (fitted.ok) {
      assert.equal(fitted.trace.stint, 2);
      assert.equal(fitted.trace.timeSec.length, base.distanceM.length);
    }
  });
  it('rejects a stint lap that is short, too long or warped', () => {
    const short = stintLapTrace(base, { driver: 'AAA', lap: 30, lapTimeSec: 20, compound: 'HARD', samples: lap(50, 900) }, 2);
    assert.deepEqual(short, { ok: false, reason: 'too-short' });
    const long = stintLapTrace(base, { driver: 'AAA', lap: 30, lapTimeSec: 22, compound: 'HARD', samples: lap(50, 1100) }, 2);
    assert.deepEqual(long, { ok: false, reason: 'length-mismatch' });
    const warped = lap(50).map((sample) => ({ ...sample, timeSec: 20 * (sample.distanceM / 1000) ** 2 }));
    assert.deepEqual(stintLapTrace(base, { driver: 'AAA', lap: 30, lapTimeSec: 20, compound: 'HARD', samples: warped }, 2), { ok: false, reason: 'warped-profile' });
  });
});

describe('topSpeed', () => {
  it('names every driver tied on the speed-trap maximum', () => {
    const session = buildSession([{ driver: 'BBB', lapTimes: [90, 90] }, { driver: 'AAA', lapTimes: [90, 90] }, { driver: 'CCC', lapTimes: [90, 90] }]);
    const laps = session.laps.map((lap) => ({ ...lap, topSpeedKmh: lap.driver === 'CCC' ? 330 : 333 }));
    expect(topSpeed({ ...session, laps })).toEqual({ drivers: ['AAA', 'BBB'], speedKmh: 333 });
    expect(topSpeed({ ...session, laps: laps.map((lap) => ({ ...lap, topSpeedKmh: null })) })).toBeNull();
  });
});

describe('flagTimingGlitches', () => {
  it('withholds a gap larger than the gap of a car behind (Leclerc, Bahrain 2026)', () => {
    const row = (driver: string, gapToWinnerSec: number | null) => ({ driver, finalPosition: 1, lapsCompleted: 57, finishSessionTimeSec: null, status: 'Finished', positionAfterLap1: null, positionsGained: null, gapToWinnerSec, pitStops: 1, postRacePenaltySec: 0, timingGlitch: false });
    const rows = flagTimingGlitches([row('VER', 0), row('LEC', 26.8), row('HAD', 8.7), row('NOR', 30)]);
    expect(rows.map((r) => [r.driver, r.gapToWinnerSec, r.timingGlitch])).toEqual([['VER', 0, false], ['LEC', null, true], ['HAD', 8.7, false], ['NOR', 30, false]]);
  });
});
