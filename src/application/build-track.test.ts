import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildTrackPage } from './build-track.ts';
import { TrackDataError, type LapTrace } from '../core/track/profile.ts';

function lap(label: string, heightAt: (d: number) => number, length = 2000): LapTrace {
  const distanceM: number[] = [];
  for (let d = 0; d <= length; d += 4) distanceM.push(d);
  const radius = length / (2 * Math.PI);
  return {
    label,
    relativeDistance: distanceM.map((d) => d / length),
    distanceM,
    xM: distanceM.map((d) => radius * Math.cos(d / radius)),
    yM: distanceM.map((d) => radius * Math.sin(d / radius)),
    zM: distanceM.map(heightAt),
    speedKmh: distanceM.map(() => 200),
    brake: distanceM.map(() => false),
  };
}
const inputs = (traces: LapTrace[]) => ({ year: 2026, eventName: 'Test GP', session: 'Race', circuitName: 'Test', raceDateIso: '', rotationDeg: 0, corners: [], traces, skipped: [] });
const hill = (d: number) => 700 + 10 * Math.sin((d / 2000) * 2 * Math.PI);

describe('buildTrackPage', () => {
  it('builds a page from consistent laps', () => {
    const page = buildTrackPage(inputs([lap('A', hill), lap('B', hill), lap('C', hill)]), 4, 'test', new Date(0));
    assert.equal(page.profile.lapsUsed.length, 3);
    assert.ok(Math.abs(page.profile.summary.elevationRangeM - 20) < 1);
  });
  it('drops glitchy laps and fails with a typed error when too few remain', () => {
    const glitch = lap('BAD', (d) => hill(d) + (Math.round(d) % 40 === 0 ? 30 : 0));
    assert.throws(() => buildTrackPage(inputs([lap('A', hill), glitch]), 4, 'test', new Date(0)), TrackDataError);
  });
  it('rejects laps with a broken distance channel', () => {
    const page = buildTrackPage(inputs([lap('A', hill), lap('B', hill), lap('C', hill), lap('LONG', hill, 2500)]), 4, 'test', new Date(0));
    assert.ok(!page.profile.lapsUsed.includes('LONG'));
  });
});
