// The quick-search index for one locale, served as /data/search/<locale>.json (fetched when search
// opens, so it never weighs on the page HTML).
import type { SearchItem } from '../islands/QuickSearch.tsx';
import { circuitName, eventName } from '../i18n/events.ts';
import { i18n } from '../i18n/index.ts';
import { localePath, type Locale } from '../i18n/locales.ts';
import { races, tracks } from './data.ts';

export async function searchIndex(locale: Locale): Promise<SearchItem[]> {
  const { t } = i18n(locale);
  return [
  ...(await races()).toReversed().map((entry) => {
    const name = eventName(locale, entry.debrief.meta.eventName);
    return { kind: 'race' as const, title: name.full, detail: `${entry.year}`, href: localePath(locale, `/debrief/${entry.year}/${entry.slug}/`), keywords: `${name.short} ${entry.debrief.meta.eventName} ${entry.debrief.meta.circuitName} ${circuitName(locale, entry.debrief.meta.circuitName)} debrief` };
  }),
  ...(await tracks()).map((entry) => ({ kind: 'track' as const, title: circuitName(locale, entry.track.meta.circuitName), detail: eventName(locale, entry.track.meta.eventName).short, href: localePath(locale, `/lab/${entry.year}/${entry.slug}/`), keywords: `${entry.track.meta.eventName} lab relevo elevation` })),
  { kind: 'page', title: t.site.nav.debrief, detail: '', href: localePath(locale, '/debrief/'), keywords: 'races corridas season temporada' },
  { kind: 'page', title: t.site.nav.lab, detail: '', href: localePath(locale, '/lab/'), keywords: 'tracks pistas' },
  { kind: 'page', title: t.glossary.title, detail: '', href: localePath(locale, '/glossary/'), keywords: 'glossary glossário termos terms' },
];
}
