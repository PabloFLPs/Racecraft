// Static JSON endpoint with one race's telemetry traces, fetched by the duel island on demand.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { races } from '../../../../lib/data.ts';
import type { TelemetryPayload } from '../../../../islands/TelemetryDuel.tsx';

export const getStaticPaths = (async () => {
  return (await races()).flatMap((entry) => {
    const telemetry = entry.debrief.telemetry;
    if (telemetry === null || telemetry.unreliable) return [];
    return [{ params: { year: entry.year, race: entry.slug }, props: { telemetry, stints: entry.debrief.stints } }];
  });
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props: { telemetry, stints } }) => {
  // The lap menu for the "any lap" picker: the best lap plus each other stint's best (traces fetched per driver).
  const stintOf = (driver: string, lap: number): number => stints[driver]?.find((stint) => stint.fromLap <= lap && lap <= stint.toLap)?.stint ?? 0;
  const lapMenu = Object.fromEntries(Object.entries(telemetry.drivers).map(([driver, best]) => [driver, [
    { lap: best.lap, stint: stintOf(driver, best.lap), lapTimeSec: best.lapTimeSec, compound: best.compound, best: true },
    ...(telemetry.stintLaps[driver] ?? []).map((trace) => ({ lap: trace.lap, stint: trace.stint, lapTimeSec: trace.lapTimeSec, compound: trace.compound, best: false })),
  ].sort((a, b) => a.lap - b.lap)]));
  const payload: TelemetryPayload = { stepM: telemetry.stepM, distanceM: telemetry.distanceM, drivers: telemetry.drivers, path: telemetry.path, lapMenu };
  return new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/json' } });
};
