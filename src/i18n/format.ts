// Number, time and date formatting per locale. Every number on screen goes through here.

import { LANGUAGE_TAG, type Locale } from './locales.ts';

export interface Format {
  readonly locale: Locale;
  /** 1234.5 → "1.234,5" (pt-BR) / "1,234.5" (en). */
  num(value: number, digits?: number): string;
  /** Explicit sign with a true minus: +1,2 / −0,4 / ±0,0. */
  signed(value: number, digits?: number): string;
  /** 83.456 → "1:23.456" (lap times use a dot in motorsport in both languages). */
  lapTime(seconds: number): string;
  /** ISO date (UTC) → "9 de novembro de 2026" / "November 9, 2026". */
  date(iso: string): string;
  shortDate(iso: string): string;
}

export function createFormat(locale: Locale): Format {
  const tag = LANGUAGE_TAG[locale];
  const cache = new Map<number, Intl.NumberFormat>();
  const numberFormat = (digits: number): Intl.NumberFormat => {
    const existing = cache.get(digits);
    if (existing !== undefined) return existing;
    const created = new Intl.NumberFormat(tag, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    cache.set(digits, created);
    return created;
  };
  const num = (value: number, digits = 1): string => numberFormat(digits).format(value);
  const toDate = (iso: string): Date => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  return {
    locale,
    num,
    signed(value, digits = 1) {
      const rounded = Number(value.toFixed(digits));
      const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±';
      return `${sign}${num(Math.abs(rounded), digits)}`;
    },
    // Lap times keep the dot in every locale ("1:23.456"): the motorsport convention on timing
    // screens, broadcasts and Brazilian coverage (Pablo, 2026-11-23; AGENTS.md i18n). Rounded to the
    // millisecond first, so 119.9996 s is 2:00.000, not 1:60.000.
    lapTime(seconds) {
      const millis = Math.round(seconds * 1000);
      const minutes = Math.floor(millis / 60_000);
      const rest = (millis - minutes * 60_000) / 1000;
      return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`;
    },
    date: (iso) => toDate(iso).toLocaleDateString(tag, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    shortDate: (iso) => toDate(iso).toLocaleDateString(tag, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  };
}
