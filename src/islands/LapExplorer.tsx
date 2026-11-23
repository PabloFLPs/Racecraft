// Interactive lap chart: pick drivers, hover a lap. Hydrated with client:visible.
// The same LapChart renders the static version of every other lap-based chart.

import { useRef, useState, type PointerEvent } from 'react';
import type { NeutralPeriod } from '../core/race/insights.ts';
import type { Compound, Phase } from '../core/race/types.ts';
import { COMPOUND_COLOR, dashedTeammates } from '../components/charts/colors.ts';
import { frame, lapScale } from '../components/charts/geometry.ts';
import { LapChart, type LapSeries } from '../components/charts/LapChart.tsx';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { DriverPicker, type PickerDriver } from './DriverPicker.tsx';

export type LapMetric = 'positions' | 'gaps' | 'lapTimes';

interface Props {
  readonly locale: Locale;
  readonly metric: LapMetric;
  readonly totalLaps: number;
  readonly phases: readonly Phase[];
  readonly neutral: readonly NeutralPeriod[];
  readonly drivers: readonly PickerDriver[];
  /** values[code][lap - 1] */
  readonly values: Readonly<Record<string, readonly (number | null)[]>>;
  /** Lap-time charts colour each dot by compound. */
  readonly compounds?: Readonly<Record<string, readonly Compound[]>>;
  /** Lap-time charts: laps excluded from the scale (pit, neutralised). */
  readonly excludedLaps?: Readonly<Record<string, readonly number[]>>;
  readonly initial: readonly string[];
  readonly ariaLabel: string;
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] ?? 0;
}

export default function LapExplorer(props: Props) {
  const { t, f } = i18n(props.locale);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(props.initial));
  const [hoverLap, setHoverLap] = useState<number | null>(null);
  const svgHost = useRef<HTMLDivElement>(null);

  // Cheap to recompute (≤ 22 drivers × ~70 laps): no manual memoisation.
  const visible = dashedTeammates(props.drivers.filter((d) => selected.has(d.code)));

  const series: LapSeries[] = visible.map((driver) => {
    const raw = props.values[driver.code] ?? [];
    const excluded = new Set(props.excludedLaps?.[driver.code] ?? []);
    const values = props.metric === 'lapTimes' ? raw.map((value, index) => (excluded.has(index + 1) ? null : value)) : raw;
    const compounds = props.compounds?.[driver.code];
    return {
      id: driver.code, label: driver.code, color: driver.color, dashed: driver.dashed, values,
      ...(compounds === undefined ? {} : { pointColors: compounds.map((compound) => COMPOUND_COLOR[compound]) }),
    };
  });

  const scale = (() => {
    if (props.metric === 'positions') {
      const count = props.drivers.length;
      return { domain: [1, count] as const, ticks: [1, 5, 10, 15, 20].filter((p) => p <= count), label: (v: number) => `P${v}`, invert: true };
    }
    const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null)).sort((a, b) => a - b);
    if (props.metric === 'gaps') {
      const top = Math.max(5, (all[all.length - 1] ?? 0) * 1.05); // never clip a real gap
      const step = top > 60 ? 20 : top > 25 ? 10 : 5;
      return { domain: [0, top] as const, ticks: Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step), label: (v: number) => `${f.num(v, 0)} s`, invert: false };
    }
    const low = quantile(all, 0.02) - 0.5;
    const high = quantile(all, 0.97) + 0.5;
    const step = high - low > 8 ? 2 : 1;
    const first = Math.ceil(low / step) * step;
    return { domain: [low, high] as const, ticks: Array.from({ length: Math.floor((high - first) / step) + 1 }, (_, i) => first + i * step), label: (v: number) => f.lapTime(v).replace(/\.\d+$/, ''), invert: false };
  })();

  const onPointer = (event: PointerEvent<HTMLDivElement>): void => {
    const svg = svgHost.current?.querySelector('svg');
    if (svg === null || svg === undefined) return;
    const rect = svg.getBoundingClientRect();
    const box = frame(360, { right: props.metric === 'lapTimes' ? 16 : 56 });
    const x = lapScale(props.totalLaps, box);
    const lap = Math.round(x.invert(((event.clientX - rect.left) / rect.width) * box.width));
    setHoverLap(lap >= 1 && lap <= props.totalLaps ? lap : null);
  };

  const readout = hoverLap === null ? [] : series
    .map((s) => ({ s, value: s.values[hoverLap - 1] ?? null }))
    .filter((entry): entry is { s: LapSeries; value: number } => entry.value !== null)
    .sort((a, b) => a.value - b.value); // best first for every metric (P1, smallest gap, fastest lap)

  const valueText = (value: number): string => (props.metric === 'positions' ? `P${value}` : props.metric === 'gaps' ? `${f.signed(value)} s` : f.lapTime(value));

  return (
    <div>
      <DriverPicker drivers={props.drivers} selected={selected} onChange={setSelected} labels={{ group: t.debrief.picker.label, top: t.debrief.picker.top(5), all: t.debrief.picker.all, none: t.debrief.picker.none }} />
      <div className="chart-frame relative overflow-x-auto" tabIndex={0}>
        <div ref={svgHost} className="min-w-[640px] touch-pan-y" onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={() => setHoverLap(null)}>
          <LapChart
            totalLaps={props.totalLaps} phases={props.phases} neutral={props.neutral} series={series}
            yDomain={scale.domain} invert={scale.invert} yTicks={scale.ticks} yTickLabel={scale.label}
            mode={props.metric === 'lapTimes' ? 'dots' : 'line'} familyLabel={(family) => t.tyres.family[family]} neutralLabel={(kind) => t.neutral[kind]}
            highlightLap={hoverLap} ariaLabel={props.ariaLabel}
          />
        </div>
        <div aria-live="polite" className="pointer-events-none absolute right-3 top-3 min-w-28 rounded-md bg-asphalt/90 px-2 py-1 text-xs shadow-sm transition-opacity duration-150" style={{ opacity: hoverLap === null || readout.length === 0 ? 0 : 1 }}>
          {hoverLap !== null && <div className="mb-0.5 font-semibold">{t.debrief.hover.lap(hoverLap)}</div>}
          {readout.slice(0, 10).map(({ s, value }) => (
            <div key={s.id} className="flex justify-between gap-3"><span style={{ color: s.color }}>{s.label}</span><span>{valueText(value)}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}
