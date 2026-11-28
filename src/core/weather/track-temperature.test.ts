import { describe, expect, it } from 'vitest';
import { forcingAt, netHeatFlux, skyTemperatureK, type SurfaceForcing, trackTemperatureAt, trackTemperatureSeries, warmest } from './track-temperature.ts';

const T0 = 1_795_748_400; // a midnight, local
/** Two days of a fair-weather cycle: sun from 6 h to 18 h peaking at `peakWm2`. */
function days(airC: number, peakWm2: number, windKmh: number, cloudPct: number): SurfaceForcing[] {
  return Array.from({ length: 49 }, (_, i) => ({ timeSec: T0 + i * 3600, airC, shortwaveWm2: Math.max(0, peakWm2 * Math.sin((Math.PI * ((i % 24) - 6)) / 12)), windKmh, cloudPct }));
}
const at = (series: ReturnType<typeof trackTemperatureSeries>, hour: number): number => trackTemperatureAt(series, T0 + 86_400 + hour * 3600)?.trackC ?? Number.NaN;

describe('trackTemperatureSeries', () => {
  it('full sun, 30 °C air, light wind: the track peaks well above the air, an hour or so after noon', () => {
    const series = trackTemperatureSeries(days(30, 1000, 7, 0));
    const peak = warmest(series, T0 + 86_400, T0 + 2 * 86_400);
    expect(peak?.trackC).toBeGreaterThan(50);
    expect(peak?.trackC).toBeLessThan(70);
    const hour = ((peak?.timeSec ?? 0) - T0 - 86_400) / 3600;
    expect(hour).toBeGreaterThanOrEqual(12);
    expect(hour).toBeLessThanOrEqual(14.5);
  });

  it('at night, with no sun, the track is within a few degrees of the air', () => {
    const series = trackTemperatureSeries(days(22, 900, 10, 20));
    expect(Math.abs(at(series, 3) - 22)).toBeLessThan(4);
  });

  it('more wind cools the track; clouds over a night keep it warmer', () => {
    expect(at(trackTemperatureSeries(days(28, 900, 30, 0)), 13)).toBeLessThan(at(trackTemperatureSeries(days(28, 900, 5, 0)), 13));
    expect(at(trackTemperatureSeries(days(20, 0, 5, 100)), 3)).toBeGreaterThan(at(trackTemperatureSeries(days(20, 0, 5, 0)), 3));
  });

  it('needs at least two hours', () => {
    expect(trackTemperatureSeries(days(25, 0, 5, 0).slice(0, 1))).toEqual([]);
  });
});

describe('model pieces', () => {
  it('a clear sky is far colder than the air; an overcast one is the air', () => {
    expect(skyTemperatureK(25, 0) - 273.15).toBeLessThan(15);
    expect(skyTemperatureK(25, 100) - 273.15).toBeCloseTo(25, 5);
  });
  it('no net heat when everything sits at the air temperature under cloud, without sun', () => {
    expect(netHeatFlux(20, { airC: 20, shortwaveWm2: 0, windKmh: 10, cloudPct: 100 }, 20)).toBeCloseTo(0, 6);
  });
  it('sunlight is placed at the middle of the hour it averages', () => {
    const hours: SurfaceForcing[] = [{ timeSec: 3600, airC: 20, shortwaveWm2: 0, windKmh: 0, cloudPct: 0 }, { timeSec: 7200, airC: 22, shortwaveWm2: 800, windKmh: 0, cloudPct: 0 }];
    expect(forcingAt(hours, 5400).shortwaveWm2).toBe(800);
    expect(forcingAt(hours, 5400).airC).toBe(21);
  });
});
