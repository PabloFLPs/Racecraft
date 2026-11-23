import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { slugify } from './calendar.ts';
import { rawUrl } from './client.ts';
import { toBoolean, toNumber, toText } from './coerce.ts';

describe('coercion', () => {
  it('maps every FastF1 "missing" spelling to null', () => {
    for (const missing of [null, undefined, 'None', 'NaN', '']) assert.equal(toNumber(missing), null);
    assert.equal(toBoolean('None'), null);
    assert.equal(toText('None'), '');
  });
  it('parses numbers and booleans in both encodings', () => {
    assert.equal(toNumber('72.689'), 72.689);
    assert.equal(toNumber(Number.POSITIVE_INFINITY), null);
    assert.equal(toBoolean('True'), true);
    assert.equal(toBoolean(0), false);
    assert.equal(toBoolean('maybe'), null);
  });
});

describe('paths', () => {
  it('slugifies event names with accents', () => {
    assert.equal(slugify('São Paulo Grand Prix'), 'sao-paulo');
    assert.equal(slugify('Mexico City Grand Prix'), 'mexico-city');
  });
  it('encodes spaces and accents in raw URLs', () => {
    const url = rawUrl({ year: 2026, eventName: 'São Paulo Grand Prix', sessionName: 'Race' }, 'VER/48_tel.json');
    assert.equal(url, 'https://raw.githubusercontent.com/TracingInsights/2026/main/S%C3%A3o%20Paulo%20Grand%20Prix/Race/VER/48_tel.json');
  });
});
