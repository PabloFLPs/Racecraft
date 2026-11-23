# 0009 — Corner classes and the setup fingerprint's reference

Status: proposed (thresholds). The reference (field median) was decided by Pablo on 2026-11-23.

## Context
The setup fingerprint (ROADMAP 2.11) sums time gained or lost per type of corner. It needs a rule
that sorts each corner marker of `corners.json` into slow / medium / fast, and a rule for markers the
cars take flat out. The public feed has no aero data and car data every ~0.24 s
(docs/data-sources.md, Reliability), so the rule must work on speed alone and the times can't be
finer than ~0.05 s.

## Options
1. Fixed speed bands on the **field-median** minimum speed of each corner (chosen).
2. Bands relative to each track (terciles of its corners): every track gets all three classes, but
   "fast" at Monaco would mean ~120 km/h and the classes would not compare across races.
3. Lateral acceleration (`acc_y`): derived by TracingInsights from speed and the path, not measured,
   and the path is the shared feed path — rejected.

## Decision
- Segment per corner marker: halfway to each neighbour, at most 150 m either side.
- Minimum speed of the segment on the field-median speed trace (median of every comparable best lap,
  10 m grid).
- **Slow** ≤ 120 km/h < **medium** ≤ 200 km/h < **fast**. Checked on the 2026 races: medians cluster
  at 70–130, 140–210 and 230–300 km/h, so the bands split the clusters rather than cut through them.
  These bands are a proposal, not a published standard (no source is cited because none was used).
- **Flat out**: the field slows by less than 15 km/h from the highest speed in the 300 m before the
  marker → left out (e.g. Austria T2, Baku T13/T18–T20).
- A class needs ≥ 2 corners, the race ≥ 6 comparable drivers; otherwise the class (or the section)
  is not shown. Sums are rounded to 0.05 s, speeds to 1 km/h.

## Consequences
- Some tracks have no fast class (China, Monza, Mexico City in 2026): the scatter is replaced by a note.
- Corner markers come from `corners.json`; races where it is empty (Bahrain and Spain in 2026) get no
  fingerprint.
- Changing a band changes the published numbers: bump the debrief schema and write a superseding ADR.
