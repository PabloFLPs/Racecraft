# 0012 — Share images rendered at build time (layout, fonts, URLs)

Status: proposed (2026-11-24). The tool choice — Satori + @resvg/resvg-js at build time — is Pablo's.

## Context
Each race page needs an Open Graph image. Satori reads TTF/OTF/WOFF (not WOFF2) and has no CSS
variables or `font-stretch`; the web layer may not import `node:*` (ADR 0002).

## Decision
- `src/lib/share-image.ts` renders 1200×630: kicker, GP name, circuit line, the first insight, the
  race strip with SC/VSC/red periods, the winner's stints, the disclaimer. Dark tokens as literal hex.
- Fonts: static Archivo 400/800 WOFF from `@fontsource/archivo` (build-only), imported with Vite's
  `?inline`, so no `node:fs` in the web layer.
- `/og/<locale>/<year>/<slug>.png`; `og:image` is absolute from `site` in astro.config.ts.

## Consequences
- Build time ~5 s → ~10 s for 2026 (~20 s with 2025). Three build-only devDependencies.
- Until deploy, `site` is the placeholder `racecraft.local`, so shared links show no image.
- No F1 or team marks; the Latin Archivo cut has no arrows (lists use "›").

## Addendum (2026-11-27) — every page has a link preview
Pablo asked for WhatsApp/LinkedIn previews everywhere. Pages without a race strip get a card
(`renderCardImage`: kicker, title, subtitle, track outline when the page has one) at
`/og/<locale>/page/<key>.png`, the key being the path without the locale (`src/lib/page-cards.ts`);
`Base.astro` defaults every page to its card. Every page now also has `og:url`, a canonical link,
`og:site_name`, `og:locale` (+ alternate), `og:image:type/width/height/alt` and `twitter:*`. The site URL
is `https://racecraft-page.vercel.app` (astro.config.ts). Proposed: card text = the page's own title and
description helpers; the relief card uses a short length/altitude line.
