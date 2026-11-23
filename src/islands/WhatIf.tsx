// "What if…": give a driver back the seconds lost in a tyre switch and re-rank the lead-lap finishers.
import { useId, useMemo, useState } from 'react';
import type { ClassificationRow } from '../core/race/types.ts';
import { leadLapFinishers, positionIfFaster, type WhatIfCandidate } from '../core/race/what-if.ts';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';

interface Props {
  readonly locale: Locale;
  readonly classification: readonly ClassificationRow[];
  readonly candidates: readonly WhatIfCandidate[];
  readonly names: Readonly<Record<string, string>>;
}

export default function WhatIf({ locale, classification, candidates, names }: Props) {
  const { t } = i18n(locale);
  const copy = t.debrief.switchWindow.whatIf;
  const id = useId();
  const finishers = useMemo(() => leadLapFinishers(classification), [classification]);
  const first = candidates[0];
  const [driver, setDriver] = useState(first?.driver ?? '');
  const [saved, setSaved] = useState(first?.lossSec ?? 0);
  // The field keeps what is typed (empty, "2", "25") and the number is clamped to 0–120 s.
  const [draft, setDraft] = useState(String(first?.lossSec ?? 0));
  if (first === undefined) return null;
  const actual = candidates.find((c) => c.driver === driver)?.actualPosition ?? first.actualPosition;
  const newPosition = positionIfFaster(finishers, driver, saved) ?? actual;
  return (
    <div className="mt-4 rounded-lg border border-line p-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <span className="heading">{copy.label}</span>
        <label className="field" htmlFor={`${id}-driver`}>
          {copy.driver}
          <select id={`${id}-driver`} className="select" value={driver} onChange={(event) => {
            const next = candidates.find((c) => c.driver === event.target.value);
            setDriver(event.target.value);
            setSaved(next?.lossSec ?? 0);
            setDraft(String(next?.lossSec ?? 0));
          }}>
            {candidates.map((c) => <option key={c.driver} value={c.driver}>{names[c.driver] ?? c.driver}</option>)}
          </select>
        </label>
        <label className="field" htmlFor={`${id}-saved`}>
          {copy.saved}
          <input id={`${id}-saved`} className="input w-24" type="text" inputMode="decimal" value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              const value = Number(event.target.value.replace(',', '.'));
              setSaved(Number.isFinite(value) ? Math.min(120, Math.max(0, value)) : 0);
            }}
            onBlur={() => setDraft(String(saved))} />
        </label>
        <output key={`${driver}-${newPosition}`} htmlFor={`${id}-driver ${id}-saved`} className="anim-pop inline-block pb-2 font-semibold" style={{ color: newPosition < actual ? 'var(--color-good)' : undefined }} aria-live="polite">
          {copy.result(newPosition, actual)}
        </output>
      </div>
      <p className="note mt-2">{copy.note}</p>
    </div>
  );
}
