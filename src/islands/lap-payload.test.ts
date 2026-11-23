import { describe, expect, it } from 'vitest';
import { decodeLapData, encodeLapData } from './lap-payload.ts';

describe('lap payload', () => {
  it('round-trips values (rounded), compounds and excluded laps', () => {
    const data = { values: { NOR: [92.12345, null, 91.5] }, compounds: { NOR: ['MEDIUM', 'MEDIUM', 'HARD'] as const }, excluded: { NOR: [1, 2] } };
    expect(decodeLapData(encodeLapData(data))).toEqual({ values: { NOR: [92.123, null, 91.5] }, compounds: { NOR: ['MEDIUM', 'MEDIUM', 'HARD'] }, excluded: { NOR: [1, 2] } });
  });
  it('omits what was not given', () => {
    expect(decodeLapData(encodeLapData({ values: { VER: [1, 2] } }, 0))).toEqual({ values: { VER: [1, 2] } });
  });
});
