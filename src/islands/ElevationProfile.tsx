import { scaleLinear } from 'd3-scale';
import { area, line } from 'd3-shape';
import { useRef, type PointerEvent } from 'react';
import { runsOf } from '../core/race/duel.ts';
import { CHART_WIDTH, frame, round } from '../components/charts/geometry.ts';
import type { ExplorerProfile } from './lab-types.ts';

interface Props {
  readonly profile: ExplorerProfile;
  readonly cursor: number;
  readonly onCursor: (index: number) => void;
  readonly corners: readonly { readonly number: number; readonly distanceM: number }[];
  /** `corner`: prefix of the corner marks (default "T"; "C" for estimated corners). */
  readonly labels: { readonly elevation: string; readonly speed: string; readonly braking: string; readonly aria: string; readonly corner?: string };
  /** viewBox width; the explorer passes its container width on phones (no sideways scroll). */
  readonly width?: number;
}

/**
 * Altitude (area, left axis) and reference speed (line, right axis) along the lap; drag to scrub.
 * A profile without speed (terrain-only circuits) draws the altitude alone: no speed axis, no braking.
 */
export function ElevationProfile({ profile, cursor, onCursor, corners, labels, width = CHART_WIDTH }: Props) {
  const box = frame(250, { left: 40, right: 44, top: 14, bottom: 30 }, width);
  const host = useRef<HTMLDivElement>(null);
  const x = scaleLinear().domain([0, profile.lengthM]).range([box.left, box.width - box.right]);
  const maxElevation = Math.max(1, ...profile.elevationM);
  const yElevation = scaleLinear().domain([0, maxElevation * 1.1]).range([box.height - box.bottom, box.top]).nice();
  const ySpeed = scaleLinear().domain([0, 360]).range([box.height - box.bottom, box.top]);
  // ≤ ~500 points per path: the chart is 760 units wide, so finer sampling only adds HTML weight.
  const stride = Math.max(1, Math.ceil(profile.distanceM.length / 500));
  const points = profile.distanceM
    .map((d, i) => [d, profile.elevationM[i] ?? 0, profile.referenceSpeedKmh[i] ?? 0] as const)
    .filter((_, i, all) => i % stride === 0 || i === all.length - 1);
  const elevationArea = area<(typeof points)[number]>().digits(1).x((p) => x(p[0])).y0(box.height - box.bottom).y1((p) => yElevation(p[1]))(points) ?? '';
  const speedLine = line<(typeof points)[number]>().digits(1).x((p) => x(p[0])).y((p) => ySpeed(p[2]))(points) ?? '';
  const cursorX = x(profile.distanceM[cursor] ?? 0);
  const hasSpeed = profile.referenceSpeedKmh.length > 0;

  const scrub = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.type === 'pointermove' && event.buttons === 0 && event.pointerType !== 'mouse') return;
    const rect = host.current?.getBoundingClientRect();
    if (rect === undefined) return;
    const distance = x.invert(((event.clientX - rect.left) / rect.width) * box.width);
    onCursor(Math.max(0, Math.min(profile.distanceM.length - 1, Math.round(distance / profile.stepM))));
  };

  return (
    <div ref={host} className="touch-pan-y" onPointerDown={scrub} onPointerMove={scrub}>
      <svg viewBox={`0 0 ${box.width} ${box.height}`} className="chart" role="img" aria-label={labels.aria}>
        {runsOf(profile.referenceBrake.length, (i) => profile.referenceBrake[i] === true).map(([start, end]) => (
          <rect key={start} x={round(x(profile.distanceM[start] ?? 0))} y={box.top} width={round(Math.max(1, x(profile.distanceM[end] ?? 0) - x(profile.distanceM[start] ?? 0)))} height={box.height - box.top - box.bottom} fill="var(--color-soft)" fillOpacity={0.13} />
        ))}
        {yElevation.ticks(4).map((tick) => (
          <g key={`e-${tick}`}><line className="grid" x1={box.left} x2={box.width - box.right} y1={round(yElevation(tick))} y2={round(yElevation(tick))} /><text x={box.left - 6} y={round(yElevation(tick)) + 4} textAnchor="end">{tick} m</text></g>
        ))}
        {hasSpeed && [100, 200, 300].map((tick) => <text key={`s-${tick}`} x={box.width - box.right + 6} y={round(ySpeed(tick)) + 4}>{tick}</text>)}
        <path d={elevationArea} fill="color-mix(in srgb, var(--color-wet) 35%, transparent)" stroke="var(--color-wet)" strokeWidth={1.5} />
        {hasSpeed && <path d={speedLine} fill="none" stroke="var(--color-hard)" strokeOpacity={0.8} strokeWidth={1.2} />}
        {corners.filter((c, i, all) => c.distanceM <= profile.lengthM && (i === 0 || x(c.distanceM) - x(all[i - 1]?.distanceM ?? 0) > 26)).map((corner) => (
          <text key={corner.number} x={round(x(corner.distanceM))} y={box.height - 10} textAnchor="middle" fontSize={10}>{labels.corner ?? 'T'}{corner.number}</text>
        ))}
        <line x1={round(cursorX)} x2={round(cursorX)} y1={box.top} y2={box.height - box.bottom} stroke="var(--color-accent)" strokeWidth={2} />
        <circle cx={round(cursorX)} cy={round(yElevation(profile.elevationM[cursor] ?? 0))} r={4.5} fill="var(--color-accent)" />
      </svg>
      <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-fog" aria-hidden="true">
        <span><i className="mr-1 inline-block h-2 w-3 bg-wet align-middle" />{labels.elevation}</span>
        {hasSpeed && <span><i className="mr-1 inline-block h-0.5 w-3 bg-hard align-middle" />{labels.speed}</span>}
        {hasSpeed && <span><i className="mr-1 inline-block h-2 w-3 bg-soft/40 align-middle" />{labels.braking}</span>}
      </p>
    </div>
  );
}
