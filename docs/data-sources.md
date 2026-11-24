# Data sources and how far to trust them

Checked on 2026-11-23. This is a summary for decisions, not legal advice.

## The chain

```
F1 live-timing feed (Formula One Management; what the official timing screens and app show)
  → FastF1 (open-source Python library, unofficial; reads that feed after each session)
    → TracingInsights/<year> (community repo on GitHub, Apache-2.0; FastF1 output as JSON, ~30 min after a session)
      → Racecraft pipeline (.cache/ → data/) → pages
```

- **Origin is official, access is not.** The numbers come from F1's own timing system (the same
  feed as the official live timing). Neither FastF1 nor TracingInsights is affiliated with F1; both
  say so. There is no public, documented, licensed F1 API behind this.
- **TracingInsights** publishes the 2026 files under Apache-2.0. That licence covers their files and
  processing; it cannot grant rights F1 holds over the underlying timing data.
- **Formula 1's own terms** treat results and timing data as F1 intellectual property and allow
  limited personal / educational, non-commercial use.

## What this means for Racecraft

| Use | Status |
| --- | --- |
| Personal analysis (today) | Fine: public data, non-commercial, credited on every page |
| Sharing images/clips on social media, unmonetised | Low risk in practice (common in the F1 data community), same caveat as above |
| A public site with ads, paid tiers, or selling data/analysis | **Not covered.** Needs a licensed source (F1 data partners) or explicit permission |

## Publishing as open source, non-monetised (asked 2026-11-23)

Short answer: low risk, not zero. This is the same footing as FastF1, TracingInsights' own site and
many public F1-data projects. What keeps it low:

- **The code is yours** and can be open source under any licence you choose (changing LICENSE is an
  owner decision: ADR 0008). Apache-2.0 or MIT match the data's Apache-2.0; AGPL-3.0 matches Marksage.
- **The repo holds no F1 data**: `data/` and `.cache/` are gitignored. The deployed site does serve
  derived numbers and per-race telemetry JSON (`/data/telemetry/…`), which is a redistribution of
  processed timing data. Keep it non-commercial and credited.
- **No F1 or team branding**: no logos, official F1 typeface, photos or team marks. Driver names,
  results and team colours as plain hex are facts. "Racecraft" does not use an F1 mark.
- **Disclaimer on every page** (footer): unofficial, no ties to F1/FIA/teams, numbers are analysis.
- **Be ready to comply**: put a contact (GitHub issues or e-mail) in the footer and README; if F1
  asks, take the telemetry endpoints down first.
- **LinkedIn**: post your own screenshots and code; avoid F1 imagery in the post itself.

Anything with money attached (ads, sponsors, paid tiers, selling exports) changes the answer: see the
table above. This is a risk summary, not legal advice.

## Reliability (accuracy, not licence)

- Lap times, positions, pit timing, compounds and race-control messages come straight from the
  timing feed: as reliable as the official screens, with known glitches (pit-lane times of a few
  seconds or a garage visit — flagged as anomalies; see docs/methods.md).
- Car telemetry (speed, throttle, brake, gear, x/y/z) is the **public** feed: sampled at a few Hz,
  interpolated by FastF1, and sometimes corrupt (Hungary 2026 distance channel, Monaco's missing
  positions). Racecraft gates it and says when a duel or relief is unreliable.
- Elevation is derived from car position z, not surveyed: good for relative shapes (crest vs
  compression, ~1 m between laps), not a survey-grade altitude.
- **Position x/y cannot show racing lines.** Measured 2026-11-23 on cached laps (Hungary
  qualifying, Spain race): the lateral distance between different drivers' laps is a median of
  0.06 m, p90 0.3 m, p99 under 2 m, while real lines differ by metres. The feed places every car on
  (almost) the same path; a FastF1 maintainer describes it the same way, and TracingInsights quotes
  ±2–3 m precision. So x/y are good for *where along the lap* a car is, not *where across the
  track*. Any "racing line" overlay from this data would be the feed's path plus noise.
- **No aerodynamic data exists in the public feed** (no wing settings, ride height, loads or
  downforce). Speed, throttle, brake, gear, RPM and DRS can show the *effects* of a setup (top speed
  vs minimum speed in fast corners), not the aerodynamics. Car data is sampled every ~0.24 s
  (~20 m at 300 km/h), so time differences between drivers inside one corner are meaningful at
  roughly the 0.05 s level, not in milliseconds. The `acc_x/acc_y` channels are derived by
  TracingInsights from speed and the path, not measured.
- Qualifying comes from the same Grand Prix's `Qualifying/session_laptimes.json`; its `qs` column
  says which part (Q1/Q2/Q3) each lap belongs to. There is no results or grid file upstream.
- Everything else on the pages (insights, switch windows, what-if, physics) is **our analysis** of
  that data, with the methods and limits in docs/methods.md. It is not official.

## Sources
- FastF1 README and docs (docs.fastf1.dev): "uses data from F1's live timing service"; unofficial notice.
- TracingInsights/2026 README and docs (mintlify.com/TracingInsights/2026): FastF1-based, Apache-2.0, not affiliated.
- formula1.com legal notices and guidelines: timing data and statistics as F1 IP; non-commercial use only.
