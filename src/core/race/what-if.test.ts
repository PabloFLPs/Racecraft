import { describe, expect, it } from 'vitest';
import type { ClassificationRow, SwitchEntry } from './types.ts';
import { estimatedLossSec, leadLapFinishers, positionIfFaster, whatIfCandidates } from './what-if.ts';

const row = (driver: string, finalPosition: number, finishSessionTimeSec: number | null, lapsCompleted = 50): ClassificationRow => ({
  driver, finalPosition, lapsCompleted, finishSessionTimeSec, status: 'Finished', positionAfterLap1: null, positionsGained: null, gapToWinnerSec: null, pitStops: 1, postRacePenaltySec: 0, timingGlitch: false,
});
const classification = [row('AAA', 1, 5000), row('BBB', 2, 5004), row('CCC', 3, 5010), row('DDD', 4, null, 49)];
const entry = (driver: string, extra: Partial<SwitchEntry>): SwitchEntry => ({
  driver, switchOutLap: 20, positionBefore: null, positionAfter: null, gapChangeSec: null, expectedGapChangeSec: null,
  netGainVsFieldSec: null, pitLaneSec: null, pitLaneDeltaSec: null, outLapDeltaSec: null, ...extra,
});

describe('what-if', () => {
  it('re-ranks only lead-lap finishers', () => {
    const finishers = leadLapFinishers(classification);
    expect(finishers.map((r) => r.driver)).toEqual(['AAA', 'BBB', 'CCC']);
    expect(positionIfFaster(finishers, 'CCC', 7)).toBe(2);
    expect(positionIfFaster(finishers, 'CCC', 11)).toBe(1);
    expect(positionIfFaster(finishers, 'DDD', 60)).toBeNull();
  });

  it('estimates the loss from pit lane + out lap, else from the net loss', () => {
    expect(estimatedLossSec(entry('X', { pitLaneDeltaSec: 3, outLapDeltaSec: 2.5, netGainVsFieldSec: -1 }))).toBe(5.5);
    expect(estimatedLossSec(entry('X', { pitLaneDeltaSec: -1, netGainVsFieldSec: -4 }))).toBe(4);
  });

  it('puts the loss that changed the result the most first', () => {
    const candidates = whatIfCandidates(classification, [entry('BBB', { pitLaneDeltaSec: 2 }), entry('CCC', { pitLaneDeltaSec: 7 }), entry('DDD', { pitLaneDeltaSec: 9 })]);
    expect(candidates.map((c) => [c.driver, c.positionWithoutLoss])).toEqual([['CCC', 2], ['BBB', 2]]);
  });
});
