import { describe, expect, it } from 'vitest';
import { duelFromSearch, duelParam, pairFromSearch } from './TelemetryDuel.tsx';

describe('duel deep link', () => {
  const available = new Set(['NOR', 'VER', 'HAM']);
  it('reads ?duel=A-B when both drivers have telemetry', () => {
    expect(pairFromSearch('?duel=HAM-VER', available)).toEqual(['HAM', 'VER']);
  });
  it('ignores unknown drivers, a driver against himself and junk', () => {
    expect(pairFromSearch('?duel=HAM-XXX', available)).toBeNull();
    expect(pairFromSearch('?duel=VER-VER', available)).toBeNull();
    expect(pairFromSearch('?duel=<script>', available)).toBeNull();
    expect(pairFromSearch('', available)).toBeNull();
  });
  it('reads a lap per side (?duel=NOR.30-VER) and writes it back the same way', () => {
    expect(duelFromSearch('?duel=NOR.30-VER', available)).toEqual({ pair: ['NOR', 'VER'], laps: [30, null] });
    expect(duelParam(['NOR', 'VER'], [30, null])).toBe('NOR.30-VER');
    expect(duelParam(['NOR', 'VER'], [null, null])).toBe('NOR-VER');
    expect(duelFromSearch('?duel=NOR.x-VER', available)).toBeNull();
  });
});
