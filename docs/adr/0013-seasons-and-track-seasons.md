# 0013 — Several seasons for debriefs, one season for the lab

Status: proposed (2026-11-24). "Previous seasons = 2025 only" is Pablo's.

## Context
Adding 2025 doubles races. Track pages (the lab) are per circuit; most circuits barely change between
seasons, and each track page is the heaviest page type.

## Decision
- `EVENTS_BY_YEAR` and `SEASONS` in `src/pipeline/source/calendar.ts`; `npm run data` builds every
  season, `--year` limits it; `report.json` lists `years` and `<year>/<event>` entries.
- `TRACK_SEASONS = [2026]`: lab pages for the current season only.
- Tyre wear needs each season's race fuel allowance (`RACE_FUEL_KG`); a season without one gets no
  tyre-wear section rather than a guessed correction.

## Consequences
- 140 pages; a circuit raced only in 2025 (Imola, Jeddah) has a debrief but no lab page.
- A new season = calendar + fuel allowance + PT-BR event names (a test checks the names).
