import { describe, expect, it } from 'vitest';
import { parseWeather } from './race-session.ts';
describe('parseWeather', () => {
  it('takes the medians of track and air temperature, with the track range; zeros are dropouts', () => {
    expect(parseWeather({ wTT: [40, 43.6, 0, 45, 41], wAT: [20, 21, 0, 22, 21], wR: [false, false, false, false] })).toEqual({ trackTempC: 42.3, airTempC: 21, trackTempMinC: 40, trackTempMaxC: 45, samples: 4 });
  });
  it('is null without temperatures', () => {
    expect(parseWeather({ wTT: [], wAT: [] })).toBeNull();
    expect(parseWeather('nope')).toBeNull();
  });
});
