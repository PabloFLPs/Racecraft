import { scaleLinear } from 'd3-scale';
import { frame, round } from './geometry.ts';

export interface BarRow {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
  readonly value: number;
  readonly valueLabel: string;
  /** Extra columns on the right (position change, pit lane…), already formatted. */
  readonly extras?: readonly { readonly text: string; readonly warn?: boolean }[];
}

interface Props {
  readonly rows: readonly BarRow[];
  readonly extraHeaders?: readonly string[];
  readonly labelHeader?: string;
  /** + is good (gained time) when true; colours follow. */
  readonly positiveIsGood: boolean;
  readonly tickLabel: (value: number) => string;
  readonly minExtent?: number;
  readonly ariaLabel: string;
}

const ROW = 24;
const EXTRA_WIDTH = 92;

/** Horizontal bars around zero: switch-window gains, pace deltas. */
export function DivergingBars({ rows, extraHeaders = [], labelHeader, positiveIsGood, tickLabel, minExtent = 1, ariaLabel }: Props) {
  const right = 16 + extraHeaders.length * EXTRA_WIDTH;
  const box = frame(rows.length * ROW + 50, { left: 112, top: 24, right });
  const extent = Math.max(minExtent, ...rows.map((row) => Math.abs(row.value)));
  // One-sided data (e.g. pace deltas, all ≥ 0) uses the full width instead of an empty half.
  const oneSided = rows.every((row) => row.value >= 0);
  const x = scaleLinear().domain([oneSided ? 0 : -extent, extent]).range([box.left + 30, box.width - box.right - 40]).nice();
  const ticks = x.ticks(6);
  return (
    <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={ariaLabel}>
      {labelHeader !== undefined && <text x={8} y={14} fontSize={11}>{labelHeader}</text>}
      {extraHeaders.map((header, index) => (
        <text key={header} x={box.width - box.right + 12 + index * EXTRA_WIDTH} y={14} fontSize={11}>{header}</text>
      ))}
      {ticks.map((tick) => (
        <g key={tick}>
          <line className={tick === 0 ? 'axis-zero' : 'grid'} x1={round(x(tick))} x2={round(x(tick))} y1={box.top - 4} y2={box.height - box.bottom} />
          <text x={round(x(tick))} y={box.height - 8} textAnchor="middle">{tickLabel(tick)}</text>
        </g>
      ))}
      {rows.map((row, index) => {
        const top = box.top + index * ROW;
        const x0 = x(0);
        const x1 = x(row.value);
        const good = positiveIsGood ? row.value >= 0 : row.value <= 0;
        return (
          <g key={row.id}>
            <text x={8} y={top + 16} className="label-strong">{row.label}</text>
            {row.sublabel !== undefined && <text x={64} y={top + 16}>{row.sublabel}</text>}
            <rect x={round(Math.min(x0, x1))} y={top + 5} width={round(Math.max(2, Math.abs(x1 - x0)))} height={ROW - 10} rx={3} fill={good ? 'var(--color-good)' : 'var(--color-bad)'} />
            <text x={round(row.value >= 0 ? x1 + 6 : x1 - 6)} y={top + 16} textAnchor={row.value >= 0 ? 'start' : 'end'} style={{ fill: 'var(--color-chalk)' }}>{row.valueLabel}</text>
            {(row.extras ?? []).map((extra, extraIndex) => (
              <text key={extraIndex} x={box.width - box.right + 12 + extraIndex * EXTRA_WIDTH} y={top + 16} style={{ fill: extra.warn === true ? 'var(--color-bad)' : 'var(--color-chalk)' }}>{extra.text}</text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
