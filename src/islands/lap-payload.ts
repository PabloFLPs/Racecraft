// Compact transport for LapExplorer data. Astro serialises island props element by element (each
// number becomes [0, n]), which made the lap-time chart alone ~57 KB of HTML. One JSON string with
// rounded numbers and one-letter compound codes is a fraction of that.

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
  readonly v: Record<string, (number | null)[]>;
  readonly c?: Record<string, string>;
  readonly x?: Record<string, readonly number[]>;
}

export function encodeLapData(data: LapData, digits = 3): string {
  const scale = 10 ** digits;
  const wire: Wire = {
    v: Object.fromEntries(Object.entries(data.values).map(([driver, series]) => [driver, series.map((value) => (value === null ? null : Math.round(value * scale) / scale))])),
    ...(data.compounds === undefined ? {} : { c: Object.fromEntries(Object.entries(data.compounds).map(([driver, list]) => [driver, list.map((compound) => CODE[compound]).join('')])) }),
    ...(data.excluded === undefined ? {} : { x: { ...data.excluded } }),
  };
  return JSON.stringify(wire);
}

export function decodeLapData(json: string): LapData {
  const wire = JSON.parse(json) as Wire;
  return {
    values: wire.v,
    ...(wire.c === undefined ? {} : { compounds: Object.fromEntries(Object.entries(wire.c).map(([driver, codes]) => [driver, [...codes].map((code) => FROM_CODE[code] ?? 'UNKNOWN')])) }),
    ...(wire.x === undefined ? {} : { excluded: wire.x }),
  };
}
