# 0014 — Race analysis rules added in the 2026-11-24 round

Status: proposed (2026-11-24), except where marked as Pablo's.

## Context
Several analyses had to pick a rule the data does not dictate. Each is tested and described in
docs/methods.md; this records the choice and the alternatives.

## Decisions
- **Qualifying position** (Pablo: qualifying order, not the grid): from the feed's `qs` column, not
  session-status times; entrants with no qualifying lap rank last.
- **Switch windows** (Pablo: field median): gaps relative to the per-lap field median. Checked first
  that a leader reference cancels in "net gain"; the change fixes the leader's trend (0 by
  construction before). Net gains moved by a median 0.9 s.
- **Stops "under SC/VSC"**: the in-lap's status only (pit entry ends the in-lap). Alternative — either
  lap — mislabelled green stops just before an SC (Mexico City 2026).
- **Post-race penalties**: time penalties issued minus "PENALTY SERVED" are added to lead-lap finishers
  and re-ranked. Disqualifications and reversals are not in the feed and are not guessed.
- **Timing glitches**: a finisher whose gap exceeds a car behind by > 1 s has the gap withheld.
- **Tyre wear**: fuel correction 0.03 s/kg × allowance ÷ laps; same for everyone, so the order never
  depends on it; negative slopes are shown and explained, not clipped.
- **Race control**: a fixed list of kinds; track limits, flags and "NOTED" messages left out.

## Consequences
Changing a rule changes published numbers: bump the debrief schema and supersede this ADR.
