// Live rain radar around a circuit (ADR 0024, proposed): the last ~2 h of RainViewer radar frames over an
// OpenStreetMap base map, with distance rings, the track drawn at the centre, a frame-time chip and
// broadcast-style transport controls. Nothing is fetched until the visitor turns it on (their browser then
// talks to RainViewer and OpenStreetMap); it refreshes itself every 5 minutes while open. Past frames
// only: the free API has no forecast.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { mapView, project, ringStepKm, tilesCovering, TILE_PX } from '../core/weather/radar-window.ts';
import { i18n, type Locale } from '../i18n/index.ts';

export const RAINVIEWER_MAPS = 'https://api.rainviewer.com/public/weather-maps.json';
const OSM_TILE = (z: number, x: number, y: number): string => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
/** The free radar's highest zoom (since 2026-01-01); scaled up (×2 to ×32) under the map's zooms. */
const RADAR_ZOOM = 7;
/** Region (±230 km), surroundings (±115 km), track (±14 km: the layout drawn ~40 px across). */
const ZOOMS = [8, 9, 12] as const;
type Zoom = (typeof ZOOMS)[number];
/** The view in world pixels: 16:10, wide enough for ±116 km at zoom 9. */
const VIEW_W = 800;
const VIEW_H = 500;
const FRAME_MS = 650;
const HOLD_LAST_MS = 1600;
const REFRESH_MS = 5 * 60_000;
/** Tiles drawn half a unit larger so anti-aliasing leaves no hairline between them. */
const SEAM = 0.5;

interface Props {
  readonly locale: Locale;
  readonly latitude: number;
  readonly longitude: number;
  /** The layout's centreline, simplified (a few hundred points at most). */
  readonly track: { readonly latitude: readonly number[]; readonly longitude: readonly number[] };
}
interface Frame { readonly time: number; readonly path: string }
type State =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly host: string; readonly frames: readonly Frame[] };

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

const fetchFrames = async (): Promise<{ readonly host: string; readonly frames: readonly Frame[] } | null> => {
  const response = await fetch(RAINVIEWER_MAPS);
  if (!response.ok) return null;
  return readFrames(await response.json());
};

export default function RainRadar({ locale, latitude, longitude, track }: Props) {
  const { t } = i18n(locale);
  const r = t.cristais.radar;
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState<Zoom>(9);
  const [now, setNow] = useState(() => Date.now());
  const followLatest = useRef(true);

  const clock = useMemo(() => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }), [locale]);
  const time = (unix: number): string => clock.format(new Date(unix * 1000));

  const load = useCallback((first: boolean): void => {
    if (first) setState({ kind: 'loading' });
    fetchFrames()
      .then((read) => {
        if (read === null) {
          if (first) setState({ kind: 'failed' });
          return;
        }
        setState({ kind: 'ready', ...read });
        setNow(Date.now());
        if (first || followLatest.current) setIndex(read.frames.length - 1);
      })
      .catch(() => {
        if (first) setState({ kind: 'failed' });
      });
  }, []);

  const count = state.kind === 'ready' ? state.frames.length : 0;

  // Refresh while open; the "minutes ago" chip ticks every 30 s.
  useEffect(() => {
    if (state.kind !== 'ready') return undefined;
    const refresh = window.setInterval(() => load(false), REFRESH_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [state.kind, load]);

  // Playback: a frame every FRAME_MS, a longer hold on the latest one, then round again.
  useEffect(() => {
    if (!playing || count === 0) return undefined;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), index === count - 1 ? HOLD_LAST_MS : FRAME_MS);
    return () => window.clearTimeout(timer);
  }, [playing, count, index]);

  const view = useMemo(() => mapView(latitude, longitude, zoom, VIEW_W, VIEW_H), [latitude, longitude, zoom]);
  const baseTiles = useMemo(() => tilesCovering(view, zoom), [view, zoom]);
  const radarTiles = useMemo(() => tilesCovering(view, RADAR_ZOOM), [view]);
  const trackPath = useMemo(() => {
    const points = track.latitude.map((lat, i) => project(lat, track.longitude[i] ?? longitude, zoom));
    return points.length === 0 ? '' : `M${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')}Z`;
  }, [track, zoom, longitude]);

  if (state.kind !== 'ready') {
    return (
      <div className="radar-panel" data-radar data-radar-state={state.kind}>
        {state.kind === 'loading' ? <p role="status">{r.loading}</p> : (
          <>
            {state.kind === 'failed' && <p role="alert">{r.failed}</p>}
            <button type="button" className="btn" onClick={() => load(true)} data-radar-start>{state.kind === 'failed' ? r.retry : r.start}</button>
            <p className="note mt-2">{r.privacy}</p>
          </>
        )}
      </div>
    );
  }

  const last = state.frames.length - 1;
  const current = Math.min(index, last);
  const frame = state.frames[current] as Frame;
  const isLatest = current === last;
  const minutesAgo = Math.max(0, Math.round((now / 1000 - frame.time) / 60));
  const go = (next: number): void => {
    const clamped = Math.max(0, Math.min(last, next));
    followLatest.current = clamped === last;
    setPlaying(false);
    setIndex(clamped);
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => go(current - 1),
      ArrowRight: () => go(current + 1),
      Home: () => go(0),
      End: () => go(last),
      ' ': () => setPlaying((p) => !p),
    };
    const action = actions[event.key];
    if (action === undefined) return;
    event.preventDefault();
    action();
  };

  const { centreX: cx, centreY: cy, kmPerPx } = view;
  const step = ringStepKm(view);
  const rings: number[] = [];
  for (let km = step; km / kmPerPx <= Math.hypot(VIEW_W, VIEW_H) / 2; km += step) rings.push(km);
  const zoomLabel = r.zooms[zoom] ?? String(zoom);

  return (
    <div className="radar-panel" data-radar data-radar-state="ready">
      <div className="radar-toolbar">
        <div className="radar-zooms" role="group" aria-label={r.zoom}>
          {ZOOMS.map((z) => (
            <button key={z} type="button" aria-pressed={z === zoom} onClick={() => setZoom(z)} data-radar-zoom={z}>{r.zooms[z] ?? z}</button>
          ))}
        </div>
        <span className={isLatest ? 'radar-live is-live' : 'radar-live'} data-radar-age>{isLatest && minutesAgo <= 15 ? r.live : r.ago(minutesAgo)}</span>
      </div>
      <div className="radar-map" tabIndex={0} onKeyDown={onKey} aria-describedby="radar-keys">
        <svg viewBox={`${view.left} ${view.top} ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={r.aria(time(frame.time), zoomLabel)} data-radar-frames={state.frames.length} data-radar-view={zoom}>
          <g className="radar-base">
            {baseTiles.map((tile) => <image key={`b${tile.z}-${tile.x}-${tile.y}`} href={OSM_TILE(tile.z, tile.x, tile.y)} x={tile.left} y={tile.top} width={tile.size + SEAM} height={tile.size + SEAM} data-radar-base-tile />)}
          </g>
          {state.frames.map((f, i) => (
            <g key={f.path} className="radar-frame" data-current={i === current ? '' : undefined} aria-hidden="true">
              {radarTiles.map((tile) => <image key={`${f.path}-${tile.x}-${tile.y}`} href={`${state.host}${f.path}/${TILE_PX}/${RADAR_ZOOM}/${tile.x}/${tile.y}/2/1_1.png`} x={tile.left} y={tile.top} width={tile.size + SEAM} height={tile.size + SEAM} preserveAspectRatio="none" />)}
            </g>
          ))}
          <g className="radar-overlay" aria-hidden="true">
            <line x1={view.left} y1={cy} x2={view.left + VIEW_W} y2={cy} className="radar-axis" />
            <line x1={cx} y1={view.top} x2={cx} y2={view.top + VIEW_H} className="radar-axis" />
            {rings.map((km) => (
              <g key={km}>
                <circle cx={cx} cy={cy} r={km / kmPerPx} className="radar-ring" />
                <text x={cx + km / kmPerPx - 4} y={cy - 5} textAnchor="end" className="radar-ring-label">{r.rings(km)}</text>
              </g>
            ))}
            <path d={trackPath} className="radar-track-halo" />
            <path d={trackPath} className="radar-track" />
            <circle cx={cx} cy={cy} r={zoom >= 12 ? 0 : 5} className="radar-circuit" />
            <text x={cx + (zoom >= 12 ? 30 : 10)} y={cy + (zoom >= 12 ? 34 : 20)} className="radar-circuit-label">{r.circuit}</text>
          </g>
        </svg>
        <output className="radar-chip" data-radar-time>{r.at(time(frame.time))}</output>
      </div>
      <div className="radar-transport">
        <div className="radar-buttons">
          <button type="button" onClick={() => go(0)} aria-label={r.first} disabled={current === 0}>⏮</button>
          <button type="button" onClick={() => go(current - 1)} aria-label={r.previous} disabled={current === 0}>◀</button>
          <button type="button" className="radar-play" onClick={() => setPlaying((p) => !p)} aria-pressed={playing} aria-label={playing ? r.pause : r.play} data-radar-play>{playing ? '❚❚' : '▶'}</button>
          <button type="button" onClick={() => go(current + 1)} aria-label={r.next} disabled={isLatest}>▶</button>
          <button type="button" onClick={() => go(last)} aria-label={r.latest} disabled={isLatest} data-radar-latest>⏭</button>
        </div>
        <div className="radar-timeline">
          <input type="range" min={0} max={last} step={1} value={current} aria-label={r.frame} aria-valuetext={r.at(time(frame.time))} onChange={(event) => go(Number(event.currentTarget.value))} data-radar-slider />
          <div className="radar-ticks" aria-hidden="true">{state.frames.map((f, i) => <span key={f.path} data-on={i <= current ? '' : undefined} />)}</div>
          <div className="radar-timeline-labels"><span>{time(state.frames[0]?.time ?? frame.time)}</span><span>{time(state.frames[last]?.time ?? frame.time)}</span></div>
        </div>
      </div>
      <p className="note mt-2" data-radar-span>{r.span(state.frames.length, time(state.frames[0]?.time ?? frame.time), time(state.frames[last]?.time ?? frame.time))} <span id="radar-keys">{r.keys}</span></p>
      <p className="mt-1 flex items-center gap-2 text-sm"><span>{r.legend.light}</span><span className="radar-legend" aria-hidden="true"></span><span>{r.legend.heavy}</span></p>
    </div>
  );
}
