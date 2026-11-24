# 0011 — Quick-search index as a static JSON per locale

Status: proposed (2026-11-24).

## Context
The search index was serialised into every page as island props (~1.5 KB gz) and grows with each
race and season (2025 doubled it). Pages have a 50 KB gz budget (`npm run size`).

## Options
1. Keep it inline — simplest, costs every page forever.
2. `/data/search/<locale>.json`, fetched the first time the dialog opens (chosen).
3. A search service — not static, out of scope.

## Decision
Option 2 (`src/lib/search-index.ts`, `src/pages/data/search/[locale].json.ts`). The island hydrates on
load so Ctrl+K works at once; an Enter typed before the index arrives is kept and applied.

## Consequences
- −1.5 KB gz on every page; the first search waits for one small request.
- Offline after first load only if the browser cached the JSON.
