// Ghost lap: the duel's two best laps replayed on one clock, as two cars on the track map.
// Part of the duel island (same data, same pair, same ?duel= link). Shares the cursor with the duel
// chart through the racecraft:cursor event: moving one moves the other.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TrackCursorMap } from '../components/charts/TrackCursorMap.tsx';
import { distanceAtTime, ghostDurationSec, ghostFrame, roundGap, timeAtDistance } from '../core/race/ghost.ts';
import { headingsRad } from '../core/track/heading.ts';
import type { DriverLapTrace, TrackPath } from '../core/race/types.ts';
import { i18n } from '../i18n/index.ts';
import { CURSOR_EVENT, emitCursor } from './lab-types.ts';

interface Car {
  readonly code: string;
  readonly color: string;
  readonly trace: DriverLapTrace;
}

interface Props {
  readonly t: ReturnType<typeof i18n>['t'];
  readonly f: ReturnType<typeof i18n>['f'];
  readonly distanceM: readonly number[];
  readonly stepM: number;
  readonly path: TrackPath;
  readonly a: Car;
  readonly b: Car;
  /** b shares a's team colour: draw it outlined, like the dashed teammate line. */
  readonly sameColor: boolean;
}

const SPEEDS = [1, 2, 4] as const;
/** Slider and keyboard step, in seconds of lap time. */
const STEP_SEC = 0.1;

export function GhostDuel({ t, f, distanceM, stepM, path, a, b, sameColor }: Props) {
  const copy = t.debrief.duel.ghost;
  const headings = useMemo(() => headingsRad(path.x, path.y, 2), [path]);
  const duration = ghostDurationSec(a.trace.timeSec, b.trace.timeSec);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const clock = useRef(0);
  /** Last distance this component sent, so it can ignore its own cursor event. */
  const sent = useRef<number | null>(null);

  const moveTo = (seconds: number, broadcast: boolean): void => {
    const next = Math.min(duration, Math.max(0, seconds));
    clock.current = next;
    setTime(next);
    if (broadcast) {
      const distance = distanceAtTime(distanceM, a.trace.timeSec, next);
      sent.current = distance;
      emitCursor(distance);
    }
  };

  // The duel chart (or anything else) moved the shared cursor: put car A at that distance.
  useEffect(() => {
    const onCursor = (event: Event): void => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'number') return;
      if (sent.current !== null && Math.abs(event.detail - sent.current) < 0.5) return;
      const next = Math.min(duration, timeAtDistance(distanceM, a.trace.timeSec, event.detail));
      clock.current = next;
      setTime(next);
    };
    window.addEventListener(CURSOR_EVENT, onCursor);
    return () => window.removeEventListener(CURSOR_EVENT, onCursor);
  }, [distanceM, a.trace.timeSec, duration]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = Math.min(duration, clock.current + elapsed * speed);
      clock.current = next;
      setTime(next);
      const distance = distanceAtTime(distanceM, a.trace.timeSec, next);
      sent.current = distance;
      emitCursor(distance);
      if (next >= duration) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, duration, distanceM, a.trace.timeSec]);

  const ghost = ghostFrame(distanceM, a.trace.timeSec, b.trace.timeSec, time);
  const gap = roundGap(ghost);
  const indexOf = (distance: number): number => Math.min(path.x.length - 1, Math.max(0, Math.round(distance / stepM)));
  const indexA = indexOf(ghost.distanceA);
  const indexB = indexOf(ghost.distanceB);
  const status = gap.metres === 0
    ? copy.level
    : copy.ahead(gap.metres > 0 ? a.code : b.code, f.num(Math.abs(gap.metres), 0), f.num(Math.abs(gap.seconds), 1));
  const timeText = copy.timeValue(f.lapTime(time), f.lapTime(duration));

  return (
    <div className="mt-6 grid gap-4 md:grid-cols-[minmax(0,20rem)_1fr] md:items-center">
      <div className="chart-frame mx-auto w-full max-w-[22rem]">
        <TrackCursorMap mapX={path.x} mapY={path.y} label={copy.map(a.code, b.code)} cars={[
          // B first, so A is drawn on top when they overlap.
          { key: b.code, index: indexB, headingRad: headings[indexB] ?? 0, color: b.color, hollow: sameColor },
          { key: a.code, index: indexA, headingRad: headings[indexA] ?? 0, color: a.color },
        ]} />
      </div>
      <div>
        <h3 className="heading text-lg">{copy.title}</h3>
        <p className="measure mb-3 text-sm text-fog">{copy.lede}</p>
        {/* Live while paused only: announcing every frame of a replay would flood a screen reader. */}
        <p className="mb-3 text-base font-semibold" aria-live={playing ? 'off' : 'polite'} data-testid="ghost-gap">{status}</p>
        <div className="flex flex-wrap items-end gap-3">
          <button type="button" className="btn btn-primary min-w-40" aria-pressed={playing} onClick={() => {
            if (!playing && clock.current >= duration) moveTo(0, true);
            setPlaying(!playing);
          }}>
            <svg key={playing ? 'pause' : 'play'} className="icon anim-spin-in" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />}
            </svg>
            {playing ? copy.pause : copy.play}
          </button>
          <div role="group" aria-label={copy.speed} className="flex gap-1">
            {SPEEDS.map((value) => <button key={value} type="button" className="btn" aria-pressed={speed === value} onClick={() => setSpeed(value)}>{value}×</button>)}
          </div>
          <button type="button" className="btn" onClick={() => { setPlaying(false); moveTo(0, true); }}>{copy.restart}</button>
        </div>
        <label className="field mt-3 block">
          <span>{copy.time} <output>{timeText}</output></span>
          <input type="range" className="w-full" min={0} max={Math.round(duration * 10) / 10} step={STEP_SEC} value={Math.round(time * 10) / 10}
            aria-label={copy.time} aria-valuetext={`${timeText}. ${status}`}
            onChange={(event) => { setPlaying(false); moveTo(Number(event.target.value), true); }} />
        </label>
      </div>
    </div>
  );
}
