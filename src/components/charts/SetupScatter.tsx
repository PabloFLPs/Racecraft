// Setup fingerprint scatter: top speed vs minimum speed in fast corners, both relative to the field
// median. Server-rendered SVG; colours from team colours and tokens.
import { scaleLinear } from 'd3-scale';
import { frame, round } from './geometry.ts';

export interface ScatterPoint {
  readonly code: string;
  readonly color: string;
  /** km/h vs the field median. */
  readonly x: number;
  readonly y: number;
}

interface Props {
  readonly points: readonly ScatterPoint[];
  readonly labels: {
    readonly x: string;
    readonly y: string;
    readonly moreCorner: string;
    readonly moreStraight: string;
    readonly fasterBoth: string;
    readonly slowerBoth: string;
    readonly aria: string;
  };
  readonly tick: (value: number) => string;
}

export function SetupScatter({ points, labels, tick }: Props) {
  const box = frame(440, { left: 52, bottom: 46, top: 24, right: 24 });
  const extentX = Math.max(5, ...points.map((point) => Math.abs(point.x))) + 2;
  const extentY = Math.max(5, ...points.map((point) => Math.abs(point.y))) + 2;
  const x = scaleLinear().domain([-extentX, extentX]).range([box.left, box.width - box.right]).nice();
  const y = scaleLinear().domain([-extentY, extentY]).range([box.height - box.bottom, box.top]).nice();
  const [x0, x1] = x.range() as [number, number];
  const [y0, y1] = y.range() as [number, number];
  // Drivers on the same spot are nudged apart vertically so every code stays readable.
  const placed: { point: ScatterPoint; px: number; py: number }[] = [];
  [...points].sort((a, b) => a.y - b.y || a.code.localeCompare(b.code)).forEach((point) => {
    const px = x(point.x);
    let py = y(point.y);
    while (placed.some((other) => Math.abs(other.px - px) < 30 && Math.abs(other.py - py) < 13)) py -= 13;
    placed.push({ point, px, py });
  });
  return (
    <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={labels.aria}>
      {x.ticks(6).map((value) => (
        <g key={`x${value}`}>
          <line className="grid" x1={round(x(value))} x2={round(x(value))} y1={y1} y2={y0} />
          <text x={round(x(value))} y={y0 + 16} textAnchor="middle" fontSize={10}>{tick(value)}</text>
        </g>
      ))}
      {y.ticks(6).map((value) => (
        <g key={`y${value}`}>
          <line className="grid" x1={x0} x2={x1} y1={round(y(value))} y2={round(y(value))} />
          <text x={x0 - 6} y={round(y(value)) + 4} textAnchor="end" fontSize={10}>{tick(value)}</text>
        </g>
      ))}
      <line className="axis-zero" x1={x0} x2={x1} y1={round(y(0))} y2={round(y(0))} />
      <line className="axis-zero" x1={round(x(0))} x2={round(x(0))} y1={y1} y2={y0} />
      <text x={x0 + 6} y={y1 + 12} fontSize={11}>{labels.moreCorner}</text>
      <text x={x1 - 6} y={y1 + 12} fontSize={11} textAnchor="end">{labels.fasterBoth}</text>
      <text x={x0 + 6} y={y0 - 8} fontSize={11}>{labels.slowerBoth}</text>
      <text x={x1 - 6} y={y0 - 8} fontSize={11} textAnchor="end">{labels.moreStraight}</text>
      <text x={(x0 + x1) / 2} y={box.height - 6} textAnchor="middle" fontSize={11}>{labels.x}</text>
      <text x={14} y={(y0 + y1) / 2} textAnchor="middle" fontSize={11} transform={`rotate(-90 14 ${round((y0 + y1) / 2)})`}>{labels.y}</text>
      {placed.map(({ point, px, py }) => (
        <g key={point.code}>
          <circle cx={round(px)} cy={round(y(point.y))} r={4.5} fill={point.color} stroke="var(--color-surface)" strokeWidth={1.5} />
          <text x={round(px + 7)} y={round(py + 4)} fontSize={11} fontWeight={600}>{point.code}</text>
        </g>
      ))}
    </svg>
  );
}
