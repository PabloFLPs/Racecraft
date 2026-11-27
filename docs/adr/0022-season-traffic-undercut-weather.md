# 0022 — Traffic cost, undercut value, race weather and the season view

Status: proposed (2026-11-27; Pablo asked to implement ROADMAP 2.x, the methods are the agent's).

## Context
- ROADMAP 2.14 (traffic), 2.15 (undercut value), 2.17 (wear vs temperature) and the season-level view
  left open by 2.9. The feed has lap times, positions and gaps per lap, the pit battles already computed
  (ADR 0014) and a `weather.json` per session (track/air temperature samples).
- All of these are descriptive: one race, a handful of duels, ~20 cars. None separates cause from coincidence.

## Decision
- **Traffic cost** (`core/race/traffic.ts`): per stint, least squares `time = a + b·lap + c·traffic`.
  "Traffic" = under 1.0 s behind the car ahead at the start of the lap, "clear" = over 2.0 s (or leading);
  laps in between, lap 1, pit in/out laps, neutralised laps (and the one after), wet laps and laps over 7 %
  slower than the stint median are out. A stint needs 3 laps in each group; stints are combined with a
  harmonic weight. Shown when ≥ 3 drivers have a value; a value from < 5 traffic laps is marked.
- **Undercut value** (`undercutValue` in `strategy.ts`): the median of `firstStopperGainSec` over the race's
  pit battles that were not same-lap, with the range; only from 2 duels up.
- **Weather** (schema 17): median track and air temperature of the session, min/max track, sample count.
  Exact zeros are sensor dropouts and are dropped (São Paulo 2026 reads 0 °C mid-race).
- **Season view** (`application/build-season.ts`, `/debrief/<year>/temporada/`): duels won/lost and net
  seconds per driver, positions gained; per race the undercut value, the traffic median, the track
  temperature and the median wear per compound (stints of ≥ 8 laps, not drying-track); a scatter of wear
  against temperature with the table as its text version.
- **Active section in the link** (2.3): the section nav replaces the URL hash as you scroll
  (`history.replaceState`, no new history entries).

## Consequences
- Traffic is confounded when a stint's traffic laps all come first (the opening train) and its clear laps
  later: the linear trend cannot tell traffic from early-race effects. Madrid 2026 (median +1.37 s/lap) is
  the clearest case. Candidate fix, not done: require the two groups to interleave in time.
- The race page sits at exactly the 50 KB gzip budget after the traffic table; the size was recovered by
  making five scoped `<style>` blocks global and rounding chart coordinates, not by raising the budget.
- Confidence (proposed): traffic ~65 % on a single driver's value, ~75 % on a race median; undercut value
  ~80 % as a description of that race; wear vs temperature ~50 % (many factors move with temperature).
