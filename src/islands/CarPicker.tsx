import { CAR_KEYS, type CarKey } from '../core/track/braking.ts';

export function CarPicker({ value, onChange, labels, group }: {
  readonly value: CarKey;
  readonly onChange: (car: CarKey) => void;
  readonly labels: Readonly<Record<CarKey, string>>;
  readonly group: string;
}) {
  return (
    <div role="group" aria-label={group} className="flex gap-1">
      {CAR_KEYS.map((key) => (
        <button key={key} type="button" className="btn" aria-pressed={value === key} onClick={() => onChange(key)}>{labels[key]}</button>
      ))}
    </div>
  );
}
