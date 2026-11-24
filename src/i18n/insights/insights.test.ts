import { describe, expect, it } from 'vitest';
import type { Insight } from '../../core/race/insights.ts';
import { i18n } from '../index.ts';
import { LOCALES } from '../locales.ts';
import { plainText } from '../rich.ts';

// One sample of every insight kind: a new kind without wording fails tsc (exhaustive switch) and this test.
const samples: Insight[] = [
  { kind: 'win', winner: 'NOR', runnerUp: 'VER', third: 'HAD', marginSec: 14.602, finishedUnder: null, marginBeforeNeutralisationSec: null },
  { kind: 'win', winner: 'LEC', runnerUp: 'RUS', third: 'HAM', marginSec: 0.4, finishedUnder: 'SC', marginBeforeNeutralisationSec: 32.5 },
  { kind: 'phases', phases: [{ fromLap: 1, toLap: 16, family: 'inter' }, { fromLap: 17, toLap: 71, family: 'slick' }] },
  { kind: 'biggest-climber', climbers: [{ driver: 'COL', fromPosition: 13, toPosition: 7 }, { driver: 'BEA', fromPosition: 20, toPosition: 14 }], gained: 6 },
  { kind: 'retirement', driver: 'VER', lap: 48, position: 3 },
  { kind: 'switch-window', windowIndex: 0, fromFamily: 'inter', toFamily: 'slick', fromLap: 15, toLap: 19, best: { driver: 'NOR', netGainSec: 3.2, stopLap: 16 }, worst: { driver: 'BEA', netGainSec: -9.1, extraPitLaneSec: 14.9, extraOutLapSec: null } },
  { kind: 'decisive-battle', battle: { firstStopper: 'RUS', secondStopper: 'LEC', firstInLap: 30, secondInLap: 31, firstWasAhead: false, gapBeforeSec: 1.2, gapAfterSec: -0.8, firstStopperGainSec: 2, outcome: 'undercut', comparedAtLap: 33 } },
  { kind: 'neutralised-stops', period: { kind: 'SC', fromLap: 40, toLap: 43 }, stops: 8, savingSec: 10.2 },
  { kind: 'red-flag', incidents: [{ redFromLap: 45, redToLap: 45, before: { kind: 'SC', fromLap: 44, toLap: 44 }, after: { kind: 'SC', fromLap: 46, toLap: 46 }, stoppedBefore: 7 }, { redFromLap: 12, redToLap: 13, before: null, after: null, stoppedBefore: 0 }] },
  { kind: 'costly-stop', driver: 'HAM', lap: 30, pitLaneSec: 28.4, deltaSec: 6.1 },
  { kind: 'common-strategy', stops: 1, drivers: 14, winnerStops: 1, winnerCompounds: ['MEDIUM', 'HARD'], winnerRedFlagChange: false },
  { kind: 'dry-pace', leader: 'NOR', medianLapSec: 72.345, second: ['VER', 'HAM'], deltaSec: 0.12 },
  { kind: 'fastest-lap', driver: 'VER', lap: 55, timeSec: 71.2 },
  { kind: 'penalties', groups: [{ driver: 'STR', seconds: 5, kind: 'time', reason: 'track-limits', rawReason: 'TRACK LIMITS', count: 3 }, { driver: 'OCO', seconds: 0, kind: 'drive-through', reason: 'pit-speeding', rawReason: 'SPEEDING IN THE PIT LANE', count: 1 }, { driver: 'BEA', seconds: 10, kind: 'stop-go', reason: 'other', rawReason: 'UNSAFE CONDITION', count: 1 }] },
];

describe.each(LOCALES)('insight wording (%s)', (locale) => {
  const { writeInsight } = i18n(locale);
  it.each(samples.map((sample) => [sample.kind, sample] as const))('words "%s" as a full sentence', (_kind, sample) => {
    const text = plainText(writeInsight(sample, (code) => `<${code}>`));
    expect(text.length).toBeGreaterThan(10);
    expect(text).toMatch(/[.)]$/);
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it('keeps upstream names as data (emphasis is a segment, not markup)', () => {
    const rich = writeInsight(samples[0] as Insight, (code) => `<b>${code}</b>`);
    expect(rich[0]).toEqual({ strong: '<b>NOR</b>' });
  });
});

describe('penalty wording', () => {
  it('words drive-throughs and keeps an unknown upstream reason instead of "reason not given"', () => {
    const groups = [
      { driver: 'OCO', seconds: 0, kind: 'drive-through' as const, reason: 'pit-speeding' as const, rawReason: 'SPEEDING IN THE PIT LANE', count: 1 },
      { driver: 'BEA', seconds: 10, kind: 'stop-go' as const, reason: 'other' as const, rawReason: 'UNSAFE CONDITION', count: 1 },
    ];
    const text = plainText(i18n('en').writeInsight({ kind: 'penalties', groups }, (code) => code));
    expect(text).toContain('OCO drive-through (pit-lane speeding)');
    expect(text).toContain('BEA +10 s stop and go (“unsafe condition”)');
    const incident = plainText(i18n('en').writeInsight({ kind: 'penalties', groups: [{ driver: 'ALB', seconds: 10, kind: 'time', reason: 'incident', rawReason: 'TURN 6 INCIDENT INVOLVING CARS 23 (ALB) AND 87 (BEA)', count: 1 }] }, (code) => code));
    expect(incident).toContain('ALB +10 s (incident with BEA at T6, no reason given)');
  });
});
