// Live rain radar around a circuit (ADR 0024, proposed): the last ~2 h of RainViewer radar frames,
// drawn over range rings like an engineer's weather screen. Nothing is fetched until the visitor turns it
// on (their browser then talks to RainViewer). Past frames only: the free API has no forecast.
import { useEffect, useMemo, useState } from 'react';
import { project, radarWindow, TILE_PX } from '../core/weather/radar-window.ts';
import { i18n, type Locale } from '../i18n/index.ts';

export const RAINVIEWER_MAPS = 'https://api.rainviewer.com/public/weather-maps.json';
/** The free tier's highest zoom (since 2026-01-01). */
const ZOOM = 7;
const RADIUS_KM = 150;
const RINGS_KM = [25, 50, 100, 150] as const;
const FRAME_MS = 700;

interface Place { readonly name: string; readonly latitude: number; readonly longitude: number }
interface Props {
  readonly locale: Locale;
  readonly latitude: number;
  readonly longitude: number;
  readonly places: readonly Place[];
}
interface Frame { readonly time: number; readonly path: string }
type State = { readonly kind: 'idle' } | { readonly kind: 'loading' } | { readonly kind: 'failed' } | { readonly kind: 'ready'; readonly host: string; readonly frames: readonly Frame[] };

/** weather-maps.json → past radar frames, oldest first; null when the shape is not the expected one. */
export function readFrames(raw: unknown): { readonly host: string; readonly frames: readonly Frame[] } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { host, radar } = raw as { host?: unknown; radar?: unknown };
  if (typeof host !== 'string' || !host.startsWith('https://') || typeof radar !== 'object' || radar === null) return null;
  const past = (radar as { past?: unknown }).past;
  if (!Array.isArray(past)) return null;
  const frames = past.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { time, path } = item as { time?: unknown; path?: unknown };
    return typeof time === 'number' && typeof path === 'string' && path.startsWith('/') ? [{ time, path }] : [];
  });
  return frames.length === 0 ? null : { host, frames: [...frames].sort((a, b) => a.time - b.time) };
}

export default function RainRadar({ locale, latitude, longitude, places }: Props) {
  const { t } = i18n(locale);
  const r = t.cristais.radar;
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const view = useMemo(() => radarWindow(latitude, longitude, ZOOM, RADIUS_KM), [latitude, longitude]);
  const clock = useMemo(() => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }), [locale]);

  const load = (): void => {
    setState({ kind: 'loading' });
    fetch(RAINVIEWER_MAPS)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((raw: unknown) => {
        const read = readFrames(raw);
        if (read === null) {
          setState({ kind: 'failed' });
          return;
        }
        setState({ kind: 'ready', ...read });
        setIndex(read.frames.length - 1);
      })
      .catch(() => setState({ kind: 'failed' }));
  };

  const count = state.kind === 'ready' ? state.frames.length : 0;
  useEffect(() => {
    if (!playing || count === 0) return undefined;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), FRAME_MS);
    return () => window.clearInterval(timer);
  }, [playing, count]);

  if (state.kind !== 'ready') {
    return (
      <div className="radar-panel" data-radar data-radar-state={state.kind}>
        {state.kind === 'loading' ? <p role="status">{r.loading}</p> : (
          <>
            {state.kind === 'failed' && <p role="alert">{r.failed}</p>}
            <button type="button" className="btn" onClick={load} data-radar-start>{state.kind === 'failed' ? r.retry : r.start}</button>
            <p className="note mt-2">{r.privacy}</p>
          </>
        )}
      </div>
    );
  }

  const frame = state.frames[Math.min(index, state.frames.length - 1)] as Frame;
  const time = (unix: number): string => clock.format(new Date(unix * 1000));
  const { centreX: cx, centreY: cy, radiusPx: rad, kmPerPx } = view;
  const size = rad * 2;
  return (
    <div className="radar-panel" data-radar data-radar-state="ready">
      <svg viewBox={`${cx - rad} ${cy - rad} ${size} ${size}`} className="radar-screen" role="img" aria-label={r.aria(time(frame.time))} data-radar-frames={state.frames.length}>
        <defs>
          <clipPath id="radar-clip"><circle cx={cx} cy={cy} r={rad} /></clipPath>
        </defs>
        <circle cx={cx} cy={cy} r={rad} className="radar-bg" />
        <g clipPath="url(#radar-clip)">
          {view.tiles.map((tile) => (
            <image key={`${frame.path}-${tile.x}-${tile.y}`} href={`${state.host}${frame.path}/${TILE_PX}/${ZOOM}/${tile.x}/${tile.y}/2/1_1.png`} x={tile.left} y={tile.top} width={TILE_PX} height={TILE_PX} className="radar-tile" />
          ))}
        </g>
        {RINGS_KM.map((km) => (
          <g key={km}>
            <circle cx={cx} cy={cy} r={km / kmPerPx} className="radar-ring" />
            <text x={cx + km / kmPerPx - 1.5} y={cy - 2} textAnchor="end" className="radar-ring-label">{r.rings(km)}</text>
          </g>
        ))}
        <line x1={cx} y1={cy - rad} x2={cx} y2={cy + rad} className="radar-axis" />
        <line x1={cx - rad} y1={cy} x2={cx + rad} y2={cy} className="radar-axis" />
        <text x={cx} y={cy - rad + 10} textAnchor="middle" className="radar-north">N</text>
        {places.map((place) => {
          const at = project(place.latitude, place.longitude, ZOOM);
          return (
            <g key={place.name}>
              <circle cx={at.x} cy={at.y} r={1.6} className="radar-place" />
              <text x={at.x + 3} y={at.y + 2.5} className="radar-place-label">{place.name}</text>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={3} className="radar-circuit" />
        <text x={cx + 5} y={cy + 9} className="radar-circuit-label">{r.circuit}</text>
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={() => setPlaying((p) => !p)} aria-pressed={playing} data-radar-play>{playing ? r.pause : r.play}</button>
        <input type="range" min={0} max={state.frames.length - 1} step={1} value={index} aria-label={r.frame} aria-valuetext={r.at(time(frame.time))} onChange={(event) => { setPlaying(false); setIndex(Number(event.currentTarget.value)); }} className="min-w-40 flex-1" data-radar-slider />
        <output className="num font-semibold" data-radar-time>{r.at(time(frame.time))}</output>
      </div>
      <p className="note mt-2" data-radar-span>{r.span(state.frames.length, time(state.frames[0]?.time ?? frame.time), time(state.frames.at(-1)?.time ?? frame.time))}</p>
      <p className="mt-1 flex items-center gap-2 text-sm"><span>{r.legend.light}</span><span className="radar-legend" aria-hidden="true"></span><span>{r.legend.heavy}</span></p>
    </div>
  );
}
