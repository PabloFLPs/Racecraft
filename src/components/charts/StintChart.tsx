import type { Compound, PitStop, Stint } from '../../core/race/types.ts';
import { COMPOUND_COLOR } from './colors.ts';
import { frame, lapScale, lapTicks, round } from './geometry.ts';

interface Row {
  readonly driver: string;
  readonly label: string;
  readonly stints: readonly Stint[];
}

interface Props {
  readonly totalLaps: number;
  readonly rows: readonly Row[];
  readonly stops: readonly PitStop[];
  readonly compoundShort: Readonly<Record<Compound, string>>;
  readonly usedTyreLabel: string;
  readonly ariaLabel: string;
}

const ROW = 20;

/** Gantt of tyre stints in finishing order. Used sets are drawn lighter with a hatch. */
export function StintChart({ totalLaps, rows, stops, compoundShort, usedTyreLabel, ariaLabel }: Props) {
  const box = frame(rows.length * ROW + 40, { left: 92, top: 8, right: 12 });
  const x = lapScale(totalLaps, box);
  const anomalies = new Set(stops.filter((stop) => stop.anomaly !== null).map((stop) => `${stop.driver}|${stop.inLap}`));
  const labels = rows.map((row, index) => <text key={row.driver} x={box.left - 8} y={box.top + index * ROW + 14} textAnchor="end" className="label-strong">{row.label}</text>);
  // On a phone the chart scrolls sideways inside its frame; a copy of the label column stays pinned over it
  // (same scale: its width is the label margin's share of the chart). Hidden from assistive tech: the chart
  // itself carries the labels.
  return (
    <div className="stint-chart">
    <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={ariaLabel}>
      <defs>
        <pattern id="used-tyre" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2" height="5" fill="#000" fillOpacity="0.35" />
        </pattern>
      </defs>
      {lapTicks(totalLaps).map((lap) => (
        <g key={lap}>
          <line className="grid" x1={round(x(lap))} x2={round(x(lap))} y1={box.top} y2={box.height - box.bottom} />
          <text x={round(x(lap))} y={box.height - 8} textAnchor="middle">{lap}</text>
        </g>
      ))}
      {rows.map((row, index) => {
        const top = box.top + index * ROW;
        return (
          <g key={row.driver}>
            {labels[index]}
            {row.stints.map((stint) => {
              const x0 = x(stint.fromLap - 0.5);
              const width = Math.max(2, x(Math.min(stint.toLap, totalLaps) + 0.5) - x0 - 1.5);
              const used = stint.startTyreLife !== null && stint.startTyreLife > 0;
              return (
                <g key={stint.stint}>
                  <rect x={round(x0)} y={top + 3} width={round(width)} height={ROW - 6} rx={3} fill={COMPOUND_COLOR[stint.compound]} stroke="var(--color-surface)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  {used && <rect x={round(x0)} y={top + 3} width={round(width)} height={ROW - 6} rx={3} fill="url(#used-tyre)"><title>{usedTyreLabel}</title></rect>}
                  {width > 22 && <text x={round(x0 + 5)} y={top + 14} fontSize={10} fontWeight={700} style={{ fill: '#1c2026' }}>{compoundShort[stint.compound]}</text>}
                </g>
              );
            })}
            {stops.filter((stop) => stop.driver === row.driver && anomalies.has(`${stop.driver}|${stop.inLap}`)).map((stop) => (
              <text key={stop.inLap} x={round(x(stop.inLap + 0.5))} y={top + 2} textAnchor="middle" fontSize={11} style={{ fill: 'var(--color-flag)' }}>!</text>
            ))}
          </g>
        );
      })}
    </svg>
    <div className="stint-labels" aria-hidden="true" style={{ width: `${(box.left / box.width) * 100}%` }}>
      <svg viewBox={`0 0 ${box.left} ${box.height}`} className="chart">
        <rect width={box.left} height={box.height} fill="var(--color-surface)" />
        {labels}
      </svg>
    </div>
    </div>
  );
}
