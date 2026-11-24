import { describe, expect, it } from 'vitest';
import { createFormat } from './format.ts';
import { localeFromParam, localePath, switchLocalePath } from './locales.ts';

describe('format', () => {
  it('formats numbers per locale with a true minus sign', () => {
    expect(createFormat('pt-br').num(1234.5)).toBe('1.234,5');
    expect(createFormat('en').num(1234.5)).toBe('1,234.5');
    expect(createFormat('pt-br').signed(-0.44)).toBe('−0,4');
    expect(createFormat('en').signed(0.04)).toBe('±0.0');
  });

  it('formats lap times and UTC dates', () => {
    expect(createFormat('en').lapTime(83.4567)).toBe('1:23.457');
    // PT-BR keeps the dot in lap times (documented exception), unlike its other decimals.
    expect(createFormat('pt-br').lapTime(83.4567)).toBe('1:23.457');
    expect(createFormat('pt-br').num(1.5)).toBe('1,5');
    expect(createFormat('en').lapTime(119.9996)).toBe('2:00.000');
    expect(createFormat('en').lapTime(65.0004)).toBe('1:05.000');
    expect(createFormat('pt-br').date('2026-11-08T17:00:00')).toBe('8 de novembro de 2026');
    expect(createFormat('en').date('2026-11-08T17:00:00')).toBe('November 8, 2026');
  });
});

describe('locale paths', () => {
  it('keeps PT-BR at the root and prefixes English', () => {
    expect(localePath('pt-br', '/debrief/')).toBe('/debrief/');
    expect(localePath('en', '/debrief/')).toBe('/en/debrief/');
    expect(localePath('en', '/')).toBe('/en/');
    expect(switchLocalePath('/en/lab/2026/belgian/', 'pt-br')).toBe('/lab/2026/belgian/');
    expect(switchLocalePath('/lab/', 'en')).toBe('/en/lab/');
  });

  it('rejects unknown locale segments', () => {
    expect(localeFromParam(undefined)).toBe('pt-br');
    expect(() => localeFromParam('fr')).toThrow();
  });
});
