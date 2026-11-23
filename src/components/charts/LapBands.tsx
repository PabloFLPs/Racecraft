import type { NeutralPeriod } from '../../core/race/insights.ts';
import type { Phase, TyreFamily } from '../../core/race/types.ts';

const PHASE_FILL: Readonly<Record<TyreFamily, string>> = {
  slick: 'transparent',
  inter: 'color-mix(in srgb, var(--color-inter) 13%, transparent)',
  wet: 'color-mix(in srgb, var(--color-wet) 15%, transparent)',
  unknown: 'transparent',
};

interface Props {
  readonly x: (lap: number) => number;
  readonly top: number;
  readonly bottom: number;
  readonly phases: readonly Phase[];
  readonly neutral: readonly NeutralPeriod[];
  /** Phase names at the top of each band, only when the race had more than one phase. */
  readonly familyLabel?: (family: TyreFamily) => string;
  readonly neutralLabel: (kind: NeutralPeriod['kind']) => string;
}

/** Tyre-phase backgrounds and SC/VSC/red-flag hatching behind any lap-based chart. */
export function LapBands({ x, top, bottom, phases, neutral, familyLabel, neutralLabel }: Props) {
  const showPhaseLabels = familyLabel !== undefined && phases.length > 1;
  return (
    <g aria-hidden="true">
      <defs>
        <pattern id="hatch-flag" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="var(--color-flag)" fillOpacity="0.16" />
        </pattern>
        <pattern id="hatch-red" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="var(--color-soft)" fillOpacity="0.3" />
        </pattern>
      </defs>
      {phases.map((phase) => (
        <g key={`phase-${phase.fromLap}`}>
          <rect x={x(phase.fromLap - 0.5)} y={top} width={x(phase.toLap + 0.5) - x(phase.fromLap - 0.5)} height={bottom - top} fill={PHASE_FILL[phase.family]} />
          {showPhaseLabels && (
            <text x={(x(phase.fromLap - 0.5) + x(phase.toLap + 0.5)) / 2} y={top + 13} textAnchor="middle" fontSize={11}>
              {familyLabel(phase.family)}
            </text>
          )}
        </g>
      ))}
      {neutral.map((period) => (
        <g key={`neutral-${period.kind}-${period.fromLap}`}>
          <rect x={x(period.fromLap - 0.5)} y={top} width={x(period.toLap + 0.5) - x(period.fromLap - 0.5)} height={bottom - top} fill={period.kind === 'RED' ? 'url(#hatch-red)' : 'url(#hatch-flag)'} />
          <text x={x(period.fromLap - 0.5) + 2} y={bottom - 4} fontSize={10}>{neutralLabel(period.kind)}</text>
        </g>
      ))}
    </g>
  );
}
