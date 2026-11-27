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
  /** 'bands': backgrounds and phase names (drawn under the series); 'labels': the SC/VSC/red-flag
   * names, drawn over the series with a halo in the surface colour so lines never cross the text. */
  readonly layer?: 'bands' | 'labels';
}

/** Tyre-phase backgrounds and SC/VSC/red-flag hatching behind any lap-based chart. */
export function LapBands({ x: scale, top, bottom, phases, neutral, familyLabel, neutralLabel, layer = 'bands' }: Props) {
  // A tenth of a unit is below a pixel; fewer digits keep the server-rendered page light.
  const x = (lap: number): number => Math.round(scale(lap) * 10) / 10;
  const showPhaseLabels = familyLabel !== undefined && phases.length > 1;
  // Neutral labels stack upwards while they would overlap the previous one (SC → red flag → SC).
  const labelRows: number[] = [];
  neutral.forEach((period, index) => {
    const before = neutral[index - 1];
    const crowded = before !== undefined && x(period.fromLap - 0.5) - x(before.fromLap - 0.5) < neutralLabel(before.kind).length * 6 + 6;
    labelRows.push(crowded ? ((labelRows[index - 1] ?? 0) + 1) % 3 : 0);
  });
  if (layer === 'labels') {
    return (
      <g aria-hidden="true">
        {neutral.map((period, index) => (
          <text key={`neutral-label-${period.kind}-${period.fromLap}`} x={x(period.fromLap - 0.5) + 2} y={bottom - 4 - (labelRows[index] ?? 0) * 12} fontSize={10}
            style={{ paintOrder: 'stroke', stroke: 'var(--color-surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>{neutralLabel(period.kind)}</text>
        ))}
      </g>
    );
  }
  return (
    <g aria-hidden="true">
      <defs>
        <pattern id="hatch-flag" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="var(--color-flag)" style={{ fillOpacity: 'var(--hatch-flag-opacity)' }} />
        </pattern>
        <pattern id="hatch-red" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="var(--color-soft)" fillOpacity="0.3" />
        </pattern>
      </defs>
      {phases.map((phase) => (
        <g key={`phase-${phase.fromLap}`}>
          <rect x={x(phase.fromLap - 0.5)} y={top} width={x(phase.toLap + 0.5) - x(phase.fromLap - 0.5)} height={bottom - top} fill={PHASE_FILL[phase.family]} />
          {showPhaseLabels && (
            <text x={(x(phase.fromLap - 0.5) + x(phase.toLap + 0.5)) / 2} y={top - 6} textAnchor="middle" fontSize={11}>
              {familyLabel(phase.family)}
            </text>
          )}
        </g>
      ))}
      {neutral.map((period) => {
        const left = x(period.fromLap - 0.5);
        return (
          <g key={`neutral-${period.kind}-${period.fromLap}`}>
            <rect x={left} y={top} width={x(period.toLap + 0.5) - left} height={bottom - top} fill={period.kind === 'RED' ? 'url(#hatch-red)' : 'url(#hatch-flag)'} />
          </g>
        );
      })}
    </g>
  );
}
