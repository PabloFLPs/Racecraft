// Lesson 3: how downforce raises the speed a car can carry through a flat corner. A model, not data:
// the public feed has no aerodynamic numbers (docs/data-sources.md). Ranges: docs/methods.md.
import { useState } from 'react';
import { corneringLimit, type CorneringInput } from '../core/track/physics.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';

/** 2026 minimum mass, car + driver without fuel (formula1.com; docs/methods.md). */
const MASS_KG = 768;
const SEA_LEVEL = 1.225;
const RADIUS = { min: 20, max: 400, step: 5 } as const;

const kmh = (speedMs: number): number => speedMs * 3.6;

export default function DownforceLesson({ locale, airDensity }: { readonly locale: Locale; readonly airDensity: number }) {
  const { t, f } = i18n(locale);
  const copy = t.lab.downforce;
  const [radius, setRadius] = useState(120);
  const [liftArea, setLiftArea] = useState(4.5);
  const [mu, setMu] = useState(1.7);
  const [atTrack, setAtTrack] = useState(true);
  const rho = atTrack ? airDensity : SEA_LEVEL;
  const input = (radiusM: number, liftAreaM2: number): CorneringInput => ({ radiusM, mu, massKg: MASS_KG, liftAreaM2, airDensity: rho });
  const withAero = corneringLimit(input(radius, liftArea));
  const without = corneringLimit(input(radius, 0));
  const withoutKmh = without.kind === 'grip-limited' ? kmh(without.speedMs) : 0;

  // Chart: speed limit against radius, with and without downforce. No-limit radii are cut at the top.
  const width = 520, height = 230, left = 44, right = 12, top = 24, bottom = 30, ceilingKmh = 400;
  const xOf = (r: number): number => left + ((r - RADIUS.min) / (RADIUS.max - RADIUS.min)) * (width - left - right);
  const yOf = (speedKmh: number): number => height - bottom - (Math.min(ceilingKmh, speedKmh) / ceilingKmh) * (height - top - bottom);
  const curve = (liftAreaM2: number): string => {
    const points: string[] = [];
    for (let r = RADIUS.min; r <= RADIUS.max; r += 5) {
      const limit = corneringLimit(input(r, liftAreaM2));
      // Past the ceiling (or with no limit at all) the line leaves the chart instead of flattening.
      if (limit.kind === 'no-grip-limit' || kmh(limit.speedMs) > ceilingKmh) break;
      points.push(`${xOf(r).toFixed(1)},${yOf(kmh(limit.speedMs)).toFixed(1)}`);
    }
    return points.join(' ');
  };
  const critical = withAero.kind === 'no-grip-limit' ? withAero.criticalRadiusM : liftArea > 0 ? (2 * MASS_KG) / (mu * rho * liftArea) : null;

  const field = (label: string, value: string, control: React.ReactNode) => <label className="field">{label} <output>{value}</output>{control}</label>;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <p className="callout text-sm">{copy.modelBadge}</p>
        {field(copy.radius, `${radius} m`, <input type="range" aria-label={copy.radius} aria-valuetext={`${radius} m`} min={RADIUS.min} max={RADIUS.max} step={RADIUS.step} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />)}
        {field(copy.liftArea, `${f.num(liftArea, 1)} m²`, <input type="range" aria-label={copy.liftArea} aria-valuetext={`${f.num(liftArea, 1)} m²`} min={0} max={7} step={0.1} value={liftArea} onChange={(e) => setLiftArea(Number(e.target.value))} />)}
        {field(copy.mu, f.num(mu, 2), <input type="range" aria-label={copy.mu} aria-valuetext={f.num(mu, 2)} min={0.8} max={2} step={0.05} value={mu} onChange={(e) => setMu(Number(e.target.value))} />)}
        <div role="group" aria-label={copy.air} className="flex flex-wrap gap-1">
          <button type="button" className="btn" aria-pressed={atTrack} onClick={() => setAtTrack(true)}>{copy.airTrack(f.num(airDensity, 2))}</button>
          <button type="button" className="btn" aria-pressed={!atTrack} onClick={() => setAtTrack(false)}>{copy.airSea(f.num(SEA_LEVEL, 3))}</button>
        </div>
        <p className="note">{copy.fixed(f.num(MASS_KG, 0))}</p>
      </div>
      <div aria-live="polite">
        {withAero.kind === 'grip-limited' ? (
          <>
            <p className="heading text-2xl" data-testid="downforce-result">{copy.result(f.num(kmh(withAero.speedMs), 0), f.num(withAero.lateralG, 1))}</p>
            <p className="text-fog">{copy.compare(f.num(withoutKmh, 0), f.num(kmh(withAero.speedMs) - withoutKmh, 0))}</p>
          </>
        ) : (
          <>
            <p className="heading text-2xl" data-testid="downforce-result">{copy.noLimit}</p>
            <p className="text-fog">{copy.noLimitWhy(f.num(withAero.criticalRadiusM, 0), f.num(withoutKmh, 0))}</p>
          </>
        )}
        <svg viewBox={`0 0 ${width} ${height}`} className="chart mt-3 w-full" aria-hidden="true">
          {[100, 200, 300, 400].map((v) => (
            <g key={v}><line className="grid" x1={left} x2={width - right} y1={yOf(v)} y2={yOf(v)} /><text x={left - 6} y={yOf(v) + 4} textAnchor="end" fontSize={10}>{v}</text></g>
          ))}
          {[100, 200, 300, 400].map((r) => <text key={r} x={xOf(r)} y={height - 10} textAnchor="middle" fontSize={10}>{r} m</text>)}
          {critical !== null && critical <= RADIUS.max && (
            <line x1={xOf(critical)} x2={xOf(critical)} y1={top} y2={height - bottom} stroke="var(--color-fog)" strokeDasharray="3 4" />
          )}
          <polyline points={curve(0)} fill="none" stroke="var(--color-fog)" strokeWidth={2} strokeDasharray="5 3" />
          <polyline points={curve(liftArea)} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} />
          <line x1={xOf(radius)} x2={xOf(radius)} y1={top} y2={height - bottom} stroke="var(--color-chalk)" strokeWidth={1} opacity={0.6} />
          <text x={left} y={12} fontSize={10}>{copy.axis}</text>
        </svg>
        <p className="note mt-2">{copy.legend}</p>
      </div>
    </div>
  );
}
