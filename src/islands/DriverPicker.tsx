export interface PickerDriver {
  readonly code: string;
  readonly label: string;
  readonly color: string;
  /** Full name for assistive tech and the tooltip when the label is only a number ("#83"). */
  readonly name?: string;
}

interface Props {
  readonly drivers: readonly PickerDriver[];
  readonly selected: ReadonlySet<string>;
  readonly onChange: (next: ReadonlySet<string>) => void;
  readonly labels: { readonly group: string; readonly top: string; readonly all: string; readonly none: string };
}

/** Toggle chips in finishing order, plus presets. Each chip is a real button with aria-pressed. */
export function DriverPicker({ drivers, selected, onChange, labels }: Props) {
  const toggle = (code: string): void => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    onChange(next);
  };
  return (
    <div role="group" aria-label={labels.group} className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible sm:pb-0">
      <button type="button" className="btn shrink-0 whitespace-nowrap" onClick={() => onChange(new Set(drivers.slice(0, 5).map((d) => d.code)))}>{labels.top}</button>
      <button type="button" className="btn shrink-0 whitespace-nowrap" onClick={() => onChange(new Set(drivers.map((d) => d.code)))}>{labels.all}</button>
      <button type="button" className="btn shrink-0 whitespace-nowrap" onClick={() => onChange(new Set())}>{labels.none}</button>
      <span className="mx-1 w-px self-stretch bg-line" aria-hidden="true" />
      {drivers.map((driver) => (
        <button key={driver.code} type="button" className="btn !min-h-8 shrink-0 !px-2 !py-1 pointer-coarse:!min-h-10" aria-pressed={selected.has(driver.code)} onClick={() => toggle(driver.code)} {...(driver.name === undefined ? {} : { 'aria-label': `${driver.label} ${driver.name}`, title: driver.name })}>
          <span className="h-2.5 w-2.5 rounded-full transition-[opacity,transform] duration-200 ease-[var(--ease-spring)]" style={{ background: driver.color, opacity: selected.has(driver.code) ? 1 : 0.35, transform: selected.has(driver.code) ? 'scale(1)' : 'scale(0.7)' }} aria-hidden="true" />
          {driver.label}
        </button>
      ))}
    </div>
  );
}
