// Share image per race and locale (ROADMAP 2.6), rendered at build time with Satori + resvg.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { i18n } from '../../../../i18n/index.ts';
import { LOCALES } from '../../../../i18n/locales.ts';
import { races, driverLookup } from '../../../../lib/data.ts';
import { debriefView, storyText } from '../../../../lib/debrief-view.ts';
import { renderShareImage, SHARE_SEPARATOR } from '../../../../lib/share-image.ts';

export const getStaticPaths = (async () => {
  const entries = await races();
  return LOCALES.flatMap((locale) => entries.map((entry) => ({ params: { locale, year: entry.year, race: entry.slug }, props: { locale, debrief: entry.debrief } })));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props: { locale, debrief } }) => {
  const lang = i18n(locale);
  const { t } = lang;
  const view = debriefView(debrief, lang);
  const { name } = driverLookup(debrief);
  const winnerStints = debrief.stints[view.winner.driver] ?? [];
  const png = await renderShareImage({
    kicker: t.debrief.shareImage.kicker(debrief.meta.year),
    title: view.fullName,
    subtitle: view.subtitle,
    headline: storyText(view.insights, 1)[0] ?? '',
    totalLaps: view.totalLaps,
    phases: debrief.phases,
    neutral: view.neutral,
    winnerStints,
    winnerLine: t.debrief.shareImage.winner(name(view.winner.driver), winnerStints.map((stint) => t.tyres.compound[stint.compound]).join(SHARE_SEPARATOR)),
    footer: t.debrief.shareImage.footer,
  });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
