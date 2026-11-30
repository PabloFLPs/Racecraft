// Live rain radar around a circuit (ADR 0024, proposed): the last ~2 h of RainViewer radar frames on a real
// slippy map (Leaflet + OpenStreetMap), free zoom between the region and the track, distance rings that
// adapt to the zoom, the track drawn at the centre, and a loop that plays by itself with cross-fades.
// Nothing is fetched until the visitor turns it on (their browser then talks to RainViewer, OpenStreetMap
// and Open-Meteo); after that first time it turns itself on. Past frames only: the free API has no forecast.
// Beside the map: the weather now (Open-Meteo) and an estimated track temperature (ADR 0025, proposed).
import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { beaufort, compassPoint, type LiveWeather, liveWeatherUrl, readLiveWeather, weatherKind } from '../core/weather/live.ts';
import { type NearestRain, nearestRain, rainIntensity, type TilePixels, tilesAround } from '../core/weather/nearest-rain.ts';
import { eastOf, ringStepForScale, TILE_PX } from '../core/weather/radar-window.ts';
import { TRACK_TEMPERATURE_MODEL, trackTemperatureAt, trackTemperatureSeries, warmest } from '../core/weather/track-temperature.ts';
import { i18n, type Locale } from '../i18n/index.ts';

export const RAINVIEWER_MAPS = 'https://api.rainviewer.com/public/weather-maps.json';
const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
/** The free radar's highest zoom (since 2026-01-01; z8 answers "Zoom Level Not Supported"). */
const RADAR_NATIVE_ZOOM = 7;
/** "Region" (±230 km on a laptop) and "Track" (the layout fills a good part of the map). */
const REGION_ZOOM = 8;
const TRACK_ZOOM = 14;
const START_ZOOM = 9;
const FRAME_MS = 900;
const HOLD_LAST_MS = 2200;
const REFRESH_MS = 5 * 60_000;
const REMEMBER_KEY = 'racecraft:rain-radar';
/** Below this zoom the circuit is a dot; from it on, the drawn layout. */
const LAYOUT_ZOOM = 12;
const FLY_SECONDS = 1.4;
const TIMEZONE = 'America/Sao_Paulo';

interface Props {
  readonly locale: Locale;
  readonly latitude: number;
  readonly longitude: number;
  /** The circuit's fitted asphalt absorptivity for the track-temperature estimate (ADR 0025). */
  readonly absorptivity?: number;
  /** The layout's centreline, simplified (a few hundred points at most). */
  readonly track: { readonly latitude: readonly number[]; readonly longitude: readonly number[] };
}
interface Frame { readonly time: number; readonly path: string }
type Weather = { readonly kind: 'none' } | { readonly kind: 'failed' } | { readonly kind: 'ready'; readonly live: LiveWeather };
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

/** Radius of the nearest-rain search, and how far back the "before" reading looks. */
const NEAREST_RADIUS_KM = 150;
const NEAREST_BEFORE_MIN = 30;

/** One radar tile's pixels (RainViewer sends CORS headers, so the canvas is not tainted). */
const readTile = async (url: string, x: number, y: number): Promise<TilePixels> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`tile ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement('canvas');
  canvas.width = TILE_PX;
  canvas.height = TILE_PX;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) throw new Error('no 2d canvas');
  context.drawImage(bitmap, 0, 0, TILE_PX, TILE_PX);
  return { x, y, rgba: context.getImageData(0, 0, TILE_PX, TILE_PX).data };
};

/** The nearest rain around a point in one frame, from the same tiles the map draws (radar zoom 7). */
const nearestInFrame = async (host: string, frame: Frame, latitude: number, longitude: number): Promise<NearestRain | null> => {
  const tiles = await Promise.all(tilesAround(latitude, longitude, NEAREST_RADIUS_KM, RADAR_NATIVE_ZOOM).map(({ x, y }) => readTile(`${host}${frame.path}/256/${RADAR_NATIVE_ZOOM}/${x}/${y}/2/1_1.png`, x, y)));
  return nearestRain(tiles, RADAR_NATIVE_ZOOM, latitude, longitude, NEAREST_RADIUS_KM);
};

type Nearest = { readonly kind: 'none' } | { readonly kind: 'failed' } | { readonly kind: 'ready'; readonly at: number; readonly now: NearestRain | null; readonly before: NearestRain | null; readonly beforeMinutes: number | null };

const fetchWeather = async (latitude: number, longitude: number): Promise<LiveWeather | null> => {
  const response = await fetch(liveWeatherUrl(latitude, longitude, TIMEZONE));
  if (!response.ok) return null;
  return readLiveWeather(await response.json());
};

const remembered = (): boolean => {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === 'on';
  } catch {
    return false;
  }
};
const remember = (on: boolean): void => {
  try {
    if (on) window.localStorage.setItem(REMEMBER_KEY, 'on');
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Storage blocked: the radar just asks again next time.
  }
};
const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function RainRadar({ locale, latitude, longitude, track, absorptivity = TRACK_TEMPERATURE_MODEL.absorptivity }: Props) {
  const { t } = i18n(locale);
  const r = t.cristais.radar;
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [zoom, setZoom] = useState(START_ZOOM);
  const [onScreen, setOnScreen] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [live, setLive] = useState(false);
  const [weather, setWeather] = useState<Weather>({ kind: 'none' });
  const [nearest, setNearest] = useState<Nearest>({ kind: 'none' });
  const [fullscreen, setFullscreen] = useState(false);
  const followLatest = useRef(true);
  const panel = useRef<HTMLDivElement>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const layers = useRef(new Map<string, Leaflet.TileLayer>());

  const tag = locale === 'en' ? 'en-GB' : 'pt-BR';
  const clock = new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit', timeZone: TIMEZONE });
  const time = (unix: number): string => clock.format(new Date(unix * 1000));
  const one = new Intl.NumberFormat(tag, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });

  /** `first`: turning on (from the button, or by itself when remembered); otherwise a background refresh. */
  const fetchInto = useCallback((first: boolean): void => {
    fetchWeather(latitude, longitude)
      .then((read) => setWeather(read === null ? { kind: 'failed' } : { kind: 'ready', live: read }))
      .catch(() => setWeather({ kind: 'failed' }));
    fetchFrames()
      .then((read) => {
        if (read === null) {
          if (first) setState({ kind: 'failed' });
          return;
        }
        if (first) {
          remember(true);
          setPlaying(!reducedMotion());
        }
        setState({ kind: 'ready', ...read });
        setNow(Date.now());
        if (first || followLatest.current) setIndex(read.frames.length - 1);
      })
      .catch(() => {
        if (first) setState({ kind: 'failed' });
      });
  }, [latitude, longitude]);
  const load = (first: boolean): void => {
    if (first) setState({ kind: 'loading' });
    fetchInto(first);
  };

  // Turned on before: turn on again by itself (the button shows until the frames arrive).
  useEffect(() => {
    if (remembered()) fetchInto(true);
  }, [fetchInto]);

  const ready = state.kind === 'ready';
  const count = ready ? state.frames.length : 0;
  const trackSeries = useMemo(() => (weather.kind === 'ready' ? trackTemperatureSeries(weather.live.hours, 900, { absorptivity }) : []), [weather, absorptivity]);

  // Refresh the frame list while open; the "minutes ago" label ticks every 30 s.
  useEffect(() => {
    if (!ready) return undefined;
    const refresh = window.setInterval(() => fetchInto(false), REFRESH_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [ready, fetchInto]);

  // Only animate while the radar is on screen and the tab is visible.
  useEffect(() => {
    const element = panel.current;
    if (!ready || element === null) return undefined;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? true), { threshold: 0.2 });
    observer.observe(element);
    const visibility = (): void => setOnScreen(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [ready]);

  // The loop: a frame every FRAME_MS, the latest held a little longer, then round again.
  useEffect(() => {
    if (!playing || !onScreen || count === 0) return undefined;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), index >= count - 1 ? HOLD_LAST_MS : FRAME_MS);
    return () => window.clearTimeout(timer);
  }, [playing, onScreen, count, index]);

  // The map: created once the radar is ready, removed when it is turned off.
  useEffect(() => {
    const box = mapBox.current;
    if (!ready || box === null) return undefined;
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    const frameLayers = layers.current;
    void import('leaflet').then((L) => {
      if (cancelled) return;
      leafletRef.current = L;
      const centre = L.latLng(latitude, longitude);
      map = L.map(box, {
        center: centre,
        zoom: START_ZOOM,
        minZoom: REGION_ZOOM,
        maxZoom: TRACK_ZOOM,
        maxBounds: L.latLngBounds([latitude - 6, longitude - 8], [latitude + 6, longitude + 8]),
        scrollWheelZoom: false,
        zoomSnap: 0.5,
        attributionControl: true,
      });
      mapRef.current = map;
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" rel="noopener">Leaflet</a>');
      L.tileLayer(OSM_TILES, { maxZoom: TRACK_ZOOM, className: 'radar-base-tiles', attribution: '© <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a>' }).addTo(map);
      map.createPane('rain').style.zIndex = '350';
      // Lines, rings and their labels: hidden while a shortcut flies across zoom levels, because Leaflet
      // scales drawn lines with the map during the flight (a 4 px line would be 250 px wide at its end).
      map.createPane('marks').style.zIndex = '450';
      // The circuit's dot and name: HTML markers, the same size at every zoom, visible during flights too.
      map.createPane('pins').style.zIndex = '460';
      // Shown again once the flight has ended and the lines are redrawn at the new zoom.
      map.on('moveend', () => window.requestAnimationFrame(() => box.classList.remove('is-flying')));
      L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

      // Wheel zoom only once the map has been clicked: the page keeps scrolling otherwise.
      map.on('click', () => map?.scrollWheelZoom.enable());
      box.addEventListener('mouseleave', () => map?.scrollWheelZoom.disable());

      const marks = L.layerGroup().addTo(map);
      const dot = L.marker(centre, { pane: 'pins', interactive: false, keyboard: false, icon: L.divIcon({ className: 'radar-circuit-dot', iconSize: [14, 14] }) }).addTo(map);
      L.marker(centre, { pane: 'pins', interactive: false, keyboard: false, icon: L.divIcon({ className: 'radar-circuit-label', html: `<span>${r.circuit}</span>`, iconSize: [0, 0] }) }).addTo(map);
      const latlngs = track.latitude.map((lat, i) => L.latLng(lat, track.longitude[i] ?? longitude));
      L.polyline(latlngs, { pane: 'marks', color: '#0d1117', weight: 7, opacity: 0.85, interactive: false }).addTo(map);
      L.polyline(latlngs, { pane: 'marks', color: '#ff8a1f', weight: 3.5, interactive: false }).addTo(map);
      const drawMarks = (): void => {
        if (map === null) return;
        marks.clearLayers();
        const bounds = map.getBounds();
        const kmPerPx = map.distance(map.containerPointToLatLng([0, 100]), map.containerPointToLatLng([100, 100])) / 100_000;
        const step = ringStepForScale(kmPerPx);
        const reach = map.distance(centre, bounds.getNorthEast()) / 1000;
        for (let km = step; km <= reach; km += step) {
          L.circle(centre, { pane: 'marks', radius: km * 1000, className: 'radar-ring', interactive: false, fill: false }).addTo(marks);
          const at = eastOf(latitude, longitude, km);
          L.marker([at.latitude, at.longitude], { pane: 'marks', interactive: false, keyboard: false, icon: L.divIcon({ className: 'radar-ring-label', html: `<span>${r.rings(km)}</span>`, iconSize: [0, 0] }) }).addTo(marks);
        }
        L.polyline([[latitude, bounds.getWest() - 1], [latitude, bounds.getEast() + 1]], { pane: 'marks', className: 'radar-axis', interactive: false }).addTo(marks);
        L.polyline([[bounds.getSouth() - 1, longitude], [bounds.getNorth() + 1, longitude]], { pane: 'marks', className: 'radar-axis', interactive: false }).addTo(marks);
        const z = map.getZoom();
        dot.getElement()?.classList.toggle('is-hidden', z >= LAYOUT_ZOOM);
        setZoom(z);
        // The radar is ~1.2 km a pixel: soften it more the more it is enlarged, so cells read as cells.
        box.style.setProperty('--rain-blur', `${Math.min(10, 0.6 * 2 ** (z - RADAR_NATIVE_ZOOM)).toFixed(1)}px`);
      };
      map.on('zoomend moveend', drawMarks);
      drawMarks();
      setMapReady(true);
    });
    return () => {
      cancelled = true;
      frameLayers.clear();
      map?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [ready, latitude, longitude, track, r]);

  // One tile layer per frame, all loaded (so the loop never waits for a tile), shown one at a time.
  const host = ready ? state.host : '';
  const frames = ready ? state.frames : null;
  useEffect(() => {
    const map = mapRef.current, L = leafletRef.current;
    if (!mapReady || map === null || L === null || frames === null) return;
    const wanted = new Set(frames.map((frame) => frame.path));
    for (const [path, layer] of layers.current) {
      if (!wanted.has(path)) {
        layer.remove();
        layers.current.delete(path);
      }
    }
    for (const frame of frames) {
      if (layers.current.has(frame.path)) continue;
      const layer = L.tileLayer(`${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
        pane: 'rain', maxNativeZoom: RADAR_NATIVE_ZOOM, maxZoom: TRACK_ZOOM, opacity: 0, className: 'radar-rain',
        attribution: '<a href="https://www.rainviewer.com/" rel="noopener">RainViewer</a>',
      });
      layer.addTo(map);
      layers.current.set(frame.path, layer);
    }
  }, [mapReady, frames, host]);
  // Nearest rain: in the newest frame, and in the one about 30 minutes before it (is it coming closer?).
  const newest = frames?.at(-1) ?? null;
  useEffect(() => {
    if (frames === null || newest === null) return;
    let cancelled = false;
    const before = frames.toReversed().find((frame) => frame.time <= newest.time - NEAREST_BEFORE_MIN * 60) ?? null;
    Promise.all([nearestInFrame(host, newest, latitude, longitude), before === null ? Promise.resolve(null) : nearestInFrame(host, before, latitude, longitude)])
      .then(([latest, earlier]) => {
        if (!cancelled) setNearest({ kind: 'ready', at: newest.time, now: latest, before: earlier, beforeMinutes: before === null ? null : Math.round((newest.time - before.time) / 60) });
      })
      .catch(() => {
        if (!cancelled) setNearest({ kind: 'failed' });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recomputed when the newest frame changes, not on every list identity
  }, [newest?.path, host, latitude, longitude]);
  // A dashed line from the circuit to the nearest rain, under the shortcuts' flights like the other lines.
  useEffect(() => {
    const map = mapRef.current, L = leafletRef.current;
    if (!mapReady || map === null || L === null || nearest.kind !== 'ready' || nearest.now === null) return;
    const target: [number, number] = [nearest.now.latitude, nearest.now.longitude];
    const group = L.layerGroup([
      L.polyline([[latitude, longitude], target], { pane: 'marks', className: 'radar-nearest-line', interactive: false, weight: 2, dashArray: '6 6' }),
      L.circleMarker(target, { pane: 'marks', className: 'radar-nearest-point', radius: 5, interactive: false }),
    ]).addTo(map);
    return () => {
      group.remove();
    };
  }, [mapReady, nearest, latitude, longitude]);

  // Full screen: the Fullscreen API where there is one (not on iPhone), else a fixed overlay.
  useEffect(() => {
    const onChange = (): void => setFullscreen(document.fullscreenElement === panel.current && panel.current !== null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (map === null) return;
    const id = window.setTimeout(() => map.invalidateSize(), 60);
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && fullscreen && document.fullscreenElement === null) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [fullscreen]);
  const toggleFullscreen = (): void => {
    const box = panel.current;
    if (box === null) return;
    if (document.fullscreenElement !== null) {
      void document.exitFullscreen();
      return;
    }
    if (fullscreen) {
      setFullscreen(false);
      return;
    }
    if (typeof box.requestFullscreen === 'function') {
      box.requestFullscreen().catch(() => setFullscreen(true));
    } else setFullscreen(true);
  };

  useEffect(() => {
    if (!mapReady || frames === null) return;
    const current = frames[Math.min(index, frames.length - 1)];
    for (const [path, layer] of layers.current) layer.setOpacity(path === current?.path ? 0.85 : 0);
  }, [mapReady, frames, index]);

  const turnOff = (): void => {
    remember(false);
    setPlaying(false);
    setLive(false);
    setWeather({ kind: 'none' });
    setNearest({ kind: 'none' });
    if (document.fullscreenElement !== null) void document.exitFullscreen();
    setFullscreen(false);
    setState({ kind: 'idle' });
  };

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

  const n = r.now;
  const nearestNow = nearest.kind === 'ready' ? nearest.now : null;
  const nearestValue = nearest.kind === 'failed' ? '—' : nearest.kind === 'none' ? '…' : nearestNow === null ? n.nearestNone : `${whole.format(nearestNow.km)} km ${n.compass[compassPoint(nearestNow.bearingDeg)]}`;
  const nearestDetail = nearest.kind !== 'ready' ? (nearest.kind === 'failed' ? n.nearestFailed : n.nearestLoading) : nearestNow === null
    ? n.nearestNoneDetail(NEAREST_RADIUS_KM)
    : [n.intensity[rainIntensity(nearestNow.dbz)], nearest.before === null || nearest.beforeMinutes === null ? n.nearestNoneBefore(nearest.beforeMinutes ?? NEAREST_BEFORE_MIN) : n.nearestBefore(nearest.beforeMinutes, whole.format(nearest.before.km), nearest.before.km - nearestNow.km > 2 ? 'closer' : nearestNow.km - nearest.before.km > 2 ? 'farther' : 'same')].join(' · ');
  const now15 = weather.kind === 'ready' ? weather.live.current : null;
  /** Nearest rain comes from the radar, so it shows even when the weather model fails. */
  const nearestTile = (withModelRain: boolean) => (
    <div className="radar-now-tile" data-radar-nearest={nearest.kind === 'ready' ? (nearest.now === null ? 'none' : 'rain') : nearest.kind}>
      <p className="radar-now-label">{n.nearest}</p>
      <p className="radar-now-value">{nearestValue}</p>
      <p className="radar-now-detail">{nearestDetail}{withModelRain && now15 !== null ? ` · ${n.rainNow(one.format(now15.precipitationMm))} · ${n.clouds(whole.format(now15.cloudPct))}` : ''}</p>
    </div>
  );
  const conditions = weather.kind === 'failed' ? (
    <>
      <p className="note mb-2" role="status" data-radar-weather="failed">{n.failed}</p>
      <section className="radar-now radar-now-single" aria-label={n.nearest}>{nearestTile(false)}</section>
    </>
  ) : now15 === null || weather.kind !== 'ready' ? null : (() => {
    const point = now15.windFromDeg === null ? null : n.compass[compassPoint(now15.windFromDeg)];
    const force = beaufort(now15.windKmh);
    const trackNow = trackTemperatureAt(trackSeries, now15.timeSec);
    const dayStart = Math.floor((now15.timeSec + weather.live.utcOffsetSec) / 86_400) * 86_400 - weather.live.utcOffsetSec;
    const peak = warmest(trackSeries, dayStart, dayStart + 86_400);
    return (
      <section className="radar-now" aria-label={n.title} data-radar-weather="ready">
        <div className="radar-now-tile">
          <p className="radar-now-label">{n.sky}</p>
          <p className="radar-now-value">{n.kinds[weatherKind(now15.weatherCode)]}</p>
          <p className="radar-now-detail">{n.air(one.format(now15.airC))}{now15.feelsLikeC !== null && now15.humidityPct !== null ? ` · ${n.feels(whole.format(now15.feelsLikeC), whole.format(now15.humidityPct))}` : ''}</p>
        </div>
        <div className="radar-now-tile" data-radar-wind>
          <p className="radar-now-label">{n.wind}</p>
          <p className="radar-now-value">{now15.windFromDeg !== null && <span className="radar-wind-arrow" style={{ transform: `rotate(${now15.windFromDeg + 180}deg)` }} role="img" aria-label={n.windArrow(point ?? '')}>↑</span>}{n.windSpeed(whole.format(now15.windKmh))}</p>
          <p className="radar-now-detail">{[point === null || now15.windFromDeg === null ? null : n.windFrom(point, whole.format(now15.windFromDeg)), now15.gustKmh === null ? null : n.gusts(whole.format(now15.gustKmh)), n.force(force, n.beaufort[force] ?? '')].filter((part) => part !== null).join(' · ')}</p>
        </div>
        <div className="radar-now-tile" data-radar-track-temp>
          <p className="radar-now-label">{n.track}</p>
          <p className="radar-now-value">{trackNow === null ? '—' : `≈ ${whole.format(trackNow.trackC)} °C`}</p>
          <p className="radar-now-detail">{peak === null ? n.trackNone : n.trackPeak(whole.format(peak.trackC), time(peak.timeSec))}</p>
        </div>
        {nearestTile(true)}
        <p className="radar-now-updated">{n.updated(time(now15.timeSec))}</p>
      </section>
    );
  })();
  const windChip = now15 === null || now15.windFromDeg === null ? null : (
    <output className="radar-wind-chip" aria-hidden="true" data-radar-wind-chip>
      <span className="radar-wind-arrow" style={{ transform: `rotate(${now15.windFromDeg + 180}deg)` }}>↑</span>
      {whole.format(now15.windKmh)} km/h {n.compass[compassPoint(now15.windFromDeg)]}
    </output>
  );

  const last = state.frames.length - 1;
  const current = Math.min(index, last);
  const frame = state.frames[current] as Frame;
  const isLatest = current === last;
  const minutesAgo = Math.max(0, Math.round((now / 1000 - frame.time) / 60));
  const go = (next: number): void => {
    const clamped = Math.max(0, Math.min(last, next));
    followLatest.current = clamped === last;
    setPlaying(false);
    setLive(false);
    setIndex(clamped);
  };
  const fly = (z: number): void => {
    const map = mapRef.current;
    if (map === null) return;
    if (Math.abs(map.getZoom() - z) > 1 && !reducedMotion()) mapBox.current?.classList.add('is-flying');
    map.flyTo([latitude, longitude], z, { duration: reducedMotion() ? 0 : FLY_SECONDS });
  };
  const centre = (): void => {
    mapRef.current?.panTo([latitude, longitude], { animate: !reducedMotion(), duration: 0.6 });
  };
  /** Live: the latest frame, held (no loop), refreshed now and then every 5 minutes. Again: back to the loop. */
  const toggleLive = (): void => {
    if (live) {
      setLive(false);
      setPlaying(true);
      return;
    }
    followLatest.current = true;
    setLive(true);
    setPlaying(false);
    setIndex(last);
    fetchInto(false);
  };
  const play = (): void => {
    setLive(false);
    setPlaying((p) => !p);
  };

  return (
    <div className={fullscreen ? 'radar-panel is-fullscreen' : 'radar-panel'} ref={panel} data-radar data-radar-state="ready" data-radar-frames={state.frames.length} data-radar-zoom-level={zoom}>
      <div className="radar-toolbar">
        <div className="radar-zooms" role="group" aria-label={r.zoom}>
          <button type="button" onClick={() => fly(REGION_ZOOM)} aria-pressed={zoom <= REGION_ZOOM} data-radar-region>{r.region}</button>
          <button type="button" onClick={() => fly(TRACK_ZOOM)} aria-pressed={zoom >= TRACK_ZOOM} data-radar-track>{r.track}</button>
          <button type="button" onClick={centre} aria-label={r.centre} title={r.centre} data-radar-centre><span aria-hidden="true">⌖</span></button>
        </div>
        <div className="radar-toolbar-end">
          <button type="button" className="radar-fullscreen" onClick={toggleFullscreen} aria-pressed={fullscreen} aria-label={fullscreen ? r.exitFullscreen : r.fullscreen} title={fullscreen ? r.exitFullscreen : r.fullscreen} data-radar-fullscreen><span aria-hidden="true">{fullscreen ? '✕' : '⛶'}</span></button>
          {!isLatest && <span className="radar-live" data-radar-age>{r.ago(minutesAgo)}</span>}
          <button type="button" className={live && minutesAgo <= 15 ? 'radar-live-button is-live' : 'radar-live-button'} onClick={toggleLive} aria-pressed={live} title={r.liveModeHint} data-radar-live-mode>{r.liveMode}</button>
        </div>
      </div>
      {conditions}
      <div className="radar-map-wrap">
        <div className="radar-map" ref={mapBox} role="region" aria-label={r.aria(time(frame.time))} />
        <output className="radar-chip" data-radar-time>{r.at(time(frame.time))}</output>
        {windChip}
      </div>
      <div className="radar-transport">
        <div className="radar-buttons">
          <button type="button" onClick={() => go(0)} aria-label={r.first} disabled={current === 0} data-radar-first>⏮</button>
          <button type="button" onClick={() => go(current - 1)} aria-label={r.previous} disabled={current === 0}>◀</button>
          <button type="button" className="radar-play" onClick={play} aria-pressed={playing} aria-label={playing ? r.pause : r.play} data-radar-play>{playing ? '❚❚' : '▶'}</button>
          <button type="button" onClick={() => go(current + 1)} aria-label={r.next} disabled={isLatest}>▶</button>
          <button type="button" onClick={() => go(last)} aria-label={r.latest} disabled={isLatest} data-radar-latest>⏭</button>
        </div>
        <div className="radar-timeline">
          <input type="range" min={0} max={last} step={1} value={current} aria-label={r.frame} aria-valuetext={r.at(time(frame.time))} onChange={(event) => go(Number(event.currentTarget.value))} data-radar-slider />
          <div className="radar-ticks" aria-hidden="true">{state.frames.map((f, i) => <span key={f.path} data-on={i <= current ? '' : undefined} />)}</div>
          <div className="radar-timeline-labels"><span>{time(state.frames[0]?.time ?? frame.time)}</span><span>{time(state.frames[last]?.time ?? frame.time)}</span></div>
        </div>
      </div>
      <p className="note mt-2" data-radar-span>{r.span(state.frames.length, time(state.frames[0]?.time ?? frame.time), time(state.frames[last]?.time ?? frame.time))} {r.mapHint}</p>
      {weather.kind === 'ready' && <p className="note mt-1" data-radar-weather-method>{n.method}</p>}
      <div className="radar-footer mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
        {/* RainViewer's "Universal Blue" scale: blue, then yellow-orange, red and pink as it gets heavier. */}
        <p className="radar-scale" data-radar-scale>{(['light', 'moderate', 'heavy', 'violent'] as const).map((level) => <span key={level}><span className={`radar-swatch radar-swatch-${level}`} aria-hidden="true" />{n.intensity[level]}</span>)}</p>
        <button type="button" className="underline decoration-line underline-offset-4" onClick={turnOff} data-radar-off>{r.off}</button>
      </div>
    </div>
  );
}
