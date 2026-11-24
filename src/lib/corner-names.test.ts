import { describe, expect, it } from 'vitest';
import { cornerLabel } from './corner-names.ts';

describe('cornerLabel', () => {
  it('uses the official Interlagos numbering (Mercedes-AMG F1, 2025)', () => {
    expect([7, 8, 9, 13].map((corner) => cornerLabel('Interlagos', corner))).toEqual(['T7 Ferradura', 'T8 Laranjinha', 'T9 Pinheirinho', 'T13 Café']);
  });
  it('falls back to the number, and to a dash without a corner', () => {
    expect(cornerLabel('Interlagos', 16)).toBe('T16');
    expect(cornerLabel('Nowhere', 3)).toBe('T3');
    expect(cornerLabel('Interlagos', null)).toBe('—');
  });
});
