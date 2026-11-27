import type { NeutralPeriod } from '../../core/race/insights.ts';
import type { Phase, TyreFamily } from '../../core/race/types.ts';
import { CHART_WIDTH, frame as makeFrame, lapScale, lapTicks, round, segments } from './geometry.ts';
import { scaleLinear } from 'd3-scale';
import { LapBands } from './LapBands.tsx';

export interface LapSeries {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly dashed?: boolean;
  /** The reader's driver: drawn thicker, everyone else slightly dimmed. */
  readonly emphasis?: boolean;
  /** values[i] is lap i + 1; null = no value (pit lap, retirement). */
  readonly values: readonly (number | null)[];
  /** Per-point colour for dot charts (e.g. tyre compound). */
  readonly pointColors?: readonly string[];
}

export interface LapChartProps {
  readonly totalLaps: number;
  readonly phases: readonly Phase[];
  readonly neutral: readonly NeutralPeriod[];
  readonly series: readonly LapSeries[];
  readonly yDomain: readonly [number, number];
  /** Positions: P1 at the top. */
  readonly invert?: boolean;
  readonly yTicks: readonly number[];
  readonly yTickLabel: (value: number) => string;
  readonly mode: 'line' | 'dots';
  readonly height?: number;
  readonly endLabels?: boolean;
  readonly familyLabel: (family: TyreFamily) => string;
  readonly neutralLabel: (kind: NeutralPeriod['kind']) => string;
  readonly highlightLap?: number | null;
  readonly ariaLabel: string;
  /** viewBox width; defaults to CHART_WIDTH. Islands pass the measured container width on phones. */
  readonly width?: number;
}

/** One chart for every "value per lap" view: positions, gap to leader, lap times. Renders on the server or in an island. */
export function LapChart(props: LapChartProps) {
  const { totalLaps, series, yDomain, invert = false, mode, height = 360, endLabels = mode === 'line', highlightLap = null, width = CHART_WIDTH } = props;
  // Top margin holds the phase labels, so lines and dots never run over them.
  const box = makeFrame(height, { top: 24, right: endLabels ? 64 : 16 }, width);
  const x = lapScale(totalLaps, box);
  const y = scaleLinear().domain(invert ? [yDomain[1], yDomain[0]] : [yDomain[0], yDomain[1]]).range([box.height - box.bottom, box.top]);
  const anyEmphasis = series.some((s) => s.emphasis === true);
  const clampY = (value: number): number => y(Math.min(Math.max(value, Math.min(...yDomain)), Math.max(...yDomain)));
  // Line-end labels: pushed apart (≥ 13 units) so two drivers ending close together stay readable.
  const labelY = new Map<string, number>();
  const ends = series.flatMap((s) => {
    const last = s.values.toReversed().find((value) => value !== null);
    return last === undefined || last === null ? [] : [{ id: s.id, y: clampY(last) }];
  }).sort((a, b) => a.y - b.y);
  // Kept inside the plot: with many drivers the spacing shrinks, and a stack that would run past the
  // bottom (a leader at 0 s, "all drivers" on positions) is pushed back up instead of off the chart.
  const plotTop = box.top + 4;
  const plotBottom = box.height - box.bottom;
  const spacing = Math.min(13, ends.length > 1 ? (plotBottom - plotTop) / (ends.length - 1) : 13);
  const placed = ends.map((end) => end.y);
  for (let i = 0; i < placed.length; i++) placed[i] = Math.max(placed[i] as number, i === 0 ? Number.NEGATIVE_INFINITY : (placed[i - 1] as number) + spacing);
  for (let i = placed.length - 1; i >= 0; i--) placed[i] = Math.min(placed[i] as number, i === placed.length - 1 ? plotBottom : (placed[i + 1] as number) - spacing);
  for (let i = 0; i < placed.length; i++) placed[i] = Math.max(placed[i] as number, i === 0 ? plotTop : (placed[i - 1] as number) + spacing);
  ends.forEach((end, index) => labelY.set(end.id, placed[index] as number));
  return (
    <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={props.ariaLabel}>
      <LapBands x={x} top={box.top} bottom={box.height - box.bottom} phases={props.phases} neutral={props.neutral} familyLabel={props.familyLabel} neutralLabel={props.neutralLabel} />
      {props.yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line className="grid" x1={box.left} x2={box.width - box.right} y1={round(y(tick))} y2={round(y(tick))} />
          <text x={box.left - 6} y={round(y(tick)) + 4} textAnchor="end">{props.yTickLabel(tick)}</text>
        </g>
      ))}
      {lapTicks(totalLaps, width).map((lap) => (
        <text key={`x-${lap}`} x={round(x(lap))} y={box.height - 8} textAnchor="middle">{lap}</text>
      ))}
      {highlightLap !== null && <line className="cursor-line" x1={x(highlightLap)} x2={x(highlightLap)} y1={box.top} y2={box.height - box.bottom} stroke="var(--color-chalk)" strokeOpacity={0.35} />}
      {series.map((s) =>
        mode === 'line' ? (
          <g key={s.id} className="series-enter">
            {segments(s.values, (index) => x(index + 1), clampY).map((points, index) => (
              <polyline key={index} points={points} fill="none" stroke={s.color} strokeWidth={s.emphasis === true ? 3.6 : 2} strokeOpacity={anyEmphasis && s.emphasis !== true ? 0.55 : 1} strokeDasharray={s.dashed === true ? '5 4' : undefined} strokeLinejoin="round" style={{ transition: 'stroke-width 200ms var(--ease-out), stroke-opacity 200ms var(--ease-out)' }} />
            ))}
            {endLabels && <EndLabel series={s} x={x} y={(value) => labelY.get(s.id) ?? clampY(value)} />}
          </g>
        ) : (
          <g key={s.id} className="series-enter">
            {s.values.map((value, index) =>
              value === null ? null : (
                <circle key={index} cx={round(x(index + 1))} cy={round(clampY(value))} r={2.6} fill={s.pointColors?.[index] ?? s.color} stroke={s.color} strokeWidth={s.pointColors === undefined ? 0 : 0.8} />
              ),
            )}
          </g>
        ),
      )}
      <LapBands layer="labels" x={x} top={box.top} bottom={box.height - box.bottom} phases={props.phases} neutral={props.neutral} neutralLabel={props.neutralLabel} />
    </svg>
  );
}

function EndLabel({ series, x, y }: { readonly series: LapSeries; readonly x: (lap: number) => number; readonly y: (value: number) => number }) {
  let last = series.values.length - 1;
  while (last >= 0 && series.values[last] === null) last--;
  const value = series.values[last];
  if (value === undefined || value === null) return null;
  // Text in the ink colour (team colours read 3.1–3.9:1 on white); a short dash in the series colour
  // carries the identity.
  const left = round(x(last + 1)), mid = round(y(value));
  return (
    <g>
      <line x1={left + 3} x2={left + 9} y1={mid} y2={mid} stroke={series.color} strokeWidth={3} strokeLinecap="round" />
      <text x={left + 12} y={mid + 4} fill="var(--color-chalk)" style={{ fill: 'var(--color-chalk)' }} fontWeight={650}>
        {series.label}
      </text>
    </g>
  );
}
