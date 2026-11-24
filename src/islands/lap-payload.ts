// Compact transport for LapExplorer data. Astro serialises island props element by element (each
// number becomes [0, n]), which made the lap-time chart alone ~57 KB of HTML. One JSON string with
// rounded numbers and one-letter compound codes is a fraction of that. Values travel as integer deltas
// at the given precision (a lap time differs from the previous one by little, so deltas are short and
// repeat; gzip packs them far better); nulls stay null and do not reset the running value.

import type { Compound } from '../core/race/types.ts';

const CODE: Readonly<Record<Compound, string>> = { SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTERMEDIATE: 'I', WET: 'W', UNKNOWN: 'U' };
const FROM_CODE: Readonly<Record<string, Compound>> = Object.fromEntries(Object.entries(CODE).map(([compound, code]) => [code, compound as Compound]));

export interface LapData {
  /** values[code][lap - 1] */
  readonly values: Readonly<Record<string, readonly (number | null)[]>>;
  readonly compounds?: Readonly<Record<string, readonly Compound[]>>;
  /** Laps left out of the chart (pit, neutralised, lap 1). */
  readonly excluded?: Readonly<Record<string, readonly number[]>>;
}

interface Wire {
  /** Decimal digits of the deltas in `v`. */
  readonly d: number;
  readonly v: Record<string, (number | null)[]>;
  readonly c?: Record<string, string>;
  readonly x?: Record<string, readonly number[]>;
}

function toDeltas(series: readonly (number | null)[], scale: number): (number | null)[] {
  let previous = 0;
  return series.map((value) => {
    if (value === null) return null;
    const scaled = Math.round(value * scale);
    const delta = scaled - previous;
    previous = scaled;
    return delta;
  });
}

function fromDeltas(deltas: readonly (number | null)[], scale: number): (number | null)[] {
  let sum = 0;
  return deltas.map((delta) => {
    if (delta === null) return null;
    sum += delta;
    return sum / scale;
  });
}

export function encodeLapData(data: LapData, digits = 3): string {
  const scale = 10 ** digits;
  const wire: Wire = {
    d: digits,
    v: Object.fromEntries(Object.entries(data.values).map(([driver, series]) => [driver, toDeltas(series, scale)])),
    ...(data.compounds === undefined ? {} : { c: Object.fromEntries(Object.entries(data.compounds).map(([driver, list]) => [driver, list.map((compound) => CODE[compound]).join('')])) }),
    ...(data.excluded === undefined ? {} : { x: { ...data.excluded } }),
  };
  return JSON.stringify(wire);
}

export function decodeLapData(json: string): LapData {
  const wire = JSON.parse(json) as Wire;
  const scale = 10 ** wire.d;
  return {
    values: Object.fromEntries(Object.entries(wire.v).map(([driver, deltas]) => [driver, fromDeltas(deltas, scale)])),
    ...(wire.c === undefined ? {} : { compounds: Object.fromEntries(Object.entries(wire.c).map(([driver, codes]) => [driver, [...codes].map((code) => FROM_CODE[code] ?? 'UNKNOWN')])) }),
    ...(wire.x === undefined ? {} : { excluded: wire.x }),
  };
}
