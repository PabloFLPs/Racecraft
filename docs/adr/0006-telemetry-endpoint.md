# 0006 — Telemetry traces served as static JSON fetched on demand

Status: proposed.

## Context
The duel needs every driver's trace (~120 KB per race). As island props it would be serialised into
the HTML of both locales and parsed even by readers who never scroll to the duel.

## Decision
A static endpoint (`src/pages/data/telemetry/[year]/[race].json.ts`) emits one JSON per race; the
`TelemetryDuel` island fetches it when it becomes visible (`client:visible`), with abort on unmount
and an explicit error state.

## Consequences
- The ≈ 120 KB of traces stay out of the race HTML (≈ 265 KB today), at the cost of a brief "Loading telemetry…" in the duel.
- Other island props (positions, gaps, lap times) are still inline; compacting them is a ROADMAP item.
