// Static JSON endpoint with one race's telemetry traces, fetched by the duel island on demand.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { races } from '../../../../lib/data.ts';
import type { TelemetryPayload } from '../../../../islands/TelemetryDuel.tsx';

export const getStaticPaths = (async () => {
  return (await races()).flatMap((entry) => {
    const telemetry = entry.debrief.telemetry;
    if (telemetry === null || telemetry.unreliable) return [];
    return [{ params: { year: entry.year, race: entry.slug }, props: { telemetry } }];
  });
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props: { telemetry } }) => {
  const payload: TelemetryPayload = { stepM: telemetry.stepM, distanceM: telemetry.distanceM, drivers: telemetry.drivers, path: telemetry.path };
  return new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/json' } });
};
