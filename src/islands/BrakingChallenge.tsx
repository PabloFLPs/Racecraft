// "Where would you brake?": drive a real braking zone of this track, metre by metre, then compare
// with the ideal point and with what a flat track would ask for. Personal bests stay in this browser.
import { useEffect, useId, useRef, useState } from 'react';
import { APPROACH_M, elevationAt, judgeAttempt, mergeBest, zoneScenario, type AttemptJudgement, type BestAttempt, type CarKey } from '../core/track/braking.ts';
import { CARS } from '../core/track/physics.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useStoredJson } from './browser-state.ts';
import { CarPicker } from './CarPicker.tsx';
import { CHALLENGE_EVENT, type ChallengeProfile } from './lab-types.ts';

interface ZoneOption {
  readonly key: string;
  readonly label: string;
  /** Index in profile.brakingZones. */
  readonly zoneIndex: number;
}

interface Props {
  readonly locale: Locale;
  readonly profile: ChallengeProfile;
  readonly zones: readonly ZoneOption[];
  readonly storageKey: string;
}

type Scores = Record<string, BestAttempt>;

const isScores = (value: unknown): value is Scores =>
  typeof value === 'object' && value !== null && Object.values(value).every((entry: unknown) =>
    typeof entry === 'object' && entry !== null && 'ok' in entry && 'lossSec' in entry && 'attempts' in entry);
const NO_SCORES: Scores = {};

export default function BrakingChallenge({ locale, profile, zones, storageKey }: Props) {
  const { t, f } = i18n(locale);
  const copy = t.lab.challenge;
  const id = useId();
  const [zoneKey, setZoneKey] = useState(zones[0]?.key ?? '');
  const [car, setCar] = useState<CarKey>('gt3');
  const [brakeAt, setBrakeAt] = useState(150);
  const [result, setResult] = useState<{ judgement: AttemptJudgement; improved: boolean } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [runAt, setRunAt] = useState<number | null>(null); // metres before apex of the animated car
  const [scores, saveScores] = useStoredJson<Scores>(storageKey, NO_SCORES, isScores);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPick = (event: Event): void => {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return;
      if (!zones.some((zone) => zone.key === event.detail)) return;
      setZoneKey(event.detail);
      setResult(null);
      setRevealed(false);
      host.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    window.addEventListener(CHALLENGE_EVENT, onPick);
    return () => window.removeEventListener(CHALLENGE_EVENT, onPick);
  }, [zones]);

  const option = zones.find((zone) => zone.key === zoneKey) ?? zones[0];
  const zone = option === undefined ? undefined : profile.brakingZones[option.zoneIndex];
  if (option === undefined || zone === undefined) return null;
  const scenario = zoneScenario(profile, zone, CARS[car]);
  const reset = (): void => { setResult(null); setRevealed(false); };

  const brake = (): void => {
    const judgement = judgeAttempt(scenario, brakeAt);
    const key = `${option.key}|${car}`;
    const merged = mergeBest(scores[key], { ok: judgement.verdict !== 'overshoot', lossSec: judgement.lossSec });
    const next = { ...scores, [key]: merged.best };
    const finish = (): void => {
      setRunAt(null);
      setResult({ judgement, improved: merged.improved });
      saveScores(next);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
    const samples = judgement.attempt.samples;
    const durationMs = 1600;
    let started: number | null = null;
    const step = (now: number): void => {
      started ??= now;
      const progress = Math.min(1, Math.max(0, (now - started) / durationMs));
      const sample = samples[Math.min(samples.length - 1, Math.floor(progress * samples.length))];
      setRunAt(sample?.metresBeforeApex ?? 0);
      if (progress < 1) requestAnimationFrame(step);
      else finish();
    };
    setResult(null);
    requestAnimationFrame(step);
  };

  // Approach drawing: real elevation from APPROACH_M before the apex to the apex.
  const width = 720, height = 200, left = 16, right = 16, top = 30, bottom = 34;
  const x = (metresBeforeApex: number): number => left + (1 - metresBeforeApex / APPROACH_M) * (width - left - right);
  const heights = Array.from({ length: APPROACH_M / 5 + 1 }, (_, k) => ({ s: APPROACH_M - k * 5, e: elevationAt(profile, scenario.apexM - (APPROACH_M - k * 5)) }));
  const minE = Math.min(...heights.map((h) => h.e)), maxE = Math.max(...heights.map((h) => h.e), minE + 4);
  const y = (elevation: number): number => height - bottom - ((elevation - minE) / (maxE - minE)) * (height - top - bottom);
  const yAtDistance = (s: number): number => y(elevationAt(profile, scenario.apexM - s));
  const line = heights.map((h) => `${x(h.s).toFixed(1)},${y(h.e).toFixed(1)}`).join(' ');
  const ideal = result?.judgement.idealBrakeM ?? judgeAttempt(scenario, brakeAt).idealBrakeM;
  const flat = result?.judgement.flatBrakeM ?? judgeAttempt(scenario, brakeAt).flatBrakeM;
  // Dashed markers (the flat-track point) label on a second row so they never collide with "ideal".
  const marker = (s: number, color: string, label: string, dashed: boolean) => (
    <g>
      <line x1={x(s)} x2={x(s)} y1={dashed ? top + 10 : top - 8} y2={height - bottom} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <text x={x(s)} y={dashed ? top + 4 : top - 12} textAnchor={dashed ? 'end' : 'middle'} dx={dashed ? -4 : 0} fontWeight={700} style={{ fill: color }}>{label}</text>
    </g>
  );
  const verdict = result?.judgement.verdict;
  const scoreRows = Object.entries(scores).flatMap(([key, best]) => {
    const [zonePart, carPart] = key.split('|');
    const label = zones.find((z) => z.key === zonePart)?.label;
    return label === undefined || (carPart !== 'road' && carPart !== 'gt3' && carPart !== 'f1') ? [] : [{ key, label, car: t.cars[carPart], best }];
  });

  return (
    <div ref={host} className="scroll-mt-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="field" htmlFor={`${id}-zone`}>{copy.zone}
          <select id={`${id}-zone`} className="select" value={option.key} onChange={(event) => { setZoneKey(event.target.value); reset(); }}>
            {zones.map((z) => <option key={z.key} value={z.key}>{z.label}</option>)}
          </select>
        </label>
        <CarPicker value={car} onChange={(next) => { setCar(next); reset(); }} labels={t.cars} group={copy.car} />
      </div>
      <p className="mt-2 text-sm text-fog">{copy.scenario(scenario.entryKmh, scenario.targetKmh)}</p>
      <div className="chart-frame mt-3 overflow-x-auto" tabIndex={0}>
        <svg viewBox={`0 0 ${width} ${height}`} className="chart min-w-[560px]" aria-hidden="true">
          <polygon points={`${x(APPROACH_M)},${height - bottom} ${line} ${x(0)},${height - bottom}`} fill="color-mix(in srgb, var(--color-wet) 18%, transparent)" />
          <polyline points={line} fill="none" stroke="var(--color-wet)" strokeWidth={3} />
          <circle cx={x(0)} cy={yAtDistance(0)} r={6} fill="var(--color-chalk)" />
          <text x={x(0) - 8} y={height - 12} textAnchor="end">{copy.apex}</text>
          {marker(brakeAt, 'var(--color-medium)', copy.you, false)}
          {revealed && marker(ideal, 'var(--color-good)', copy.ideal, false)}
          {revealed && Math.abs(flat - ideal) > 1 && marker(flat, 'var(--color-fog)', copy.flat, true)}
          {runAt !== null && <circle cx={x(runAt)} cy={yAtDistance(runAt) - 7} r={7} fill="var(--color-soft)" />}
          {[400, 300, 200, 100].map((s) => <text key={s} x={x(s)} y={height - 12} textAnchor="middle">{s} m</text>)}
        </svg>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="field min-w-64 grow" htmlFor={`${id}-brake`}>
          <span>{copy.brakeAt} <output>{brakeAt} m</output> {copy.fromApex}</span>
          <input id={`${id}-brake`} type="range" min={20} max={400} step={1} value={brakeAt} onChange={(event) => { setBrakeAt(Number(event.target.value)); setResult(null); }} />
        </label>
        <button type="button" className="btn btn-primary" onClick={brake} disabled={runAt !== null}>{copy.go}</button>
        <button type="button" className="btn" onClick={() => setRevealed(true)}>{copy.reveal}</button>
      </div>
      <div aria-live="polite" className="mt-4 min-h-6">
        {result !== null && verdict !== undefined && (
          <div className="rounded-lg border border-line p-3">
            <p className="heading text-xl" style={{ color: verdict === 'overshoot' ? 'var(--color-bad)' : verdict === 'on-target' ? 'var(--color-good)' : undefined }}>{copy[verdict].title}</p>
            <p className="text-sm">
              {verdict === 'overshoot'
                ? copy.overshoot.body(f.num(result.judgement.attempt.apexKmh, 0), f.num(result.judgement.overKmh, 0))
                : copy[verdict].body(f.num(Math.abs(result.judgement.missM), 0), f.num(result.judgement.lossSec, verdict === 'early' ? 2 : 3))}
            </p>
            {result.improved && <p className="mt-1 text-sm text-good">{copy.personalBest}</p>}
          </div>
        )}
        {revealed && (
          <p className="mt-2 text-sm">{copy.revealed(f.num(ideal, 0), f.num(flat, 0), f.num(Math.abs(ideal - flat), 1), ideal >= flat ? 'earlier' : 'later')}</p>
        )}
      </div>
      {scoreRows.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-fog">{copy.scoreboard}</p>
            <button type="button" className="btn" onClick={() => saveScores({})}>{copy.clear}</button>
          </div>
          <table className="data-table mt-2"><tbody>
            {scoreRows.map((row) => (
              <tr key={row.key}><td>{row.label}</td><td>{row.car}</td><td className="num">{row.best.ok ? copy.lost(f.num(row.best.lossSec, 2)) : copy.offTrack}</td><td className="num">{copy.attempts(row.best.attempts)}</td></tr>
            ))}
          </tbody></table>
        </div>
      )}
    </div>
  );
}
