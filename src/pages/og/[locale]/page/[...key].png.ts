// Link-preview card per page and locale (src/lib/page-cards.ts), rendered at build time with Satori + resvg.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { LOCALES } from '../../../../i18n/locales.ts';
import { pageCards } from '../../../../lib/page-cards.ts';
import { renderCardImage } from '../../../../lib/share-image.ts';

export const getStaticPaths = (async () => {
  const perLocale = await Promise.all(LOCALES.map(async (locale) => ({ locale, cards: await pageCards(locale) })));
  return perLocale.flatMap(({ locale, cards }) => cards.map((card) => ({ params: { locale, key: card.key }, props: { card } })));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props: { card } }) => {
  const png = await renderCardImage(card);
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
