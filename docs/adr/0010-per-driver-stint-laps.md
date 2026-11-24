# 0010 — Stint laps served per driver, lap menu in the main telemetry file

Status: proposed (2026-11-24). "Best lap per stint" itself was decided by Pablo.

## Context
The duel on any lap (ROADMAP 2.2) adds ~2 laps per driver: ~45 more traces per race (~5 KB each).
ADR 0006 keeps traces out of the HTML; the question is how to ship the extra ones.

## Options
1. Add them to the main `/data/telemetry/<y>/<slug>.json` — one request, but the file grows ~3× for a
   feature most readers never open.
2. One file per driver (`/data/telemetry/<y>/<slug>/<DRV>.json`) fetched when that driver's lap
   picker is used; the main file carries only a small lap menu (lap, stint, time, compound) (chosen).
3. One file per lap — more requests, no benefit at this size.

## Decision
Option 2. The traces live in `Debrief.telemetry.stintLaps` (schema v5) and use the best laps' grid
and gates (`stintLapTrace`). A link can name a lap: `?duel=NOR.30-VER`; a lap the menu lacks is
dropped from the URL.

## Consequences
- `data/` grows (~2× per race); `dist/data/telemetry` ~6.7 MB for 2026.
- A stint lap that fails a gate is silently not offered (the best lap always is).
