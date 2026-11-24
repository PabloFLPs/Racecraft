// The track in relief (3D) plus the elevation profile, sharing one cursor. The profile renders on the
// server; the 3D view loads afterwards (three.js is large) and falls back to a message without WebGL.
import { Component, lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { TrackCursorMap } from '../components/charts/TrackCursorMap.tsx';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useWebGl } from './browser-state.ts';
import { ElevationProfile } from './ElevationProfile.tsx';
import { CURSOR_EVENT, FIXED_PACE_KMH } from './lab-types.ts';
import { decodeExplorerProfile } from './profile-payload.ts';
import type { CameraNudge } from './Relief3D.tsx';
import { chartWidthFor, useElementWidth } from './url-state.ts';

const Relief3D = lazy(() => import('./Relief3D.tsx'));

interface Props {
  readonly locale: Locale;
  /** encodeExplorerProfile(...) on the server. */
  readonly profileJson: string;
  readonly corners: readonly { readonly number: number; readonly distanceM: number }[];
  readonly initialCursor: number;
  /** Prefix of the corner marks on the profile ("C" for estimated corners). */
  readonly cornerPrefix?: string;
}

class WebGlBoundary extends Component<{ readonly fallback: ReactNode; readonly children: ReactNode }, { readonly failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    console.error('3D relief failed', error);
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const SPEEDS = [1, 3, 8] as const;
const ZOOM_STEP = 1.25;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.95;
/** Keyboard rotation per arrow press: 15° around, 6° of tilt. */
const TURN = Math.PI / 12;
const TILT = Math.PI / 30;

export default function TrackExplorer({ locale, profileJson, corners, initialCursor, cornerPrefix }: Props) {
  const [profile] = useState(() => decodeExplorerProfile(profileJson));
  const { t, f } = i18n(locale);
  const copy = t.lab.relief;
  const [cursor, setCursor] = useState(initialCursor);
  const [exaggeration, setExaggeration] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(3);
  const [resetKey, setResetKey] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [follow, setFollow] = useState(false);
  const [nudge, setNudge] = useState<CameraNudge>({ id: 0, azimuth: 0, polar: 0 });
  const gl = useWebGl();
  // Phones: the profile is drawn at the frame's width, so touch drags move the cursor along the whole lap.
  const [profileHost, setProfileHost] = useState<HTMLDivElement | null>(null);
  const profileWidth = chartWidthFor(useElementWidth(profileHost) - 24);
  const recenter = (): void => {
    setResetKey(resetKey + 1);
    setZoom(1);
    setFollow(false);
  };
  // 3D view from the keyboard (ROADMAP 3.4): arrows rotate and tilt, +/− zoom, F follows the car, 0 recentres.
  const onReliefKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    // Browser shortcuts (find, zoom, back) pass through untouched.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const turn: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-TURN, 0], ArrowRight: [TURN, 0], ArrowUp: [0, -TILT], ArrowDown: [0, TILT] };
    const rotation = turn[event.key];
    if (rotation !== undefined) setNudge({ id: nudge.id + 1, azimuth: rotation[0], polar: rotation[1] });
    else if (event.key === '+' || event.key === '=') setZoom(Math.max(ZOOM_MIN, zoom / ZOOM_STEP));
    else if (event.key === '-' || event.key === '_') setZoom(Math.min(ZOOM_MAX, zoom * ZOOM_STEP));
    else if (event.key.toLowerCase() === 'f') setFollow(!follow);
    else if (event.key === '0' || event.key === 'Home') recenter();
    else return;
    event.preventDefault();
  };
  const distance = useRef(profile.distanceM[initialCursor] ?? 0);

  useEffect(() => {
    const onCursor = (event: Event): void => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'number') return;
      distance.current = event.detail;
      setCursor(Math.round(event.detail / profile.stepM) % profile.distanceM.length);
    };
    window.addEventListener(CURSOR_EVENT, onCursor);
    return () => window.removeEventListener(CURSOR_EVENT, onCursor);
  }, [profile.stepM, profile.distanceM.length]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const index = Math.round(distance.current / profile.stepM) % profile.distanceM.length;
      // No reference speed (terrain-only circuits): a fixed pace, which the page says.
      const metresPerSecond = (profile.referenceSpeedKmh[index] ?? FIXED_PACE_KMH) / 3.6;
      distance.current = (distance.current + metresPerSecond * dt * speed) % profile.lengthM;
      setCursor(Math.round(distance.current / profile.stepM) % profile.distanceM.length);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, profile]);

  const scrub = (index: number): void => {
    distance.current = profile.distanceM[index] ?? 0;
    setCursor(index);
  };

  const hudParts = [f.num(profile.distanceM[cursor] ?? 0, 0), f.num(profile.baseAltitudeM + (profile.elevationM[cursor] ?? 0), 0), f.signed(profile.gradientPct[cursor] ?? 0, 1)] as const;
  const hud = profile.referenceSpeedKmh.length === 0 ? copy.hudNoSpeed(...hudParts) : copy.hud(...hudParts, f.num(profile.referenceSpeedKmh[cursor] ?? 0, 0));
  // Without WebGL (or if the 3D view fails), a flat map with a dot follows the cursor.
  const fallback = (
    <div className="flex h-full flex-col">
      <TrackCursorMap mapX={profile.mapX} mapY={profile.mapY} label={copy.map} className="mx-auto block min-h-0 w-auto flex-1 pt-10"
        cars={[{ key: 'car', index: cursor, color: 'var(--color-accent)' }]} />
      <p className="px-4 pb-3 text-xs text-fog">{copy.fallback}</p>
    </div>
  );

  return (
    <div>
      <div className="chart-frame relative !p-0 overflow-hidden">
        <div
          className="h-[340px] md:h-[440px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          role="group" aria-roledescription={copy.view3d} aria-label={`${copy.title}. ${hud}`}
          {...(gl === 'yes' ? { tabIndex: 0, onKeyDown: onReliefKey, 'aria-keyshortcuts': 'ArrowLeft ArrowRight ArrowUp ArrowDown + - F 0', 'aria-describedby': 'relief-keys' } : {})}
          data-follow={follow}
        >
          {gl === 'yes' && (
            <WebGlBoundary fallback={fallback}>
              <Suspense fallback={<div className="skeleton m-4 h-[calc(100%-2rem)]" role="status" aria-label={t.common.loading} />}>
                <Relief3D profile={profile} cursor={cursor} exaggeration={exaggeration} resetKey={resetKey} zoom={zoom} follow={follow} nudge={nudge} />
              </Suspense>
            </WebGlBoundary>
          )}
          {gl === 'no' && fallback}
        </div>
        {gl === 'yes' && (
          <div className="absolute right-3 top-3 flex flex-col gap-1" role="group" aria-label={copy.zoom}>
            <button type="button" className="btn !min-h-8 !w-8 !p-0 text-base" aria-label={copy.zoomIn} title={copy.zoomIn} disabled={zoom <= ZOOM_MIN} onClick={() => setZoom(Math.max(ZOOM_MIN, zoom / ZOOM_STEP))}>+</button>
            <button type="button" className="btn !min-h-8 !w-8 !p-0 text-base" aria-label={copy.zoomOut} title={copy.zoomOut} disabled={zoom >= ZOOM_MAX} onClick={() => setZoom(Math.min(ZOOM_MAX, zoom * ZOOM_STEP))}>−</button>
          </div>
        )}
        <output className="pointer-events-none absolute left-3 top-3 rounded-md bg-asphalt/85 px-2 py-1 text-xs" aria-live="off">{hud}</output>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <button type="button" className="btn btn-primary min-w-40" onClick={() => setPlaying(!playing)} aria-pressed={playing}>
          {/* key remounts the icon so it spins in on every switch */}
          <svg key={playing ? 'pause' : 'play'} className="icon anim-spin-in" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />}
          </svg>
          {playing ? copy.pause : copy.play}
        </button>
        <div role="group" aria-label={copy.speed} className="flex gap-1">
          {SPEEDS.map((value) => <button key={value} type="button" className="btn" aria-pressed={speed === value} onClick={() => setSpeed(value)}>{value}×</button>)}
        </div>
        <label className="field min-w-48">
          <span>{copy.exaggeration} <output>{exaggeration}×</output></span>
          <input type="range" min={1} max={8} step={1} value={exaggeration} aria-label={copy.exaggeration} aria-valuetext={`${exaggeration}×`} onChange={(event) => setExaggeration(Number(event.target.value))} />
        </label>
        <button type="button" className="btn" aria-pressed={follow} onClick={() => setFollow(!follow)} disabled={gl !== 'yes'}>{copy.follow}</button>
        <button type="button" className="btn" onClick={recenter} disabled={gl !== 'yes'}>
          <svg key={resetKey} className={resetKey > 0 ? 'icon anim-spin-in' : 'icon'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
          {copy.reset}
        </button>
      </div>
      {gl === 'yes' && <p id="relief-keys" className="mt-2 text-xs text-fog pointer-coarse:hidden">{copy.keys}</p>}
      <div
        ref={setProfileHost}
        data-profile-frame
        className="chart-frame mt-6 overflow-x-auto"
        tabIndex={0}
        role="group"
        aria-label={t.lab.profile.title}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onKeyDown={(event) => {
          // Arrows move 50 m along the lap (Shift: 250 m); the 3D car follows.
          const metres = event.key === 'ArrowRight' ? 50 : event.key === 'ArrowLeft' ? -50 : 0;
          if (metres === 0) return;
          event.preventDefault();
          const count = profile.distanceM.length;
          scrub((((cursor + Math.round((metres * (event.shiftKey ? 5 : 1)) / profile.stepM)) % count) + count) % count);
        }}
      >
        <div className={profileWidth === null ? 'min-w-[640px]' : undefined} data-chart-width={profileWidth ?? 760}>
          <ElevationProfile profile={profile} cursor={cursor} onCursor={scrub} corners={corners} {...(profileWidth === null ? {} : { width: profileWidth })}
            labels={{ elevation: t.lab.profile.elevation, speed: t.lab.profile.speed, braking: t.lab.profile.braking, aria: t.lab.profile.title, ...(cornerPrefix === undefined ? {} : { corner: cornerPrefix }) }} />
        </div>
      </div>
    </div>
  );
}
