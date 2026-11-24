// Quick-search index per locale, fetched by the search dialog the first time it opens.
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { LOCALES } from '../../../i18n/locales.ts';
import { searchIndex } from '../../../lib/search-index.ts';

export const getStaticPaths = (() => LOCALES.map((locale) => ({ params: { locale }, props: { locale } }))) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props: { locale } }) =>
  new Response(JSON.stringify(await searchIndex(locale)), { headers: { 'Content-Type': 'application/json' } });
