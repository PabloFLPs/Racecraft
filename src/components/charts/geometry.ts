// Shared chart geometry. Charts render at a fixed viewBox width and scroll horizontally on narrow
// screens (min-width in CSS), so 12 px chart text stays 12 px on a phone instead of shrinking.

import { scaleLinear, type ScaleLinear } from 'd3-scale';

export const CHART_WIDTH = 760;

export interface Margins {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface Frame extends Margins {
  readonly width: number;
  readonly height: number;
}

export function frame(height: number, margins: Partial<Margins> = {}, width = CHART_WIDTH): Frame {
  return { width, height, top: 16, right: 16, bottom: 28, left: 44, ...margins };
}

/** Lap n sits at the middle of its slot, so lap bands and points line up. */
export function lapScale(totalLaps: number, box: Frame): ScaleLinear<number, number> {
  return scaleLinear().domain([0.5, totalLaps + 0.5]).range([box.left, box.width - box.right]);
}

/** Lap ticks every 5 or 10 laps, always including lap 1. */
export function lapTicks(totalLaps: number): number[] {
  const step = totalLaps > 40 ? 10 : 5;
  const ticks = [1];
  for (let lap = step; lap <= totalLaps; lap += step) ticks.push(lap);
  return ticks;
}

export const round = (value: number): number => Math.round(value * 10) / 10;

/** Polyline points for one series, splitting at nulls (a retirement or a missing lap). */
export function segments(values: readonly (number | null)[], x: (index: number) => number, y: (value: number) => number): string[] {
  const out: string[] = [];
  let current: string[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (current.length > 1) out.push(current.join(' '));
      current = [];
      return;
    }
    current.push(`${round(x(index))},${round(y(value))}`);
  });
  if (current.length > 1) out.push(current.join(' '));
  return out;
}
