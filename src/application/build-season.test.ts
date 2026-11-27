import { describe, expect, it } from 'vitest';
import { buildSeason } from './build-season.ts';
import type { Debrief, PitBattle } from '../core/race/types.ts';

const battle = (first: string, second: string, gain: number, outcome: PitBattle['outcome']): PitBattle => ({
  firstStopper: first, secondStopper: second, firstInLap: 20, secondInLap: 22, firstWasAhead: false, gapBeforeSec: 1, gapAfterSec: 1 - gain, firstStopperGainSec: gain, outcome, comparedAtLap: 24,
});
const race = (dateIso: string, battles: PitBattle[], gained: Record<string, number>, temp: number | null): Debrief => ({
  meta: { eventName: `GP ${dateIso}`, dateIso },
  classification: Object.entries(gained).map(([driver, positionsGained]) => ({ driver, positionsGained })),
  pitBattles: battles,
  positionsByLap: {}, gapsToLeader: {}, lapTimes: {}, stints: {}, neutralisedLaps: [], pitStops: [], rainByLap: [],
  tyreWear: { fuelCorrectionSecPerLap: 0.06, stints: [
    { driver: 'AAA', stint: 1, compound: 'HARD', fromLap: 1, toLap: 30, laps: 30, rawSlopeSec: 0, wearSecPerLap: 0.04, dryingTrack: false },
    { driver: 'BBB', stint: 1, compound: 'HARD', fromLap: 1, toLap: 30, laps: 30, rawSlopeSec: 0, wearSecPerLap: 0.08, dryingTrack: false },
    { driver: 'BBB', stint: 2, compound: 'SOFT', fromLap: 31, toLap: 35, laps: 5, rawSlopeSec: 0, wearSecPerLap: 0.2, dryingTrack: false },
  ] },
  weather: temp === null ? null : { trackTempC: temp, airTempC: 20, trackTempMinC: temp, trackTempMaxC: temp, samples: 10 },
}) as unknown as Debrief;

describe('buildSeason', () => {
  const season = buildSeason([
    { slug: 'two', debrief: race('2026-04-01', [battle('BBB', 'AAA', -0.5, 'undercut-failed'), battle('CCC', 'AAA', 2, 'undercut')], { AAA: 1, BBB: -2, CCC: 0 }, 40) },
    { slug: 'one', debrief: race('2026-03-01', [battle('AAA', 'BBB', 1.5, 'undercut'), battle('AAA', 'CCC', 0.3, 'same-lap')], { AAA: 3, BBB: 0 }, null) },
  ]);

  it('sums duels and positions per driver, same-lap stops left out, best duel net first', () => {
    expect(season.drivers.map((d) => [d.driver, d.duelsWon, d.duelsLost, d.duelNetSec, d.positionsGained, d.races])).toEqual([
      ['CCC', 1, 0, 2, 0, 1],
      ['AAA', 2, 1, 0, 4, 2], // +1.5 (BBB, round one) +0.5 (BBB's failed undercut) −2 (CCC's undercut)
      ['BBB', 0, 2, -2, -2, 2],
    ]);
  });

  it('lists races by date, with the undercut value, temperature and median wear of long stints', () => {
    expect(season.races.map((r) => r.slug)).toEqual(['one', 'two']);
    expect(season.races[0]?.undercut).toBeNull();
    expect(season.races[1]?.undercut?.medianGainSec).toBe(0.75);
    expect(season.races[1]?.trackTempC).toBe(40);
    expect(season.races[1]?.wear).toEqual({ HARD: { medianSecPerLap: 0.06, stints: 2 } });
  });
});
