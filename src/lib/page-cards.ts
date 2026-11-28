// Link-preview cards (WhatsApp, LinkedIn, X…): one 1200×630 PNG per page without a race strip, at
// /og/<locale>/page/<key>.png. A page's key is its path without the locale prefix and the slashes
// ("lab/2026/belgian"; the home page is "home"). Titles and subtitles come from the same helpers the
// pages use, so the card says what the page says. F1 race pages keep their own image (og/[year]/[race]).

import { i18n, type I18n } from '../i18n/index.ts';
import { circuitName, eventName } from '../i18n/events.ts';
import type { Locale } from '../i18n/locales.ts';
import type { Debrief } from '../core/race/types.ts';
import type { CardImageInput } from './share-image.ts';
import { races, tracks } from './data.ts';
import { reliefPages, stockCarRaces } from './experiments.ts';
import { notSoStockSessions } from './not-so-stock.ts';

export interface PageCard extends CardImageInput {
  readonly key: string;
}

/** The share image path of a page key (see the module comment). */
export function cardImagePath(locale: Locale, key: string): string {
  return `/og/${locale}/page/${key}.png`;
}

/** Page key from a pathname: "/en/lab/2026/belgian/" → "lab/2026/belgian"; "/" → "home". */
export function pageKey(pathname: string): string {
  const parts = pathname.split('/').filter((part) => part !== '');
  const rest = parts[0] === 'en' ? parts.slice(1) : parts;
  return rest.length === 0 ? 'home' : rest.join('/');
}

/** Title and subtitle of a Stock Car race page (shared with the page). */
export function stockCarHeading(debrief: Debrief, lang: I18n): { readonly title: string; readonly subtitle: string } {
  const { t, f } = lang;
  const timing = debrief.timingOnly;
  if (timing === undefined) throw new Error(`${debrief.meta.eventName}: Stock Car dataset without timingOnly`);
  const meta = debrief.meta;
  const title = `${t.stockCar.kind[timing.race.kind]} · ${meta.circuitName.split(', ').at(-1) ?? meta.circuitName} ${meta.year}`;
  return { title, subtitle: t.stockCar.subtitle(timing.race.round, meta.circuitName, f.date(meta.dateIso), meta.totalLaps ?? 0) };
}

export async function pageCards(locale: Locale): Promise<PageCard[]> {
  const lang = i18n(locale);
  const { t } = lang;
  const k = t.site.share.kicker;
  const footer = t.site.share.footer;
  const card = (key: string, kicker: string, title: string, subtitle: string, outline?: CardImageInput['outline']): PageCard =>
    ({ key, kicker, title, subtitle, footer, ...(outline === undefined ? {} : { outline }) });

  const cards: PageCard[] = [
    card('home', k.site, t.site.name, t.site.description),
    card('debrief', k.debrief, t.debriefIndex.title, t.debriefIndex.lede),
    card('lab', k.lab, t.labIndex.title, t.labIndex.lede),
    card('glossary', k.glossary, t.glossary.title, t.glossary.lede),
    card('experimentos', k.experiments, t.experiments.title, t.experiments.lede),
    card('stock-car', k.stockCar, t.stockCar.index.title, t.stockCar.index.lede),
  ];
  for (const year of new Set((await races()).map((entry) => entry.year))) {
    cards.push(card(`debrief/${year}/temporada`, k.debrief, t.season.title(year), t.season.lede));
  }
  for (const { year, slug, track } of await tracks()) {
    const { meta, profile } = track;
    cards.push(card(`lab/${year}/${slug}`, k.lab, circuitName(locale, meta.circuitName), t.lab.subtitle(eventName(locale, meta.eventName).full, meta.session), { x: profile.mapX, y: profile.mapY }));
  }
  for (const entry of await stockCarRaces()) {
    const heading = stockCarHeading(entry.debrief, lang);
    cards.push(card(`stock-car/${entry.id}`, k.stockCar, heading.title, heading.subtitle));
  }
  for (const { slug, page } of await reliefPages()) {
    const { relief } = page;
    const lat0 = relief.latitude[0] ?? 0;
    const cos = Math.cos((lat0 * Math.PI) / 180);
    cards.push(card(`circuitos/${slug}`, k.relief, t.relief.title(page.meta.circuitName), t.relief.card(lang.f.num(relief.lengthM / 1000, 2), lang.f.num(relief.stats.minM, 0), lang.f.num(relief.stats.maxM, 0)), { x: relief.longitude.map((lon) => lon * cos), y: relief.latitude }));
  }
  const cristais = (await reliefPages()).find(({ slug }) => slug === 'curvelo-completo');
  if (cristais !== undefined) {
    const { relief } = cristais.page;
    const cos = Math.cos(((relief.latitude[0] ?? 0) * Math.PI) / 180);
    cards.push(card('circuito-dos-cristais', k.relief, t.cristais.title, t.cristais.subtitle, { x: relief.longitude.map((lon) => lon * cos), y: relief.latitude }));
    cards.push(card('circuito-dos-cristais/radar', k.weather, t.cristais.radar.title, t.cristais.radar.page.lede, { x: relief.longitude.map((lon) => lon * cos), y: relief.latitude }));
  }
  const sessions = await notSoStockSessions();
  if (sessions.length > 0) cards.push(card('not-so-stock', k.notSoStock, t.notSoStock.index.title, t.notSoStock.index.lede));
  for (const entry of sessions) {
    const heading = t.notSoStock.heading(entry.session.meta.eventName, lang.f.date(entry.session.meta.dateIso));
    cards.push(card(`not-so-stock/${entry.id}`, k.notSoStock, heading.title, heading.subtitle));
  }
  return cards;
}
