import { describe, expect, it } from 'vitest';
import { EVENTS_BY_YEAR } from '../../src/pipeline/source/calendar.ts';
import { circuitName, eventName } from '../../src/i18n/events.ts';

describe('eventName', () => {
  it('has a PT-BR name for every event of the calendar', () => {
    for (const event of Object.values(EVENTS_BY_YEAR).flat()) expect(eventName('pt-br', event).full).toMatch(/^GP (de|da|do|dos) /);
  });
  it('uses the country, not the adjective, on English cards', () => {
    expect(eventName('en', 'Belgian Grand Prix')).toEqual({ short: 'Belgium', full: 'Belgian Grand Prix' });
    expect(eventName('en', 'Las Vegas Grand Prix').short).toBe('Las Vegas');
  });
  it('falls back to the upstream name for an unknown event', () => {
    expect(eventName('pt-br', 'Mars Grand Prix')).toEqual({ short: 'Mars', full: 'Mars Grand Prix' });
  });
  it('names the 2026 Bahrain GP venue as Sepang, Malaysia, not upstream "Kuala Lumpur"', () => {
    expect(circuitName('pt-br', 'Kuala Lumpur')).toBe('Sepang (Malásia)');
    expect(circuitName('en', 'Kuala Lumpur')).toBe('Sepang (Malaysia)');
    expect(circuitName('pt-br', 'Sakhir')).toBe('Sakhir');
  });
});
