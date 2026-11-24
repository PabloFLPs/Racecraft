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
