// Lesson 1: the same stop on a slope vs on the flat, for the car you pick.
import { useId, useState } from 'react';
import type { CarKey } from '../core/track/braking.ts';
import { brakingDistance, CARS } from '../core/track/physics.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { CarPicker } from './CarPicker.tsx';

export default function SlopeLesson({ locale, airDensity }: { readonly locale: Locale; readonly airDensity: number }) {
  const { t, f } = i18n(locale);
  const copy = t.lab.slope;
  const id = useId();
  const [car, setCar] = useState<CarKey>('gt3');
  const [entry, setEntry] = useState(250);
  const [corner, setCorner] = useState(100);
  const [grade, setGrade] = useState(-8);
  const exit = Math.min(corner, entry - 10);
  const flat = brakingDistance(entry, exit, 0, 0, CARS[car], airDensity);
  const sloped = brakingDistance(entry, exit, grade / 100, 0, CARS[car], airDensity);
  const diff = sloped - flat;

  // Drawing: an exaggerated slope with both braking points marked before the corner.
  const width = 520, height = 200, left = 20, right = 30, mid = 100;
  const drop = Math.max(-70, Math.min(70, -grade * 6));
  const yAt = (fraction: number): number => mid - drop / 2 + drop * fraction;
  const maxDistance = Math.max(flat, sloped) * 1.15;
  const at = (distance: number): { x: number; y: number } => {
    const fraction = 1 - distance / maxDistance;
    return { x: left + (width - left - right) * fraction, y: yAt(fraction) };
  };
  const slopedPoint = at(sloped), flatPoint = at(flat);
  const field = (label: string, value: string, input: React.ReactNode) => <label className="field">{label} <output>{value}</output>{input}</label>;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <CarPicker value={car} onChange={setCar} labels={t.cars} group={copy.car} />
        {field(copy.entry, `${entry} km/h`, <input id={`${id}-entry`} aria-label={copy.entry} aria-valuetext={`${entry} km/h`} type="range" min={120} max={320} step={5} value={entry} onChange={(e) => setEntry(Number(e.target.value))} />)}
        {field(copy.corner, `${exit} km/h`, <input aria-label={copy.corner} aria-valuetext={`${exit} km/h`} type="range" min={50} max={200} step={5} value={corner} onChange={(e) => setCorner(Number(e.target.value))} />)}
        {field(copy.grade, `${f.signed(grade, 1)}% ${grade < 0 ? copy.downhill : grade > 0 ? copy.uphill : ''}`, <input aria-label={copy.grade} aria-valuetext={`${f.signed(grade, 1)}%`} type="range" min={-15} max={15} step={0.5} value={grade} onChange={(e) => setGrade(Number(e.target.value))} />)}
      </div>
      <div aria-live="polite">
        <p className="heading text-2xl">{copy.result(f.num(sloped, 1))}</p>
        <p className="text-fog">{copy.compare(f.num(flat, 1), f.num(Math.abs(diff), 1), diff >= 0 ? 'more' : 'less')}</p>
        <svg viewBox={`0 0 ${width} ${height}`} className="chart mt-3 w-full" aria-hidden="true">
          <polygon points={`${left},${yAt(0)} ${width - right},${yAt(1)} ${width - right},${height} ${left},${height}`} fill="var(--color-surface)" />
          <line x1={left} y1={yAt(0)} x2={width - right} y2={yAt(1)} stroke="var(--color-fog)" strokeWidth={3} />
          <line x1={slopedPoint.x} x2={slopedPoint.x} y1={slopedPoint.y - 30} y2={slopedPoint.y} stroke="var(--color-accent)" strokeWidth={2.5} />
          <text x={slopedPoint.x} y={slopedPoint.y - 36} textAnchor="middle" fontWeight={700} style={{ fill: 'var(--color-accent)' }}>{f.num(sloped, 0)} m</text>
          <line x1={flatPoint.x} x2={flatPoint.x} y1={flatPoint.y} y2={flatPoint.y + 30} stroke="var(--color-fog)" strokeWidth={2} strokeDasharray="4 3" />
          <text x={flatPoint.x} y={flatPoint.y + 46} textAnchor="middle">{t.lab.zones.flat}: {f.num(flat, 0)} m</text>
          <circle cx={width - right} cy={yAt(1)} r={5} fill="var(--color-chalk)" />
        </svg>
      </div>
    </div>
  );
}
