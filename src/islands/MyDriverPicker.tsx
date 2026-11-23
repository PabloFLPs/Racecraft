import { useId } from 'react';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';
import { useMyDriver } from './my-driver.ts';

interface Props {
  readonly locale: Locale;
  readonly drivers: readonly { readonly code: string; readonly name: string; readonly color: string }[];
}

/** Pick the driver to follow; the choice is kept in this browser and applies to every race. */
export default function MyDriverPicker({ locale, drivers }: Props) {
  const { t } = i18n(locale);
  const id = useId();
  const [mine, setMine] = useMyDriver();
  const color = drivers.find((driver) => driver.code === mine)?.color;
  return (
    <label className="field !flex flex-row items-center gap-2" htmlFor={id}>
      <span className="h-3 w-3 rounded-full transition-[background-color,transform] duration-200" style={{ background: color ?? 'transparent', border: color === undefined ? '1px dashed var(--color-fog)' : undefined, transform: color === undefined ? 'scale(0.8)' : 'scale(1)' }} aria-hidden="true" />
      {t.debrief.myDriver.label}
      <select id={id} className="select" value={mine ?? ''} onChange={(event) => setMine(event.target.value === '' ? null : event.target.value)}>
        <option value="">{t.debrief.myDriver.none}</option>
        {drivers.map((driver) => <option key={driver.code} value={driver.code}>{driver.name}</option>)}
      </select>
    </label>
  );
}
