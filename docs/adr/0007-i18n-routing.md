# 0007 — PT-BR at the root, English under /en/, typed message parity

Status: accepted (Pablo, 2026-11-23: "PT-BR + EN, i18n from day one").

## Decision
Astro i18n with `defaultLocale: 'pt-br'`, `prefixDefaultLocale: false`. One page file per route with a
`[...locale]` rest parameter (`undefined` → PT-BR, `en` → English). Messages: `pt-br.ts` is the
source, `en.ts` is typed as `Messages` so a missing key fails `tsc`. Numbers and dates through `Intl`.

## Consequences
- Islands bundle both message files today: the shared chunk that holds them is 32 KB (12 KB gzipped). Splitting per locale is a ROADMAP item.
- `<link rel="alternate" hreflang>` and a language switch that keeps the current page.
