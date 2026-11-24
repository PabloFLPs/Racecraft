import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LapChart, type LapChartProps } from './LapChart.tsx';

const HEIGHT = 360;
const BOTTOM = 28; // frame() default bottom margin

function endLabelYs(series: LapChartProps['series'], yDomain: readonly [number, number], invert: boolean): number[] {
  const html = renderToStaticMarkup(createElement(LapChart, {
    totalLaps: 10, phases: [], neutral: [], series, yDomain, invert, yTicks: [], yTickLabel: String, mode: 'line',
    familyLabel: String, neutralLabel: String, ariaLabel: 'test', height: HEIGHT,
  }));
  return [...html.matchAll(/<text x="[\d.]+" y="([\d.]+)"[^>]*font-weight="650"/g)].map((match) => Number(match[1]));
}

const flat = (count: number, value: (index: number) => number) =>
  Array.from({ length: count }, (_, index) => ({ id: `C${index}`, label: `#${index}`, color: '#888888', values: Array.from({ length: 10 }, () => value(index)) }));

describe('LapChart line-end labels', () => {
  it('keep 33 positions labels inside the plot ("all drivers" on a phone-sized chart)', () => {
    const ys = endLabelYs(flat(33, (index) => index + 1), [1, 33], true);
    expect(ys).toHaveLength(33);
    for (const y of ys) expect(y).toBeLessThanOrEqual(HEIGHT - BOTTOM + 4);
    const sorted = [...ys].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect((sorted[i] as number) - (sorted[i - 1] as number)).toBeGreaterThan(9);
  });

  it('push a stack that ends at the bottom (leader at 0 s) back up instead of off the chart', () => {
    const ys = endLabelYs(flat(5, (index) => index * 0.1), [0, 40], false);
    for (const y of ys) expect(y).toBeLessThanOrEqual(HEIGHT - BOTTOM + 4);
  });

  it('leave labels where the lines end when there is room (no change for a normal chart)', () => {
    const ys = endLabelYs(flat(3, (index) => index * 10 + 5), [0, 40], false);
    expect(new Set(ys).size).toBe(3);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(100);
  });
});
