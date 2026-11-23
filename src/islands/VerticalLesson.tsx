// Lesson 2: crest vs compression. Extra load = v² / (R·g); the shape of the hill matters more than its slope.
import { useState } from 'react';
import { verticalLoad } from '../core/track/physics.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';

export default function VerticalLesson({ locale }: { readonly locale: Locale }) {
  const { t, f } = i18n(locale);
  const copy = t.lab.vertical;
  const [shape, setShape] = useState<'crest' | 'sag'>('crest');
  const [speed, setSpeed] = useState(220);
  const [radius, setRadius] = useState(900);
  const load = verticalLoad(speed, (shape === 'crest' ? -1 : 1) / radius);
  const sag = shape === 'sag';
  const depth = Math.min(60, (220 / radius) * 90 + 8);
  const curve = Array.from({ length: 41 }, (_, k) => {
    const x = 20 + (k / 40) * 480;
    const bump = ((1 - ((x - 260) / 240) ** 2) * depth) / 2;
    return `${x.toFixed(1)},${(sag ? 95 + bump : 95 - bump).toFixed(1)}`;
  }).join(' ');
  const carY = sag ? 95 + depth / 2 : 95 - depth / 2;
  const arrow = Math.max(4, Math.min(70, Math.max(0, load) * 40));
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <div role="group" className="flex gap-1">
          <button type="button" className="btn" aria-pressed={shape === 'crest'} onClick={() => setShape('crest')}>{copy.crest}</button>
          <button type="button" className="btn" aria-pressed={shape === 'sag'} onClick={() => setShape('sag')}>{copy.sag}</button>
        </div>
        <label className="field">{copy.speed} <output>{speed} km/h</output><input type="range" aria-label={copy.speed} aria-valuetext={`${speed} km/h`} min={60} max={320} step={5} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} /></label>
        <label className="field">{copy.radius} <output>{f.num(radius, 0)} m</output><input type="range" aria-label={copy.radius} aria-valuetext={`${f.num(radius, 0)} m`} min={300} max={3000} step={50} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></label>
      </div>
      <div aria-live="polite">
        <p className="heading text-2xl">{copy.result(f.num(Math.max(0, load), 2))}</p>
        {load <= 0 && <p className="callout mt-2">{copy.liftOff}</p>}
        <svg viewBox="0 0 520 180" className="chart mt-3 w-full" aria-hidden="true">
          <polyline points={curve} fill="none" stroke="var(--color-fog)" strokeWidth={3} />
          <rect x={244} y={carY - 16} width={32} height={12} rx={4} fill="var(--color-soft)" />
          <line x1={260} y1={carY} x2={260} y2={carY + arrow} stroke="var(--color-inter)" strokeWidth={4} />
          <polygon points={`253,${carY + arrow} 267,${carY + arrow} 260,${carY + arrow + 9}`} fill="var(--color-inter)" />
          <text x={276} y={carY + arrow} fontWeight={700} style={{ fill: 'var(--color-inter)' }}>×{f.num(Math.max(0, load), 2)}</text>
        </svg>
      </div>
    </div>
  );
}
