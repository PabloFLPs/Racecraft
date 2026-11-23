// The track in relief (3D) plus the elevation profile, sharing one cursor. The profile renders on the
// server; the 3D view loads afterwards (three.js is large) and falls back to a message without WebGL.
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useWebGl } from './browser-state.ts';
import { ElevationProfile } from './ElevationProfile.tsx';
import { CURSOR_EVENT, type ExplorerProfile } from './lab-types.ts';

const Relief3D = lazy(() => import('./Relief3D.tsx'));

interface Props {
  readonly locale: Locale;
  readonly profile: ExplorerProfile;
  readonly corners: readonly { readonly number: number; readonly distanceM: number }[];
  readonly initialCursor: number;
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

export default function TrackExplorer({ locale, profile, corners, initialCursor }: Props) {
  const { t, f } = i18n(locale);
  const copy = t.lab.relief;
  const [cursor, setCursor] = useState(initialCursor);
  const [exaggeration, setExaggeration] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(3);
  const [resetKey, setResetKey] = useState(0);
  const gl = useWebGl();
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
      const metresPerSecond = (profile.referenceSpeedKmh[index] ?? 100) / 3.6;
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

  const hud = copy.hud(
    f.num(profile.distanceM[cursor] ?? 0, 0),
    f.num(profile.baseAltitudeM + (profile.elevationM[cursor] ?? 0), 0),
    f.signed(profile.gradientPct[cursor] ?? 0, 1),
    f.num(profile.referenceSpeedKmh[cursor] ?? 0, 0),
  );
  const fallback = <p className="callout m-4">{copy.fallback}</p>;

  return (
    <div>
      <div className="chart-frame relative !p-0 overflow-hidden">
        <div className="h-[340px] md:h-[440px]" role="img" aria-label={`${copy.title}. ${hud}`}>
          {gl === 'yes' && (
            <WebGlBoundary fallback={fallback}>
              <Suspense fallback={<p className="note p-4">{t.common.loading}</p>}>
                <Relief3D profile={profile} cursor={cursor} exaggeration={exaggeration} resetKey={resetKey} />
              </Suspense>
            </WebGlBoundary>
          )}
          {gl === 'no' && fallback}
        </div>
        <output className="pointer-events-none absolute left-3 top-3 rounded-md bg-asphalt/85 px-2 py-1 text-xs" aria-live="off">{hud}</output>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <button type="button" className="btn btn-primary" onClick={() => setPlaying(!playing)} aria-pressed={playing}>{playing ? copy.pause : copy.play}</button>
        <div role="group" aria-label={copy.speed} className="flex gap-1">
          {SPEEDS.map((value) => <button key={value} type="button" className="btn" aria-pressed={speed === value} onClick={() => setSpeed(value)}>{value}×</button>)}
        </div>
        <label className="field min-w-48">
          <span>{copy.exaggeration} <output>{exaggeration}×</output></span>
          <input type="range" min={1} max={12} step={1} value={exaggeration} onChange={(event) => setExaggeration(Number(event.target.value))} />
        </label>
        <button type="button" className="btn" onClick={() => setResetKey(resetKey + 1)}>{copy.reset}</button>
      </div>
      <div className="chart-frame mt-6 overflow-x-auto" tabIndex={0}>
        <div className="min-w-[640px]">
          <ElevationProfile profile={profile} cursor={cursor} onCursor={scrub} corners={corners}
            labels={{ elevation: t.lab.profile.elevation, speed: t.lab.profile.speed, braking: t.lab.profile.braking, aria: t.lab.profile.title }} />
        </div>
      </div>
    </div>
  );
}
