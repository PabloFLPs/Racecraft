// "Where would you brake?": drive a real braking zone of this track, metre by metre, then compare
// with the ideal point and with what a flat track would ask for. Personal bests stay in this browser.
import { useId, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { APPROACH_M, elevationAt, judgeAttempt, mergeBest, zoneScenario, type AttemptJudgement, type CarKey } from '../core/track/braking.ts';
import { CARS, realisticTerms } from '../core/track/physics.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useStoredJson } from './browser-state.ts';
import { CarPicker } from './CarPicker.tsx';
import { CHALLENGE_EVENT, isChallengeScores, requestChallengeZone, requestedChallengeZone, type ChallengeScores } from './lab-types.ts';
import { decodeChallengeProfile } from './profile-payload.ts';
import { chartWidthFor, useElementWidth } from './url-state.ts';

interface ZoneOption {
  readonly key: string;
  readonly label: string;
  /** Index in profile.brakingZones. */
  readonly zoneIndex: number;
}

interface Props {
  readonly locale: Locale;
  /** encodeChallengeProfile(...) on the server. */
  readonly profileJson: string;
  readonly zones: readonly ZoneOption[];
  readonly storageKey: string;
}

type Scores = ChallengeScores;
const isScores = isChallengeScores;
const NO_SCORES: Scores = {};

const subscribeToZoneRequests = (notify: () => void): (() => void) => {
  window.addEventListener(CHALLENGE_EVENT, notify);
  return () => window.removeEventListener(CHALLENGE_EVENT, notify);
};

export default function BrakingChallenge({ locale, profileJson, zones, storageKey }: Props) {
  const [profile] = useState(() => decodeChallengeProfile(profileJson));
  const { t, f } = i18n(locale);
  const copy = t.lab.challenge;
  const id = useId();
  // The selected zone lives on the #challenge section, so a request made before hydration is not lost.
  const requested = useSyncExternalStore(subscribeToZoneRequests, requestedChallengeZone, () => null);
  const [car, setCar] = useState<CarKey>('gt3');
  // ROADMAP 3.3: the lessons keep the simple model; the challenge can switch to the realistic one.
  const [realistic, setRealistic] = useState(false);
  const [brakeAt, setBrakeAt] = useState(150);
  // Results and the reveal belong to one zone + car; changing either hides them.
  const [result, setResult] = useState<{ key: string; judgement: AttemptJudgement; improved: boolean } | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [runAt, setRunAt] = useState<number | null>(null); // metres before apex of the animated car
  const [scores, saveScores] = useStoredJson<Scores>(storageKey, NO_SCORES, isScores);
  // Phones: draw the approach at the frame's width so "you", "ideal" and the apex are always in view.
  const [chartHost, setChartHost] = useState<HTMLDivElement | null>(null);
  const narrowWidth = chartWidthFor(useElementWidth(chartHost) - 24);

  const option = zones.find((zone) => zone.key === requested) ?? zones[0];
  const zone = option === undefined ? undefined : profile.brakingZones[option.zoneIndex];
  if (option === undefined || zone === undefined) return null;
  const scenario = { ...zoneScenario(profile, zone, CARS[car]), realistic: realistic ? realisticTerms(car) : null };
  // Realistic attempts are scored apart ("Z3|gt3|real"): the two models have different ideal points.
  const scenarioKey = `${option.key}|${car}${realistic ? '|real' : ''}`;
  const current = result !== null && result.key === scenarioKey ? result : null;
  const revealed = revealedKey === scenarioKey;

  const brake = (): void => {
    const judgement = judgeAttempt(scenario, brakeAt);
    const merged = mergeBest(scores[scenarioKey], { ok: judgement.verdict !== 'overshoot', lossSec: judgement.lossSec });
    const next = { ...scores, [scenarioKey]: merged.best };
    const finish = (): void => {
      setRunAt(null);
      setResult({ key: scenarioKey, judgement, improved: merged.improved });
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
  const width = narrowWidth ?? 720, height = 200, left = 16, right = 16, top = 30, bottom = 34;
  const x = (metresBeforeApex: number): number => left + (1 - metresBeforeApex / APPROACH_M) * (width - left - right);
  const heights = Array.from({ length: APPROACH_M / 5 + 1 }, (_, k) => ({ s: APPROACH_M - k * 5, e: elevationAt(profile, scenario.apexM - (APPROACH_M - k * 5)) }));
  const minE = Math.min(...heights.map((h) => h.e)), maxE = Math.max(...heights.map((h) => h.e), minE + 4);
  const y = (elevation: number): number => height - bottom - ((elevation - minE) / (maxE - minE)) * (height - top - bottom);
  const yAtDistance = (s: number): number => y(elevationAt(profile, scenario.apexM - s));
  const line = heights.map((h) => `${x(h.s).toFixed(1)},${y(h.e).toFixed(1)}`).join(' ');
  const ideal = current?.judgement.idealBrakeM ?? judgeAttempt(scenario, brakeAt).idealBrakeM;
  const flat = current?.judgement.flatBrakeM ?? judgeAttempt(scenario, brakeAt).flatBrakeM;
  // Dashed markers (the flat-track point) label on a second row so they never collide with "ideal".
  const marker = (s: number, color: string, label: string, dashed: boolean) => (
    <g>
      <line x1={x(s)} x2={x(s)} y1={dashed ? top + 10 : top - 8} y2={height - bottom} stroke={color} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <text x={x(s)} y={dashed ? top + 4 : top - 12} textAnchor={!dashed ? 'middle' : s > ideal ? 'end' : 'start'} dx={!dashed ? 0 : s > ideal ? -6 : 6} fontWeight={700} style={{ fill: color }}>{label}</text>
    </g>
  );
  const verdict = current?.judgement.verdict;
  const scoreRows = Object.entries(scores).flatMap(([key, best]) => {
    const [zonePart, carPart, modelPart] = key.split('|');
    const label = zones.find((z) => z.key === zonePart)?.label;
    return label === undefined || (carPart !== 'road' && carPart !== 'gt3' && carPart !== 'f1') ? [] : [{ key, label, car: modelPart === 'real' ? `${t.cars[carPart]} (${copy.model.tag})` : t.cars[carPart], best }];
  });

  return (
    <div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="field" htmlFor={`${id}-zone`}>{copy.zone}
          <select id={`${id}-zone`} className="select" value={option.key} onChange={(event) => requestChallengeZone(event.target.value)}>
            {zones.map((z) => <option key={z.key} value={z.key}>{z.label}</option>)}
          </select>
        </label>
        <CarPicker value={car} onChange={setCar} labels={t.cars} group={copy.car} />
        <div role="group" aria-label={copy.model.label} className="flex gap-1.5">
          <button type="button" className="btn" aria-pressed={!realistic} onClick={() => { setRealistic(false); setResult(null); }}>{copy.model.simple}</button>
          <button type="button" className="btn" aria-pressed={realistic} onClick={() => { setRealistic(true); setResult(null); }}>{copy.model.realistic}</button>
        </div>
      </div>
      {realistic && <p className="mt-2 text-xs text-fog" data-model-hint>{copy.model.hint}</p>}
      <p className="mt-2 text-sm text-fog">{copy.scenario(scenario.entryKmh, scenario.targetKmh)}</p>
      <div ref={setChartHost} className="chart-frame mt-3 overflow-x-auto" tabIndex={0}>
        <svg viewBox={`0 0 ${width} ${height}`} className={narrowWidth === null ? 'chart min-w-[560px]' : 'chart'} data-chart-width={width} style={{ '--chart-height': `${height}px` } as CSSProperties} aria-hidden="true">
          <polygon points={`${x(APPROACH_M)},${height - bottom} ${line} ${x(0)},${height - bottom}`} fill="color-mix(in srgb, var(--color-wet) 18%, transparent)" />
          <polyline points={line} fill="none" stroke="var(--color-wet)" strokeWidth={3} />
          <circle cx={x(0)} cy={yAtDistance(0)} r={6} fill="var(--color-chalk)" />
          <text x={x(0) - 8} y={height - 12} textAnchor="end">{copy.apex}</text>
          {marker(brakeAt, 'var(--color-accent)', copy.you, false)}
          {revealed && marker(ideal, 'var(--color-good)', copy.ideal, false)}
          {revealed && Math.abs(flat - ideal) > 1 && marker(flat, 'var(--color-fog)', copy.flat, true)}
          {runAt !== null && <circle cx={x(runAt)} cy={yAtDistance(runAt) - 7} r={7} fill="var(--color-soft)" />}
          {[400, 300, 200, 100].map((s) => <text key={s} x={x(s)} y={height - 12} textAnchor="middle">{s} m</text>)}
        </svg>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="field min-w-64 grow" htmlFor={`${id}-brake`}>
          <span>{copy.brakeAt} <output>{brakeAt} m</output> {copy.fromApex}</span>
          <input id={`${id}-brake`} aria-valuetext={`${brakeAt} m`} type="range" min={20} max={400} step={1} value={brakeAt} onChange={(event) => { setBrakeAt(Number(event.target.value)); setResult(null); }} />
        </label>
        <button type="button" className="btn btn-primary" onClick={brake} disabled={runAt !== null}>{copy.go}</button>
        <button type="button" className="btn" onClick={() => setRevealedKey(scenarioKey)}>{copy.reveal}</button>
      </div>
      <div aria-live="polite" className="mt-4 min-h-6">
        {current !== null && verdict !== undefined && (
          <div key={`${current.key}-${current.judgement.attempt.timeSec}`} className="anim-rise rounded-lg border border-line p-3">
            <p className="heading text-xl" style={{ color: verdict === 'overshoot' ? 'var(--color-bad)' : verdict === 'on-target' ? 'var(--color-good)' : undefined }}>{copy[verdict].title}</p>
            <p className="text-sm">
              {verdict === 'overshoot'
                ? copy.overshoot.body(f.num(current.judgement.attempt.apexKmh, 0), f.num(current.judgement.overKmh, 0))
                : copy[verdict].body(f.num(Math.abs(current.judgement.missM), 0), f.num(current.judgement.lossSec, verdict === 'early' ? 2 : 3))}
            </p>
            {current.improved && <p className="mt-1 text-sm text-good">{copy.personalBest}</p>}
            {current.judgement.attempt.recoveredJ !== null && <p className="mt-1 text-sm text-fog" data-recovered>{copy.model.recovered(f.num(current.judgement.attempt.recoveredJ / 1000, 0))}</p>}
          </div>
        )}
        {revealed && (
          <p className="anim-rise mt-2 text-sm">{copy.revealed(f.num(ideal, 0), f.num(flat, 0), f.num(Math.abs(Math.round(ideal) - Math.round(flat)), 0), ideal >= flat ? 'earlier' : 'later')}</p>
        )}
      </div>
      {scoreRows.length > 0 && (
        <div className="anim-fade mt-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-fog">{copy.scoreboard}</p>
            <button type="button" className="btn" onClick={() => saveScores({})}>{copy.clear}</button>
          </div>
          <table className="data-table mt-2"><tbody>
            {scoreRows.map((row) => (
              <tr key={row.key}><td>{row.label}</td><td>{row.car}</td><td className="num">{row.best.ok ? copy.lost(f.num(row.best.lossSec, row.best.lossSec < 0.1 ? 3 : 2)) : copy.offTrack}</td><td className="num">{copy.attempts(row.best.attempts)}</td></tr>
            ))}
          </tbody></table>
        </div>
      )}
    </div>
  );
}
