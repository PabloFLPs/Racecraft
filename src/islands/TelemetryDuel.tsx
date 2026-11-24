// Any two drivers' fastest race laps. Telemetry is fetched from a static JSON endpoint when the card
// becomes visible, so the race page itself stays small.
import { scaleLinear } from 'd3-scale';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { brakeRuns, compareLaps } from '../core/race/duel.ts';
import type { Corner, DriverLapTrace, TrackPath } from '../core/race/types.ts';
import { GhostDuel } from './GhostDuel.tsx';
import { CURSOR_EVENT, emitCursor } from './lab-types.ts';
import { CHART_WIDTH, frame, round } from '../components/charts/geometry.ts';
import { chartWidthFor, useElementWidth } from './url-state.ts';
import { i18n } from '../i18n/index.ts';
import { useMyDriver } from './my-driver.ts';
import type { Locale } from '../i18n/locales.ts';

export interface DuelOption {
  readonly code: string;
  readonly name: string;
  readonly label: string;
  readonly color: string;
}

export interface TelemetryPayload {
  readonly stepM: number;
  readonly distanceM: readonly number[];
  readonly drivers: Readonly<Record<string, DriverLapTrace>>;
  /** Shared track path on the same grid (positions along the lap only), null without position data. */
  readonly path: TrackPath | null;
}

interface Props {
  readonly locale: Locale;
  readonly url: string;
  readonly options: readonly DuelOption[];
  readonly defaultPair: readonly [string, string];
  readonly corners: readonly Corner[];
  /** Heading element to keep in sync with the picked pair (the export reads it at click time). */
  readonly titleId: string;
}

/** Deep link: ?duel=NOR-VER opens the duel with that pair (both must have telemetry). */
export function pairFromSearch(search: string, available: ReadonlySet<string>): readonly [string, string] | null {
  const match = /^([A-Z]{3})-([A-Z]{3})$/.exec(new URLSearchParams(search).get('duel') ?? '');
  if (match === null) return null;
  const [, a = '', b = ''] = match;
  return a !== b && available.has(a) && available.has(b) ? [a, b] : null;
}

function writePairToUrl(pair: readonly [string, string]): void {
  const url = new URL(window.location.href);
  url.searchParams.set('duel', `${pair[0]}-${pair[1]}`);
  window.history.replaceState(window.history.state, '', url);
}

type Load = { readonly state: 'loading' } | { readonly state: 'failed' } | { readonly state: 'ready'; readonly data: TelemetryPayload };

export default function TelemetryDuel({ locale, url, options, defaultPair, corners, titleId }: Props) {
  const { t, f } = i18n(locale);
  const copy = t.debrief.duel;
  const id = useId();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [pair, setPair] = useState<readonly [string, string]>(defaultPair);
  const [mine] = useMyDriver();
  // Read inside the fetch callback without refetching when the choice changes.
  const mineRef = useRef(mine);
  useEffect(() => {
    mineRef.current = mine;
  }, [mine]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<TelemetryPayload>;
      })
      .then((data) => {
        setLoad({ state: 'ready', data });
        // Applied after the data arrives (not during hydration), so server and client markup agree.
        const available = new Set(Object.keys(data.drivers));
        const linked = pairFromSearch(window.location.search, available);
        if (linked !== null) setPair(linked);
        else if (mineRef.current !== null && available.has(mineRef.current) && !defaultPair.includes(mineRef.current)) {
          // Follow "my driver": compare them with the winner (or P2 when they won).
          const rival = defaultPair[0] === mineRef.current ? defaultPair[1] : defaultPair[0];
          setPair([mineRef.current, rival]);
        }
      })
      .catch((error: unknown) => {
        // Aborted because the island unmounted (navigation): nothing to show, nothing went wrong.
        if (error instanceof DOMException && error.name === 'AbortError') return;
        console.error('Telemetry duel failed to load', error);
        setLoad({ state: 'failed' });
      });
    return () => controller.abort();
  }, [url, defaultPair]);

  const byCode = useMemo(() => new Map(options.map((option) => [option.code, option])), [options]);
  const [codeA, codeB] = pair;
  const optionA = byCode.get(codeA);
  const optionB = byCode.get(codeB);

  useEffect(() => {
    const title = document.getElementById(titleId);
    if (title !== null && optionA !== undefined && optionB !== undefined) title.textContent = copy.title(optionA.name, optionB.name);
  }, [titleId, optionA, optionB, copy]);

  const choose = (which: 0 | 1, code: string): void => {
    const other = pair[which === 0 ? 1 : 0];
    // Never compare a driver with himself: move the other picker to the next available driver.
    const fallback = options.find((option) => option.code !== code)?.code ?? other;
    const otherCode = other === code ? fallback : other;
    const next: readonly [string, string] = which === 0 ? [code, otherCode] : [otherCode, code];
    setPair(next);
    writePairToUrl(next);
  };

  const picker = (which: 0 | 1) => (
    <label className="field" htmlFor={`${id}-${which}`}>
      {which === 0 ? copy.pickA : copy.pickB}
      <select id={`${id}-${which}`} className="select max-w-[19rem]" value={pair[which]} onChange={(event) => choose(which, event.target.value)}>
        {options.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
      </select>
    </label>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        {picker(0)}
        <button type="button" className="btn swap-button" onClick={() => {
          setPair([codeB, codeA]);
          writePairToUrl([codeB, codeA]);
        }} aria-label={copy.swap} title={copy.swap}>
          <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
        </button>
        {picker(1)}
      </div>
      {load.state === 'loading' && <div className="skeleton h-[470px]" role="status" aria-label={copy.loading} />}
      {load.state === 'failed' && <p className="callout" role="alert">{copy.loadFailed}</p>}
      {load.state === 'ready' && optionA !== undefined && optionB !== undefined && (
        // Keyed by the pair: a new comparison fades in instead of snapping.
        <div key={`${optionA.code}-${optionB.code}`} className="anim-fade">
          <DuelChart data={load.data} a={optionA} b={optionB} corners={corners} t={t} f={f} />
        </div>
      )}
    </div>
  );
}

function DuelChart({ data, a, b, corners, t, f }: {
  readonly data: TelemetryPayload; readonly a: DuelOption; readonly b: DuelOption; readonly corners: readonly Corner[];
  readonly t: ReturnType<typeof i18n>['t']; readonly f: ReturnType<typeof i18n>['f'];
}) {
  const copy = t.debrief.duel;
  const traceA = data.drivers[a.code];
  const traceB = data.drivers[b.code];
  const [cursorM, setCursorM] = useState<number | null>(null);
  useEffect(() => {
    const onCursor = (event: Event): void => {
      if (event instanceof CustomEvent && typeof event.detail === 'number') setCursorM(event.detail);
    };
    window.addEventListener(CURSOR_EVENT, onCursor);
    return () => window.removeEventListener(CURSOR_EVENT, onCursor);
  }, []);
  // Phones: draw at the container's width (minus .chart-frame padding) instead of scrolling sideways.
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const narrowWidth = chartWidthFor(useElementWidth(host) - 24);
  if (traceA === undefined || traceB === undefined) return <p className="callout">{copy.none}</p>;
  const duel = compareLaps(data.distanceM, data.stepM, traceA, traceB, corners);
  const colorB = b.color.toLowerCase() === a.color.toLowerCase() ? 'var(--color-chalk)' : b.color;
  const box = frame(470, { left: 46, top: 26, bottom: 30 }, narrowWidth ?? CHART_WIDTH);
  const speedBottom = 290;
  const deltaTop = 330;
  const maxDistance = data.distanceM[data.distanceM.length - 1] ?? 1;
  const x = scaleLinear().domain([0, maxDistance]).range([box.left, box.width - box.right]);
  const speeds = [...traceA.speedKmh, ...traceB.speedKmh];
  const ySpeed = scaleLinear().domain([Math.max(0, Math.min(...speeds) - 10), Math.max(...speeds) + 10]).range([speedBottom - 14, box.top]).nice();
  const extent = Math.max(0.2, ...duel.deltaSec.map(Math.abs));
  const yDelta = scaleLinear().domain([-extent, extent]).range([box.height - box.bottom, deltaTop]);
  const line = (values: readonly number[], y: (v: number) => number): string => values.map((value, i) => `${round(x(data.distanceM[i] ?? 0))},${round(y(value))}`).join(' ');
  const where = (segment: { atM: number; corner: number | null }): string => (segment.corner === null ? copy.atDistance(f.num(segment.atM, 0)) : copy.nearCorner(segment.corner));
  const summary = [
    duel.finalDeltaSec >= 0 ? copy.summaryBehind(a.code, b.code, `${f.num(duel.finalDeltaSec, 3)} s`) : copy.summaryAhead(a.code, b.code, `${f.num(-duel.finalDeltaSec, 3)} s`),
    duel.biggestLoss === null ? '' : `${copy.lossAt(b.code, where(duel.biggestLoss), `${f.num(duel.biggestLoss.sec, 2)} s`)}${duel.biggestGain === null ? '.' : ` ${copy.gainAt(where(duel.biggestGain), `${f.num(-duel.biggestGain.sec, 2)} s`)}.`}`,
    copy.topSpeeds(a.code, duel.topSpeedA, b.code, duel.topSpeedB),
  ].filter((part) => part !== '').join(' ');
  const brakeBars = (trace: DriverLapTrace, y: number, color: string) => brakeRuns(trace.brake).map(([start, end]) => (
    <rect key={`${y}-${start}`} x={round(x(data.distanceM[start] ?? 0))} y={y} width={round(Math.max(1, x(data.distanceM[end] ?? 0) - x(data.distanceM[start] ?? 0)))} height={5} fill={color} opacity={0.85} />
  ));
  return (
    <>
      <p className="measure mb-3 text-sm" aria-live="polite" data-export-lede>{summary}</p>
      {/* Legend in HTML, so it wraps on a phone instead of running off a narrow chart. */}
      <p className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold" data-testid="duel-legend">
        {[{ option: a, trace: traceA, stroke: a.color, dash: undefined }, { option: b, trace: traceB, stroke: colorB, dash: '5 3' }].map(({ option, trace, stroke, dash }) => (
          <span key={option.code} className="inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke={stroke} strokeWidth="2.5" strokeDasharray={dash} /></svg>
            {option.code} {t.units.lap(trace.lap)} {f.lapTime(trace.lapTimeSec)}
          </span>
        ))}
      </p>
      <div ref={setHost} className="chart-frame overflow-x-auto" tabIndex={0}>
        <svg viewBox={`0 0 ${box.width} ${box.height}`} className={narrowWidth === null ? 'chart min-w-[640px]' : 'chart'} data-chart-width={box.width} role="img" aria-label={summary}
          onPointerMove={(event) => {
            // Hovering the chart moves the shared cursor (the ghost lap follows).
            const bounds = event.currentTarget.getBoundingClientRect();
            const viewX = ((event.clientX - bounds.left) / bounds.width) * box.width;
            const distance = x.invert(viewX);
            if (distance >= 0 && distance <= maxDistance) emitCursor(distance);
          }}>
          {ySpeed.ticks(5).map((v) => (
            <g key={`s-${v}`}><line className="grid" x1={box.left} x2={box.width - box.right} y1={round(ySpeed(v))} y2={round(ySpeed(v))} /><text x={box.left - 6} y={round(ySpeed(v)) + 4} textAnchor="end">{v}</text></g>
          ))}
          <text x={box.left} y={14} fontSize={11}>{copy.speed}</text>
          {corners.filter((corner, i, all) => corner.distanceM <= maxDistance && (i === 0 || x(corner.distanceM) - x(all[i - 1]?.distanceM ?? 0) > 22)).map((corner) => (
            <g key={`c-${corner.number}`}>
              <line x1={round(x(corner.distanceM))} x2={round(x(corner.distanceM))} y1={box.top} y2={box.height - box.bottom} stroke="var(--color-line)" strokeDasharray="2 4" />
              <text x={round(x(corner.distanceM))} y={box.height - 10} textAnchor="middle" fontSize={10}>T{corner.number}</text>
            </g>
          ))}
          {brakeBars(traceA, speedBottom, a.color)}
          {brakeBars(traceB, speedBottom + 8, colorB)}
          <text x={box.width - box.right} y={speedBottom + 26} textAnchor="end" fontSize={10}>{copy.braking}</text>
          <polyline points={line(traceA.speedKmh, ySpeed)} fill="none" stroke={a.color} strokeWidth={1.8} />
          <polyline points={line(traceB.speedKmh, ySpeed)} fill="none" stroke={colorB} strokeWidth={1.8} strokeDasharray="5 3" />
          {yDelta.ticks(4).filter((v) => v !== 0).map((v) => (
            <g key={`d-${v}`}><line className="grid" x1={box.left} x2={box.width - box.right} y1={round(yDelta(v))} y2={round(yDelta(v))} /><text x={box.left - 6} y={round(yDelta(v)) + 4} textAnchor="end" fontSize={10}>{f.signed(v, 2)}</text></g>
          ))}
          <line className="axis-zero" x1={box.left} x2={box.width - box.right} y1={round(yDelta(0))} y2={round(yDelta(0))} />
          <text x={box.left + 4} y={round(yDelta(extent * 0.75))} fontSize={10}>{copy.bLoses(b.code)}</text>
          <text x={box.left + 4} y={round(yDelta(-extent * 0.75))} fontSize={10}>{copy.bGains(b.code)}</text>
          <polyline points={line(duel.deltaSec, yDelta)} fill="none" stroke="var(--color-accent)" strokeWidth={2} />
          {cursorM !== null && cursorM <= maxDistance && (
            <line x1={round(x(cursorM))} x2={round(x(cursorM))} y1={box.top} y2={box.height - box.bottom} stroke="var(--color-accent)" strokeWidth={1.5} data-testid="duel-cursor" />
          )}
          <text x={box.width - box.right} y={round(yDelta(duel.finalDeltaSec)) - 6} textAnchor="end" fontWeight={700} style={{ fill: 'var(--color-accent)' }}>{f.signed(duel.finalDeltaSec, 3)} s</text>
        </svg>
      </div>
      {data.path === null
        ? <p className="callout mt-4">{copy.ghost.noPath}</p>
        : <GhostDuel t={t} f={f} distanceM={data.distanceM} stepM={data.stepM} path={data.path} a={{ code: a.code, color: a.color, trace: traceA }} b={{ code: b.code, color: colorB, trace: traceB }} sameColor={colorB !== b.color} />}
    </>
  );
}
