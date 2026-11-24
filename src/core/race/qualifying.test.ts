import { describe, expect, it } from 'vitest';
import { gainedFromQualifying, qualifyingOrder, type QualifyingLap } from './qualifying.ts';

const lap = (driver: string, segment: QualifyingLap['segment'], timeSec: number | null, deleted = false): QualifyingLap => ({ driver, segment, timeSec, deleted });

describe('qualifyingOrder', () => {
  it('ranks by the last segment reached, then by the best time in that segment', () => {
    const order = qualifyingOrder([
      // SLO was fastest of all in Q1 but slowest in Q3: P3 of the three Q3 cars.
      lap('SLO', 'Q1', 79.0), lap('SLO', 'Q2', 79.5), lap('SLO', 'Q3', 80.2),
      lap('AAA', 'Q1', 79.6), lap('AAA', 'Q2', 79.4), lap('AAA', 'Q3', 79.1),
      lap('BBB', 'Q1', 79.8), lap('BBB', 'Q2', 79.6), lap('BBB', 'Q3', 79.3),
      lap('OUT', 'Q1', 79.7), lap('OUT', 'Q2', 79.2), // fastest Q2 time, but out in Q2: P4
      lap('ONE', 'Q1', 80.5),
    ]);
    expect(order.map((row) => [row.driver, row.position, row.segment])).toEqual([
      ['AAA', 1, 'Q3'], ['BBB', 2, 'Q3'], ['SLO', 3, 'Q3'], ['OUT', 4, 'Q2'], ['ONE', 5, 'Q1'],
    ]);
  });
  it('ignores deleted laps, and puts a driver with no valid time last in their segment', () => {
    const order = qualifyingOrder([
      lap('AAA', 'Q1', 78.0, true), lap('AAA', 'Q1', 81.0),
      lap('BBB', 'Q1', 80.0),
      lap('CCC', 'Q1', null),
    ]);
    expect(order.map((row) => [row.driver, row.bestSec])).toEqual([['BBB', 80.0], ['AAA', 81.0], ['CCC', null]]);
  });
  it('ranks race entrants with no qualifying lap last (Sainz and Stroll, Australia 2026)', () => {
    const order = qualifyingOrder([lap('AAA', 'Q1', 80), lap('BBB', 'Q2', 79)], ['STR', 'AAA', 'SAI', 'BBB']);
    expect(order.map((row) => [row.driver, row.position, row.bestSec])).toEqual([['BBB', 1, 79], ['AAA', 2, 80], ['SAI', 3, null], ['STR', 4, null]]);
  });
  it('returns nothing when the feed has no segments', () => {
    expect(qualifyingOrder([lap('AAA', null, 80)])).toEqual([]);
  });
});

describe('gainedFromQualifying', () => {
  const order = qualifyingOrder([lap('AAA', 'Q1', 80), lap('BBB', 'Q1', 81), lap('CCC', 'Q1', 82)]);
  it('counts places from the qualifying position to the finish', () => {
    expect(gainedFromQualifying({ driver: 'CCC', finalPosition: 1, status: 'Finished' }, order)).toBe(2);
    expect(gainedFromQualifying({ driver: 'AAA', finalPosition: 3, status: '+1 Lap' }, order)).toBe(-2);
  });
  it('has no value for a retirement or a driver who did not qualify', () => {
    expect(gainedFromQualifying({ driver: 'BBB', finalPosition: 18, status: 'DNF' }, order)).toBeNull();
    expect(gainedFromQualifying({ driver: 'ZZZ', finalPosition: 5, status: 'Finished' }, order)).toBeNull();
  });
});
