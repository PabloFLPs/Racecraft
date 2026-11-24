// Altitude along one lap (server-rendered SVG, ADR 0005): one line, the estimated corners as ticks on
// the base, min and max labelled. Colours from CSS variables. Low precision: the page says so.
import { scaleLinear } from 'd3-scale';
import { frame, round } from './geometry.ts';

interface Props {
  readonly distanceM: readonly number[];
  readonly elevationM: readonly number[];
  readonly cornersM: readonly number[];
  readonly labels: { readonly aria: string; readonly corner: string; readonly min: (m: string) => string; readonly max: (m: string) => string };
  readonly format: (value: number, digits?: number) => string;
}

export function ReliefProfile({ distanceM, elevationM, cornersM, labels, format }: Props) {
  const box = frame(312, { left: 52, bottom: 58, top: 24 });
  const last = distanceM[distanceM.length - 1] ?? 0;
  const low = Math.min(...elevationM);
  const high = Math.max(...elevationM);
  const pad = Math.max(2, (high - low) * 0.15);
  const x = scaleLinear().domain([0, last]).range([box.left, box.width - box.right]);
  const y = scaleLinear().domain([Math.floor(low - pad), Math.ceil(high + pad)]).nice().range([box.height - box.bottom, box.top]);
  const path = elevationM.map((value, index) => `${index === 0 ? 'M' : 'L'}${round(x(distanceM[index] ?? 0))},${round(y(value))}`).join('');
  const area = `${path}L${round(x(last))},${round(y.range()[0] ?? 0)}L${round(x(0))},${round(y.range()[0] ?? 0)}Z`;
  const lowIndex = elevationM.indexOf(low);
  const highIndex = elevationM.indexOf(high);
  const base = box.height - box.bottom;
  // Corners closer than a label's width share no row: alternate them between two rows.
  const rows: number[] = [];
  cornersM.forEach((distance, index) => {
    const previous = cornersM[index - 1];
    rows.push(previous !== undefined && x(distance) - x(previous) < 26 && rows[index - 1] === 0 ? 1 : 0);
  });
  return (
    <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={labels.aria}>
      {y.ticks(5).map((tick) => (
        <g key={tick}>
          <line className="grid" x1={box.left} x2={box.width - box.right} y1={round(y(tick))} y2={round(y(tick))} />
          <text x={box.left - 6} y={round(y(tick)) + 4} textAnchor="end">{format(tick, 0)} m</text>
        </g>
      ))}
      {x.ticks(6).map((tick) => <text key={tick} x={round(x(tick))} y={base + 16} textAnchor="middle">{format(tick, 0)} m</text>)}
      <path d={area} style={{ fill: 'color-mix(in srgb, var(--color-fog) 16%, transparent)' }} />
      <path d={path} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: 'var(--color-chalk)' }} />
      {cornersM.map((distance, index) => (
        <g key={distance}>
          <line x1={round(x(distance))} x2={round(x(distance))} y1={base} y2={base - 8} strokeWidth={2} style={{ stroke: 'var(--color-accent)' }} />
          <text x={round(x(distance))} y={base + 30 + (rows[index] ?? 0) * 13} textAnchor="middle" fontSize={10}>{`${labels.corner}${index + 1}`}</text>
        </g>
      ))}
      <circle cx={round(x(distanceM[lowIndex] ?? 0))} cy={round(y(low))} r={4} style={{ fill: 'var(--color-chalk)' }} />
      <text x={round(x(distanceM[lowIndex] ?? 0))} y={round(y(low)) + 18} textAnchor="middle" className="label-strong">{labels.min(format(low, 1))}</text>
      <circle cx={round(x(distanceM[highIndex] ?? 0))} cy={round(y(high))} r={4} style={{ fill: 'var(--color-chalk)' }} />
      <text x={Math.min(round(x(distanceM[highIndex] ?? 0)) + 6, box.width - box.right - 60)} y={round(y(high)) - 8} className="label-strong">{labels.max(format(high, 1))}</text>
    </svg>
  );
}
