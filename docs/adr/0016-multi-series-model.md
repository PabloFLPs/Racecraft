# 0016 — Multi-series model: one `Debrief` with a `series` field, experiment-only routes

Status: proposed (2026-11-24). D1 and D2 had no answer from Pablo when the round started, so the
handoff defaults are applied.

## Context
Racecraft is F1-only: `RaceSession` and `Debrief` (`src/core/race/types.ts`) assume a telemetry feed,
tyre compounds, race control, qualifying from the same feed and FIA-style penalties. The first
non-F1 series (Stock Car Pro Series, Curvelo 2026 round 1) only has official timing sheets:
per-lap times, S1–S3, a speed column, pit laps and the classification (ADR 0017). GT World
Challenge would add cars shared by several drivers and classes (ADR 0019).

## Options
1. **Generalise `Debrief`**: add `series: 'f1' | 'stock-car' | 'gtwc'`; blocks that need telemetry,
   compounds or race control are nullable or empty for other series. One page template, one schema.
2. **A separate `TimingDebrief`** that shares the timing-only analyses with F1, plus its own pages.
   Cleaner types, but two schemas and two page trees, and every shared component is typed twice.
3. **A plug-in per series** with its own types and pages. The most freedom and the most duplication.

## Decision (default D1, D2)
- Option 1. `series` is added at the top level of `Debrief` (`Debrief.series`), and the
  analyses are split into **timing-only** (classification, lap chart, lap times, gaps, stints from pit
  laps, sectors, best lap per stint, slow-lap/SC estimate, stint-age pace drop) and **F1-only**
  (compound pace, tyre wear with compounds, race control, telemetry blocks, qualifying from the feed,
  penalties). Timing-only analyses read a minimal `TimingSession` port, not `RaceSession`.
- F1 datasets stay byte-identical apart from the new field: **`DEBRIEF_SCHEMA_VERSION` 13 → 14**, and
  a regression test compares a 2026 F1 debrief built with and without the change, minus `series`.
- URLs (D2): every F1 URL is unchanged. Stock Car lives at `/stock-car/<year>/<round-slug>/<race-slug>/`
  — `/stock-car/2026/curvelo-1/corrida-1/` and `.../corrida-2/` — with PT-BR slugs in both locales,
  and the English pages under the existing `/en/` prefix.
- Experiment routes are built only when `RACECRAFT_EXPERIMENTS=1` (ADR 0017, D3).

## Consequences
- A `series` check guards each F1-only section on the page; components that make sense for any
  series (positions, gaps, lap times, sectors, stints) are reused.
- Stock Car-only facts (inverted sprint grid, the slow-lap estimate) are new optional blocks, null
  for F1, so F1 output does not change beyond `series`.
- If a series later needs a very different shape (GTWC: car ≠ driver), ADR 0019 decides whether it
  extends this model or moves to option 2. Changing this decision means a new ADR.

## Addendum (phase B, 2026-11-24)

- Schema 15: `timingOnly` gains `race` (round, sprint/main), `startOrder` (car codes at the start, from
  the source's lap chart) and `lapCountMismatches`. F1 datasets don't change (no `timingOnly`; the
  São Paulo hash test still passes).
- `buildTimingDebrief` (application layer) fills the F1-only blocks with empty lists or null and uses
  `UNKNOWN` as the compound everywhere; the pages show no compound UI.
- The Stock Car page is its own template (`src/pages/[...locale]/stock-car/…`), reusing `Section`,
  `SectionNav`, `LapExplorer` (with `neutralEstimated`, which labels the bands "provável SC") and
  `StintChart` (all bars neutral).
