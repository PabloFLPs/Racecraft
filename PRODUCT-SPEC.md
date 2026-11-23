# Product spec

## Who it is for

1. **Pablo, first.** A personal tool to understand each race and each circuit, and to learn Astro.
2. **F1 fans and creators/journalists** (e.g. PT-BR post-race videos): numbers and visuals they can
   quote or post a few hours after the chequered flag.
3. **Sim racers**: why the braking point moves from corner to corner, with real elevation.

## Jobs

| Job | Feature |
| --- | --- |
| "What happened in this race, in 30 seconds?" | Race strip + summary (insights) + KPIs |
| "Who won or lost the strategy game, and why?" | Strategy chart, pit-stop battles, switch windows, what-if |
| "Where is driver B faster than driver A?" | Telemetry duel for any two drivers |
| "I need an image for my post/video now." | PNG, 9:16 story image and text export per section |
| "What does this hill do to my braking?" | Lessons 1–2, zone readings, challenge on the real profile |

## Feature requirements (v0.7)

**Debrief page** (`/debrief/<year>/<race>/`, `/en/…`)
- Must render for every published race of the season with the same method; a race whose data cannot
  be analysed fails `npm run data` loudly instead of publishing a broken page.
- Summary: 3–12 facts, most important first, worded per locale; every number traceable to a method in `docs/methods.md`.
- Duel: any pair among drivers with usable telemetry; drivers left out are listed with the reason;
  an unreliable race says so instead of drawing a wrong comparison.
- Switch windows: flagged when neutralised; "not enough data" when the switch happens before a trend exists.
- Exports work without a server: PNG of the section, 1080×1920 story, copied text.

**Elevation lab page** (`/lab/<year>/<track>/`, `/en/…`)
- Profile from ≥ 2 consistent laps (spread ≤ 1 m), else Qualifying, else the track is not published.
- 3D view optional: without WebGL the page still teaches (profile, lessons, zones, challenge).
- Challenge results persist per browser when storage is available, and the challenge works when it is not.

**Both**
- PT-BR and English; every page reachable in both; language switch keeps the page.
- axe: no serious or critical violations on desktop and mobile; keyboard reachable controls.
- Static hosting; no tracking; no account.

## Non-goals (for now)

- Live timing during a session; predictions; betting-style odds.
- An "ideal racing line" (needs track edges, which the data does not have).
- User accounts, comments, payments.
- Official F1 branding or images.

## Constraints

- Data: TracingInsights (Apache-2.0), produced with FastF1, credited on every page. The licensing of
  the original timing data for paid use is unresolved: no paid features before a review.
- Unofficial project: no F1/FIA/team marks.

## Success, for this phase

Pablo uses it after Qatar (2026-11-29) and Abu Dhabi (2026-12-06) without editing code: `npm run data`,
`npm run build`, and the pages are right. Validation ideas from the MVP (send to 3–5 creators; post a
30–60 s lab clip in sim-racing communities) stay in ROADMAP §4.
