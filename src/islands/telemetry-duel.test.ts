import { describe, expect, it } from 'vitest';
import { pairFromSearch } from './TelemetryDuel.tsx';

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
});
