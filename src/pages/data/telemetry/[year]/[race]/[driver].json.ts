// Static JSON endpoint with one driver's best lap per stint (ROADMAP 2.2), fetched by the duel island
// only when the reader picks a lap other than the best one.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { races } from '../../../../../lib/data.ts';
import type { StintLapsPayload } from '../../../../../islands/TelemetryDuel.tsx';

export const getStaticPaths = (async () => {
  return (await races()).flatMap((entry) => {
    const telemetry = entry.debrief.telemetry;
    if (telemetry === null || telemetry.unreliable) return [];
    return Object.entries(telemetry.stintLaps).map(([driver, laps]) => ({ params: { year: entry.year, race: entry.slug, driver }, props: { laps } }));
  });
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props: { laps } }) => {
  const payload: StintLapsPayload = { laps };
  return new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/json' } });
};
