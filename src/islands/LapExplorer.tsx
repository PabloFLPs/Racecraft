// Interactive lap chart: pick drivers, hover a lap. Hydrated with client:visible.
// The same LapChart renders the static version of every other lap-based chart.

import { useRef, useState, type PointerEvent, type CSSProperties } from 'react';
import type { NeutralPeriod } from '../core/race/insights.ts';
import type { Phase } from '../core/race/types.ts';
import { COMPOUND_COLOR, dashedTeammates } from '../components/charts/colors.ts';
import { CHART_WIDTH, frame, lapScale } from '../components/charts/geometry.ts';
import { LapChart, type LapSeries } from '../components/charts/LapChart.tsx';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { DriverPicker, type PickerDriver } from './DriverPicker.tsx';
import { decodeLapData } from './lap-payload.ts';
import { useMyDriver } from './my-driver.ts';
import { chartWidthFor, driversFromSearch, driversToParam, useElementWidth, useSearch, writeSearchParam } from './url-state.ts';

export type LapMetric = 'positions' | 'gaps' | 'lapTimes';

interface Props {
  readonly locale: Locale;
  readonly metric: LapMetric;
  readonly totalLaps: number;
  readonly phases: readonly Phase[];
  readonly neutral: readonly NeutralPeriod[];
  readonly drivers: readonly PickerDriver[];
  /** encodeLapData(...) on the server: values per driver, compounds and excluded laps for lap times. */
  readonly payload: string;
  readonly initial: readonly string[];
  readonly ariaLabel: string;
  /** Query parameter that carries this chart's drivers in a shared link (`?positions=VER-NOR`). */
  readonly linkKey: string;
  /** The neutral bands are estimated from lap times, not read from race control (timing-only series). */
  readonly neutralEstimated?: boolean;
}

/** Horizontal padding of .chart-frame (12 px each side), removed from the measured width. */
const FRAME_PADDING = 24;

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] ?? 0;
}

export default function LapExplorer(props: Props) {
  const [data] = useState(() => decodeLapData(props.payload));
  const { t, f } = i18n(props.locale);
  // Selection: the reader's own choice, else the link's (?<linkKey>=…), else the page default.
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const search = useSearch();
  const linked = driversFromSearch(search, props.linkKey, new Set(props.drivers.map((d) => d.code)));
  const selected: ReadonlySet<string> = chosen ?? new Set(linked ?? props.initial);
  const choose = (next: ReadonlySet<string>): void => {
    setChosen(next);
    writeSearchParam(props.linkKey, driversToParam(props.drivers.map((d) => d.code).filter((code) => next.has(code))));
  };
  const [hoverLap, setHoverLap] = useState<number | null>(null);
  // The table is built only once opened: closed, it costs nothing in the page HTML.
  const [tableOpen, setTableOpen] = useState(false);
  const svgHost = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const narrowWidth = chartWidthFor(useElementWidth(host) - FRAME_PADDING);
  const chartWidth = narrowWidth ?? CHART_WIDTH;

  // Cheap to recompute (≤ 22 drivers × ~70 laps): no manual memoisation.
  const [mine] = useMyDriver();
  const visible = dashedTeammates(props.drivers.filter((d) => selected.has(d.code) || d.code === mine));

  const series: LapSeries[] = visible.map((driver) => {
    const raw = data.values[driver.code] ?? [];
    const excluded = new Set(data.excluded?.[driver.code] ?? []);
    const values = props.metric === 'lapTimes' ? raw.map((value, index) => (excluded.has(index + 1) ? null : value)) : raw;
    const compounds = data.compounds?.[driver.code];
    return {
      id: driver.code, label: driver.label, color: driver.color, dashed: driver.dashed, values, emphasis: driver.code === mine,
      ...(compounds === undefined ? {} : { pointColors: compounds.map((compound) => COMPOUND_COLOR[compound]) }),
    };
  });

  const scale = (() => {
    if (props.metric === 'positions') {
      const count = props.drivers.length;
      return { domain: [1, count] as const, ticks: [1, 5, 10, 15, 20, 25, 30, 35, 40].filter((p) => p <= count), label: (v: number) => `P${v}`, invert: true };
    }
    const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null)).sort((a, b) => a - b);
    if (props.metric === 'gaps') {
      const top = Math.max(5, (all[all.length - 1] ?? 0) * 1.05); // never clip a real gap
      const step = top > 60 ? 20 : top > 25 ? 10 : 5;
      return { domain: [0, top] as const, ticks: Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step), label: (v: number) => `${f.num(v, 0)} s`, invert: false };
    }
    const low = quantile(all, 0.02) - 0.5;
    const high = quantile(all, 0.97) + 0.5;
    // A narrow range (Stock Car: 1:22–1:24) gets half-second ticks, labelled with their tenth.
    const step = high - low > 8 ? 2 : high - low < 3.5 ? 0.5 : 1;
    const first = Math.ceil(low / step) * step;
    const label = step < 1 ? (v: number) => f.lapTime(v).replace(/(\.\d)\d+$/, '$1') : (v: number) => f.lapTime(v).replace(/\.\d+$/, '');
    return { domain: [low, high] as const, ticks: Array.from({ length: Math.floor((high - first) / step) + 1 }, (_, i) => first + i * step), label, invert: false };
  })();

  const onPointer = (event: PointerEvent<HTMLDivElement>): void => {
    const svg = svgHost.current?.querySelector('svg');
    if (svg === null || svg === undefined) return;
    const rect = svg.getBoundingClientRect();
    const box = frame(360, { right: props.metric === 'lapTimes' ? 16 : 56 }, chartWidth);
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
    <div ref={setHost}>
      <DriverPicker drivers={props.drivers} selected={selected} onChange={choose} labels={{ group: t.debrief.picker.label, top: t.debrief.picker.top(5), all: t.debrief.picker.all, none: t.debrief.picker.none }} />
      <div
        className="chart-frame relative overflow-x-auto"
        tabIndex={0}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onKeyDown={(event) => {
          // Keyboard reading: arrows step one lap, Home/End jump to the ends, Escape clears.
          const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          if (step !== 0) {
            event.preventDefault();
            setHoverLap(Math.min(props.totalLaps, Math.max(1, (hoverLap ?? (step > 0 ? 0 : props.totalLaps + 1)) + step)));
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            setHoverLap(event.key === 'Home' ? 1 : props.totalLaps);
          } else if (event.key === 'Escape') setHoverLap(null);
        }}
      >
        <div ref={svgHost} className={narrowWidth === null ? 'min-w-[640px] touch-pan-y' : 'touch-pan-y'} data-chart-width={chartWidth} style={{ '--chart-height': '360px' } as CSSProperties} onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHoverLap(null); /* a finger lifting keeps the lap it tapped */ }}>
          <LapChart
            totalLaps={props.totalLaps} phases={props.phases} neutral={props.neutral} series={series}
            yDomain={scale.domain} invert={scale.invert} yTicks={scale.ticks} yTickLabel={scale.label}
            mode={props.metric === 'lapTimes' ? 'dots' : 'line'} familyLabel={(family) => t.tyres.family[family]} neutralLabel={(kind) => (props.neutralEstimated === true ? t.stockCar.slowLaps.band : t.neutral[kind])}
            highlightLap={hoverLap} ariaLabel={props.ariaLabel} width={chartWidth}
          />
        </div>
      </div>
      {/* The readout sits under the chart, never over its labels, and lists every selected driver. */}
      <div aria-live="polite" className="mt-2 flex min-h-6 flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
        {hoverLap === null ? (
          <span className="text-fog">{t.debrief.hover.hint}</span>
        ) : readout.length === 0 ? (
          <><span className="font-semibold">{t.debrief.hover.lap(hoverLap)}</span> <span className="text-fog" data-left-out>{t.debrief.hover.leftOut}</span></>
        ) : (
          <>
            <span className="font-semibold">{t.debrief.hover.lap(hoverLap)}</span>
            {readout.map(({ s, value }) => (
              <span key={s.id} className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" /><span className="font-semibold">{s.label}</span> {valueText(value)}</span>
            ))}
          </>
        )}
      </div>
      <details className="lap-table mt-2" onToggle={(event) => setTableOpen(event.currentTarget.open)}>
        <summary className="btn inline-flex w-fit">{t.debrief.lapTable.show}</summary>
        {tableOpen && (series.length === 0 ? <p className="note mt-2">{t.debrief.lapTable.empty}</p> : (
          <div className="table-scroll mt-2 max-h-[28rem] overflow-y-auto" tabIndex={0}>
            <table className="data-table">
              <caption className="sr-only">{t.debrief.lapTable.caption(props.ariaLabel)}</caption>
              <thead><tr><th scope="col" className="num">{t.debrief.lapTable.lap}</th>{series.map((s) => <th key={s.id} scope="col" className="num"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />{s.label}</th>)}</tr></thead>
              <tbody>
                {Array.from({ length: props.totalLaps }, (_, index) => (
                  <tr key={index}><th scope="row" className="num">{index + 1}</th>{series.map((s) => {
                    const value = s.values[index] ?? null;
                    return <td key={s.id} className="num">{value === null ? '—' : valueText(value)}</td>;
                  })}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </details>
    </div>
  );
}
