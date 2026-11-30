# Implementation context

Dated log of decisions and why, newest first. Short entries; the ADRs hold the long form.
Who decided is stated: **Pablo** (owner) or **proposed** (implemented by the agent, awaiting review).

## 2026-11-29 — Reviews accepted; warnings, flaky test, radar, calibration, Stock Car conditions, backlog

- **Pablo:** accepted ADR 0024 (radar, all revisions), 0025 (track-temperature estimate) and the 0017
  addendum (round 6 CSV, DQ placement, wind letters). Asked to fix the npm warnings and the flaky test,
  and to implement the backlog except driver telemetry (8.9) and, if cheap, the grid sheets.
- **npm audit:** satori pins fflate 0.7.3; overridden to 0.8.3 (satori only imports inflateSync). 0 vulns.
- **Flaky test:** not flaky — two hydration races reproduced under 8 workers (the F1 click and a slider key
  landed before hydration). Tests now wait for hydration; the 3D view also draws on demand now (it redrew
  60×/s while idle). 248/248 lab runs under stress.
- **Radar (ADR 0024 rev. 4, proposed):** full screen; nearest rain read from the tiles (Universal Blue →
  dBZ), trend vs 30 min before, dashed line; legend fixed to the real scale.
- **Calibration (ADR 0025 addendum, proposed):** 35 measured days (Audace Tech) → absorptivity 0.85
  (Curvelo 0.90), wind 0.5, deep 12; MAE 3.5 °C, 82 % within ±6; LOEO RMSE 5.05 vs 5.38.
- **Stock Car "Pista e tempo" (proposed):** measured vs estimated track temperature over the race window and
  the model weather (schema 21). Needs `node scripts/fetch-chronon.ts` + `npm run data` online to show.
- **Grid sheets:** 16 own-round GRID PDFs listed and downloaded by the fetch script; the parser waits for the
  files (cloud and Mac VM can't reach the timing sites).
- **8.12 radar source:** REDEMET (Três Marias radar ~100 km away) needs DECEA permission (terms forbid
  framing their images). **8.11 relief:** every free DEM predates the track; precision note updated.

## 2026-11-28 (3) — Weather now, track temperature, radar shortcuts; round 6 race 2; DQ rows

- **Pablo:** everything in production (the "local build only" sentence was stale: the pages ship since
  2026-11-24); centre the radar on the track; a live button that pauses the loop; current weather and wind
  (speed, force, direction); a live track-temperature estimate if possible; smoother Region/Track (a "huge
  orange dot" before the track drew); "what happened to round 6's main race?".
- **Done (proposed):** ADR 0025 (Open-Meteo current + hourly; asphalt energy-balance model, ±6 °C, labelled);
  ADR 0024 revision 3 (⌖ centre, Live toggle, lines hidden during flights, HTML circuit dot).
- **Round 6 race 2:** built from the listing's laps CSV (lap PDF 404, PDF link points to round 2). CSV ≡ PDF
  on round 6's sprint (470 laps, same hash). **Pablo must run `node scripts/fetch-chronon.ts` once** (one new
  file; the cloud and the Mac VM can't reach chronon.com.br). Until then that race is skipped and reported.
- **Found and fixed:** the results parser silently dropped disqualified ("DQ") rows — rounds 1 (revision),
  3, 6 and 8. And one missing Chronon file used to block every Stock Car page; now only its race is skipped.

## 2026-11-28 (2) — Stock Car qualifying; round 1's later STJD revision

- **Pablo** ran the fetch (50 files after the qualifying links were added).
- **Done:** QF parser (tests on the real sheet), "Quali" column on every race but round 7's, the
  revision note for round 1 naming the cars that moved down (computed by comparing the two sheets).
- **Corrected:** round 1 does have STJD revisions (said otherwise on 2026-11-27).
- **Seen on the listings, not used yet:** official grid PDFs per race; an Audace Tech "Temperaturas de
  pista" page (track temperatures) — possibly the weather source the Stock Car pages lack.
- **Flaky:** `lab: the realistic model brakes earlier…` failed twice under the full suite's load and
  passes alone; not touched.

## 2026-11-28 (1) — Radar on a real map; Experimentos in three shelves

- **Pablo (5 h before the season's last Not So Stock round):** sharper rain, a real map, free zoom
  between Region and Track, an automatic, smoother loop; Experimentos split into racing / relief / weather.
- **Done:** Leaflet radar on `/circuito-dos-cristais/radar/` (ADR 0024 revision 2); hub categories.
- **Found:** RainViewer z8 tiles answer "Zoom Level Not Supported"; 512 px tiles are no sharper. The
  rain is smoothed instead, and a sharper source is ROADMAP 8.12.
- **Pablo must run `npm install`** on the Mac after pulling (new dependency: leaflet, @types/leaflet).

## 2026-11-27 (6) — Stock Car 2026: rounds 2–11

- **Pablo** ran `node scripts/fetch-chronon.ts`: 35 files, one 404 (round 6's main-race lap sheet).
- **Done:** 17 more races (19 in all); headers and winners checked against every sheet; parser fixes for
  a zero-lap car, sub-minute laps and the appended track-limits report; `results-revised` note for
  round 2 (schema 18). The candidates file is gone; `scripts/fetch-chronon.ts` now reads CHRONON_RACES.
- **Correction:** the STJD revision is round 2 (Cascavel), not round 1 as said earlier; round 1's
  results are the originals and need no note. Round 2 has no original published, so "original, with a
  note" became "revised, with a note" (proposed).

## 2026-11-27 (5) — Live rain radar; event-neutral wording

- **Pablo:** "where's the weather radar?" (it had been proposed, not built) and the full layout's wording
  made event-neutral.
- **Done (ADR 0024, proposed):** RainViewer radar island on `/circuito-dos-cristais/`, on demand, with a
  page-only CSP; coverage over Curvelo checked live. Full-layout description no longer names an event.

## 2026-11-27 (4) — Circuito dos Cristais: session weather, a circuit page, a partnership proposal

- **Pablo:** Racecraft stays free, no ads, non-commercial; weather for the 2024 session; a page about
  what Racecraft offers for Circuito dos Cristais that names no event; the partnership pitch as a document.
- **Done (ADR 0023, proposed):** core `weather/session-weather.ts`, pipeline Open-Meteo source + adapter
  (ECMWF IFS hour by hour, ERA5 as a cross-check; schema TRACK_DAY 2), a weather section on the session
  page, `/circuito-dos-cristais/` (+ `/en/`) with its share card, linked from the Experimentos hub.
- **Found:** the 2024 session (09:00–11:44) was dry at 23–26 °C in IFS, 23–28 °C in ERA5; the two disagree
  on cloud (100 % vs 47–81 %). The archive's default model for that date equals ECMWF IFS.
- **Fetched through Pablo's built-in browser** (the sandbox and the Mac VM shell cannot reach Open-Meteo;
  CI can and fetches on its own).
- **Proposal doc** (PT-BR, Claude Docs): what exists, what their data unlocks, staged asks, consent/LGPD,
  commitments. Not a site page: pitching on a public page before they agree reads presumptuous.

## 2026-11-27 (3) — ROADMAP 2.x analyses: traffic, undercut value, weather, season view

- **Pablo:** "implement all of the still-left list except Pablo's review decisions".
- **Done (ADR 0022, proposed):** active section in the URL hash (2.3); traffic cost per driver and race
  median (2.14); undercut value per race (2.15); race weather in the dataset, schema 17 (2.17); season
  page `/debrief/<year>/temporada/` with duels per driver, race by race, wear vs track temperature (2.9).
- **Found on real data:** Italy 2026 traffic median was −14 s/lap — the restart behind the safety car after
  the red flag is not flagged in the timing (laps of 158–198 s). Laps over 7 % slower than the stint
  median are now left out (test added). Madrid 2026 still reads +1.37 s/lap: traffic laps all early in
  the stint; logged in ROADMAP 2.14 as the open confounder.
- **Golden test:** schema 16 → 17; the São Paulo hash is unchanged with `weather` set aside, and the
  weather medians are asserted (24.8 °C track, zeros dropped).
- **Size:** race page back to the 50 KB budget without raising it (global styles, rounded coordinates).
- **Not done:** 2.16 clipping (no labelled cases to validate against); 2.8 LLM rephrasing (paid API, Pablo's call).

## 2026-11-27 (2) — link previews; Not So Stock demo

- **Pablo:** previews for WhatsApp/LinkedIn on every page; Not So Stock "demo with the 2024 session only"
  (for the season's last round, the next weekend); all 2026 Stock Car rounds; round-1 results stay the
  original sheets, with a note on the STJD revision.
- **Found:** TechTime timed Not So Stock and published on RaceHero, closed 2024-12-31 (results gone).
  The only public session is on MYLAPS Speedhive (2024-04-20, 35 cars, full 4.42 km layout), uploaded by
  RM Racing. Chronon is now Audace Tech; from round 8 (Curvelo, Sept) results moved to
  crono.audacetech.com.br (new names, CSV lap files). Round-1 races have post-STJD revised results (June).
- **Done:** card images for every page (`renderCardImage`, `src/lib/page-cards.ts`, `/og/<locale>/page/…`),
  `og:url`, canonical, `og:site_name`, `og:locale`, `twitter:*`; e2e checks the PNG answers. Not So Stock:
  core `track-day/session.ts` (lap kinds, runs, occupancy, class bests), application `build-track-day.ts`,
  pipeline Speedhive cache + adapter, pages `/not-so-stock/` with three server-drawn SVG charts and tables.
  ADR 0020; methods, data-sources, data-pipeline.
- **Security (ROADMAP 1.3, ADR 0021, proposed):** Astro's hashed meta CSP (scripts and `<style>` by hash,
  `style-src-attr 'unsafe-inline'` for the 486 chart style attributes) + headers in vercel.json; e2e fails
  on any violation; CI checks the live headers after deploy.
- **Relief:** distance 0 now beside the middle of the pit lane (OSM way 677318164; estimated, stated);
  a full 4.42 km layout page spliced from OSM (4,420.9 m vs 4,420 published); wording no longer assumes
  Stock Car. ADR 0018 addendum (proposed).
- **QA 5.B + lint (proposed fixes):** all seven 5.B items fixed (see ROADMAP); lint at 0 warnings, with
  `unicorn/consistent-function-scoping` off for `*.test.ts` only (test helpers stay beside their test).
- **Proposed:** thresholds 1.5× / 1.05× / 1.25× best; names exactly as published with removal on request;
  class colours from the team palette; the local cache was filled through Pablo's browser (sandbox and
  Mac VM shell cannot reach Speedhive; CI can).

## 2026-11-27 — Racecraft updates itself after each race

- **Pablo's choices:** an hourly probe rather than fixed weekend runs; re-download recent races so the
  later upstream versions land.
- **Evidence:** TracingInsights' 2026 commit log: the race lands ~1–2 h after the flag (Brazil, Mexico,
  USA, Las Vegas), a "full" commit 10–15 h later, fixes up to days later (Mexico).
- **Done:** `scripts/upstream-head.ts` (hash of each season repo's HEAD via `git ls-remote`); CI job
  `probe` hourly Fri–Tue looks the key up in the Actions cache, saved after each deploy; Thursday full
  run kept. `npm run data -- --refresh-days 10` (client option `refreshSince`, keyed on the cached
  `t0_date`; each file once per run). Tests in `client.test.ts`.
- **Proposed:** 10 days (two races of a triple-header; ~50–85 files, 6–10 MB per race); probe minute
  :17 (off the hour's queue); the Thursday run replaces the Monday one (the probe covers Monday).
- **Stock Car:** unchanged, by hand (ADR 0017 forbids guessed URLs).

## 2026-11-26 — on Vercel; CI deploys the data

- **Pablo:** deployed to https://racecraft-page.vercel.app; the live site had no data (Vercel only runs
  `npm run build` and `data/` is gitignored). He chose **GitHub Actions deploys**.
- **Done:** `ci.yml` also runs on a schedule (Mon/Thu 09:23 UTC) and by hand; on `main` with the three
  `VERCEL_*` secrets it builds through `vercel build --prod`, runs size + e2e on that build and then
  `vercel deploy --prebuilt --prod`. Without the secrets the Vercel steps are skipped. `vercel.json`
  turns off Vercel's Git deployments. New `docs/deploy.md`; ADR 0003 addendum.
- **Proposed:** twice a week rather than weekly, so the `.cache/` entry stays inside GitHub's 7-day
  eviction; one build (Vercel's CLI runs `astro build`), so the tested `dist/` is the deployed one.
- **First GitHub runs:** `tsc` failed on a fresh checkout (`.astro/types.d.ts` missing): `typecheck` now
  runs `astro sync` first. The online downloads all worked from GitHub's runners. The mobile quick-search
  test flaked: React hydrates islands in `startTransition`, so `ssr` is gone before the Ctrl+K listener
  exists; the test now presses until the dialog opens (30/30 repeated runs).
- **Theme switch lag (Pablo, on production):** reproduced on a local production build too (not
  Vercel-specific): the `.theme-switching *` rule started colour transitions on every element, ~0.2 s of
  style work on a race page (3,500 elements; 1.0–1.6 s at 4× CPU throttle). **Proposed:** the switch is
  now one `document.startViewTransition()` cross-fade (instant without support or with reduced motion):
  0.27–0.42 s at 4× throttle on the same page, lab 0.3 → 0.14 s.
- **Also:** `site` set to the real URL (share images, canonical links); `scripts/version.ts` keeps
  `package-lock.json`'s version in step, and the lock is committed. The handoff Markdown file was deleted.

## 2026-11-24 (night, 2) — Experimentos hub; documentation of the data sources

- **Pablo's choices:** one header item "Experimentos" → `/experimentos/` (Stock Car and the Curvelo
  relief as separate entries); URLs by content: Stock Car stays at `/stock-car/…`, the relief moves to
  `/circuitos/curvelo/`. Header highlight covers all three prefixes; breadcrumbs link to the hub; the
  relief and the hub get their own footer credit.
- **Docs:** README (EN/PT) gets the experiments and a "Data sources" table (what downloads, where it is
  cached, `--offline`, failures, CI on push/PR with no schedule); AGENTS.md gets the sources, the
  sandbox limit and the two pipeline packages; architecture (EN/PT) gets the extra sources and use
  cases; the CI header comment lists every download.

## 2026-11-24 (night) — Stock Car in the build, downloads, Curvelo in 3D

- **Pablo's decision:** the Stock Car pages and the relief ship with the site (ADR 0017 addendum; basis:
  an AI search answer, checked against Lei 9.610/98 art. 7 XIII § 2). `RACECRAFT_EXPERIMENTS` removed
  from the pipeline and the web layer; `/stock-car/` index and a header/footer item.
- **Downloads:** OSM (API `map`) and the GLO-30 crop (HTTP range from the AWS bucket) join the Chronon
  download, so a Mac or CI can rebuild `.cache/` from nothing. The sandboxes still can't reach them.
- **3D track:** the relief page reuses `TrackExplorer` with a no-speed mode (no speed line, braking or
  km/h; fixed 100 km/h playback, stated). Core helpers `loopGradientPct`, `reliefPlan`.
- **Schema 16:** `timingOnly.stewardsNotes` — the results sheet's "Announcements", verbatim, one per
  note (wrapped lines joined); shown under the classification.
- **e2e:** the lap-readout flake fixed in the test (focus + key retried until the readout answers).
- **Checked:** 296 unit, 135 e2e (3 skipped), heaviest page 48.1 KB gz, one build.

## 2026-11-24 (late) — multi-series round 2, phase E: QA (3 agents) and fixes

- **Content (checked against the PDFs):** 63/63 classification rows, 63/63 start positions, 1,664 chart
  cells, 84/84 stint rows, KPIs and the relief stats match. **Art. 8.2 re-checked** in the main 2026
  sporting regulation (cba.org.br, via the web reader): "Posições 1ª a 12ª: inversão dos 12 primeiros
  colocados do treino classificatório". Mandatory stops appear only for the Endurance race and the RPP.
- **Fixed:** sector note (Chronon's Ideal Lap also counts an unfinished lap: 3 cars differ); a
  drive-through is a `p` lap, so "every pit-lane visit counts" is said on the page and the F1 glossary
  popovers (tyre changes, VSC) were removed from those sections; "1 volta completada"; the not-classified
  fastest lap is marked; "classification as published on Chronon's sheet"; singular grammar in the
  ODbL note; KPI and nav wording ("Provável SC"); H1 subtitle names the circuit; the relief page links
  back to the races; taller links.
- **Fixed (shared, F1 too):** line-end labels are clamped inside the plot (they spilled below the x axis
  with a leader at 0 s or with all drivers); neutral-band labels are drawn over the lines with a halo;
  "Top 5" no longer wraps; chips are 40 px tall on touch screens; chart labels use the chip label.
- **Proposed:** team colours are fixed per round (main-race order, then sprint), so a team keeps its
  colour on both pages; teammates are keyed by team name, so the neutral-grey teams aren't drawn as
  each other's teammates; chips carry the driver's full name for screen readers.
- **Logged:** ROADMAP 5.B (sticky table column, stint chart on phones, roving tabindex, lap-time ticks and
  excluded-lap readout, light hatch, label contrast). Team names differ between the sheets for the same
  car (#24: "RTR SPORT TEAM" / "SG28 POWERED RTR"): shown as printed.
- **Checked:** flagged build: 288 unit, 135 e2e (3 skipped), heaviest page 48.1 KB gz. Unflagged build:
  no experiment pages or files, 101 e2e passed + 1 known flake (16/16 on repeat).

## 2026-11-24 (late) — multi-series round 2, phase D: GTWC spike

- **Found:** GTWC Europe 2026 publishes "Result List" / "Class Result List" PDFs (text, signed) on its
  notice board: one row per car (crew as one field, laps, total time, gap, best lap and its lap number,
  penalties in footers). No per-lap times, no sectors, no driver per lap. The results web pages have the
  classification table only; no Al Kamel public archive for GTWC Europe was found.
- **Proposed:** no parser, no model change (ADR 0019 addendum). Confidence ~75% that nothing per lap is public.

## 2026-11-24 (late) — multi-series round 2, phase C: Curvelo relief

- **Proposed (D6 default):** `geotiff` 3.0.5 pinned, DEM adapter only; it cuts a 21 KB crop into
  `.cache/dem/` once, then the tile (41 MB) is no longer needed. OSM reader without a dependency.
- **Gates passed:** OSM way 583743501 ("Curvelo Short", the only closed raceway loop within 3%):
  3,304.5 m, anticlockwise. 677.9–707.7 m, 43.9 m climb per lap, 14 estimated corners.
- **Proposed:** `Relief` gains `latitude`/`longitude` per sample (for the ODbL file); `ReliefPage`
  dataset (schema 1) at `data/experiments/relief/curvelo.json`; page `/stock-car/relevo/curvelo/` with
  the precision label, the handbook's accuracy figures, the Copernicus notices and "© OpenStreetMap
  contributors"; track JSON + `LICENSE-ODbL.txt` under `/data/experiments/`.
- **Checked:** e2e (label, notices, ODbL files, link from the race pages, axe both themes).

## 2026-11-24 (late) — multi-series round 2, phase B: Stock Car debriefs (Curvelo round 1)

- **Data:** Pablo put the four PDFs, the OSM export and the DEM tile in `.cache/` (phase A passed).
- **Found on the real sheets (tested):** the RES header spans three baselines; values are not under
  their headers; long team names wrap above and below the row. The parser now reads the header block and
  the numeric tail by token type. `p` = the in-lap with the stop inside it (no S3 on the `p` lap, no S1
  on the next). `p` count = In Pits for all 63 cars. The unlabelled number left of In Pits = the lap of
  the best lap (63/63). The VAV ends with Chronon's own lapchart; positions from crossings equal it in
  all 1,664 cells. Its lap 0 is the start order.
- **Proposed (D7 premise changed):** show the recorded start order (lap 0) and places gained from it,
  labelled, plus the Art. 8.2 note. Race 1's start is the race-2 top 12 reversed except #1/#4 swapped at
  10–11: stated as recorded, unexplained.
- **Proposed:** schema 15 (`timingOnly.race`, `startOrder`, `lapCountMismatches`); `buildTimingDebrief`;
  pages behind `RACECRAFT_EXPERIMENTS=1` via Astro's `env` schema; team colours from a validated
  8-hue palette (dataviz validator, both surfaces), others neutral; names change case only; the VAV
  Speed column and the two unlabelled RES columns are not shown.
- **Fixed (all pages):** `.table-scroll` is now `position: relative`; an `.sr-only` cell to the right of
  a phone screen escaped the scroller and widened the page (found on the Stock Car table, 521 px on a
  412 px screen).
- **Checked:** unflagged build = the pre-session build (pages identical apart from asset hashes and
  island ids); Stock Car pages 24–28 KB gz; 23 e2e incl. axe both themes.

## 2026-11-24 (night) — multi-series round, phase 3 (core only): terrain relief

- **Built:** `src/core/track/terrain.ts` (pure): local metres, loop length and direction gates,
  10 m resampling, bilinear DEM sampling, 40 m smoothing, min/max/climb, estimated corners from
  curvature. Tests on a 3,330 m circle over a tilted 1″ grid and a stadium loop.
- **Not built (needs data and a decision):** the OSM reader (no dependency needed: `.osm` XML) and
  the GeoTIFF reader. Reading the Copernicus COG needs a TIFF/DEFLATE decoder: **open decision D6**
  — allow `geotiff` (MIT) in the pipeline's DEM adapter only, like pdf.js (default), or ask Pablo for
  a crop exported as plain numbers (no dependency).
- Vertical accuracy of GLO-30 not cited yet: check the product handbook before writing the label's
  numbers (ADR 0018).

## 2026-11-24 (night) — multi-series round, phase 2 (stopped at the data step): Chronon parser

- **Stopped as the handoff says:** the four Curvelo PDFs can't be downloaded from either sandbox and
  are not in `.cache/stockcar/2026/` yet. Built: the parser, its tests, the download step. Not built:
  the Stock Car debrief assembly, the pages, i18n, e2e (ROADMAP 8.3).
- **Proposed (ADR 0017 addendum):** `pdfjs-dist` 6.5.438 pinned as the pipeline's only npm package,
  allowed by the architecture test in the Chronon adapter only. `unpdf` was dropped (Node ≥ 24).
- **Found:** pdf.js merges neighbouring runs into one item ("Lap Time S1", "Gap Lap"), so the adapter
  splits items into words. A test writes a minimal PDF and reads it back through pdf.js.
- **Proposed:** cells go to the nearest column header (numbers are right-aligned); in the results,
  driver and team are split at the Team header's left edge. A lap row that can't be read, a missing
  lap number or a car listed twice throws `ChrononParseError` with page and line; pages without a lap
  table are listed (`pagesWithoutTable`); lap counts that differ from the results are returned by
  `lapCountMismatches` for the dataset to flag.
- **Proposed:** `RACECRAFT_EXPERIMENTS=1 npm run data` downloads the listed files once
  (`src/pipeline/source/chronon.ts`, User-Agent naming the project); missing files are failures in
  `data/report.json`.
- **Not confirmed until the real files are read:** that the column headers are printed once per
  block, whether `p` marks the in-lap, and what the unlabelled letter after the team (S/Q/A) means.

## 2026-11-24 (night) — multi-series round, phase 1: timing-only core, schema 14

- **Proposed (ADR 0016, D1 default):** `Debrief.series` (`'f1' | 'stock-car' | 'gtwc'`) and an
  optional `timingOnly` block (absent for F1). Timing-only analyses in `src/core/race/timing.ts` read
  a `TimingSession` port; F1 keeps its own analyses. `sectorAnalysis` now takes the lap fields it
  needs, so timing sheets reuse it. **Schema 14.**
- **Checked:** all 45 cached F1 debriefs are identical to v13 apart from `series` (and
  `schemaVersion`); `real-race.test.ts` pins São Paulo 2026 by a hash taken at v0.28.0.
- **Proposed:** probable-SC threshold 20% over the reference lap, chosen on the 45 F1 races against
  FIA track status (lap precision 0.93, recall 0.72, 54/66 periods; docs/methods.md). The PT-BR label
  must not say more than "provável" (rain, red-flag laps and tyre-change laps can trip it).
- **Proposed:** pace drop per lap of stint (no fuel model) published only with SE ≤ 0.1 s/lap,
  labelled tyre + fuel.

## 2026-11-24 (night) — multi-series round, phase 0: facts re-checked, ADRs 0016–0019

- **Pablo:** handoff for experiments outside F1 (Stock Car timing debrief, Curvelo relief, GTWC spike).
  D1–D5 had no answer at the start → defaults applied and recorded as **proposed** (ADRs 0016–0019).
- **Found:** there is no `CLAUDE.md` in the repo; its rules are taken from the handoff and AGENTS.md.
- **Found:** neither the cloud workspace nor the Mac's sandbox shell can reach chronon.com.br, the
  Copernicus S3 bucket, openstreetmap.org or Overpass (allowlist: HTTP 403). Facts were checked with
  the web reader instead; files for parsing were requested from Pablo (ROADMAP 8.3, 8.4).
- Facts from the handoff (§4), re-checked 2026-11-24:

| Fact | Status |
| --- | --- |
| Vicar promotes, Instituto Stock runs (CBA 2024 sporting regulation, Art. 1) | Verified. Also: Grupo Veloci owns the championship (2025 technical regulation, Art. 1.1.1). |
| Chronon is the official timing (footer: "Cronometragem Oficial da Stock Pro Series…") | Verified. Site by Audace Tech; "Copyright All Rights Reserved © 2025"; no terms, no contact found. |
| PDFs generated by MyLaps Orbits, "Licensed to: CHRONON" | **Not seen** in the 2026 round 1 files' text (only the signatures). Unverified for 2026. |
| R1 race files `SP26_1_P1_VAV.pdf`, `SP26_1_P2_VAV.pdf` exist | Verified. P1: "Race (30:00 and 1 Laps) started at 10:28:48", 15 pages, two drivers per page. P2: "Race (50:00 and 1 Laps) started at 16:12:33", 25 pages. |
| RES files `SP26_1_P1_RES.pdf` / `SP26_1_P2_RES.pdf` | Verified (they exist). Columns: Pos, #, Driver, Team, Laps, Total Time, Avg (km/h), Diff, Gap, Best Lap, BestSpd (km/h), In Pits; rows carry one unlabelled letter after the team (S/Q/A) and one extra number (probably the best lap's lap number) — meaning unconfirmed. "Not classified - N laps minimum" section. |
| Sector columns | **Changed: present.** VAV headers: Lap, Time of Day, Lap Time, S1, S2, S3, Speed, Diff, Gap. Speed has a decimal comma (`206,2`). |
| Pit laps marked with `p` prefix | Verified (`p10`, `p13`). |
| Sprint winner Enzo Elias from pole, inverted grid | Winner verified (P1 RES, #73). Inverted grid verified in the 2026 sporting regulation (Art. 8.2: top 12 of qualifying reversed). "From pole" not re-checked: band.com.br did not load. |
| Main-race winner Felipe Fraga | Verified (P2 RES, #1, 35 laps). |
| Qualifying pole Felipe Baptista | **Changed:** Baptista (#121) was disqualified after scrutineering (ride height); **Gaetano Di Mauro** inherited pole for the main race, Fraga second (abcdoabc.com.br, 07/03/2026). |
| Main race has a mandatory pit stop | **Not found** in the 2026 sporting regulation's text: the stop rules are set per event in the RPP, which was not found. RES shows "In Pits" = 1 for the top finishers of both races. Pages will not state a rule. |
| Circuit 3,330 m, 16 corners, anticlockwise | Length verified ("Curvelo 3,330 km" on the sheets). Corner count and direction not re-checked (phase 3 checks direction against OSM). |
| Round 8 at Curvelo (September) | Not verified; `2026/09/SP26_8_P2_VAV.pdf` did not resolve → skipped (D4). |
| No public telemetry, no compounds | Consistent with the files (nothing beyond timing). Confidence ~80%. |
| SRO runs GTWC; "© SRO Motorsports Group. All Rights Reserved." | Verified ("© 2026 …"). Al Kamel is not named on that page. |
| Al Kamel V2 needs credentials | Verified (HH Timing docs: user name and password from Al Kamel; sessions filtered by credentials since 2026). |
| Copernicus GLO-30 licence and notices | Verified verbatim (licence Art. 6 b, c). |
| Tile `Copernicus_DSM_COG_10_S19_00_W045_00_DEM` | Naming pattern verified (bucket readme, Sentinel Hub forum); S19/W045 follows from the south-west-corner naming. Confidence ~85%; the tile itself was not reachable. |
| SRTM, OSM attribution, Lei 9.610 Art. 7 XIII §2 | Unchanged from the handoff (stable sources). |

- **Proposed:** ROADMAP section 8 (not 4.x: section 4 is the validation plan).
- **Proposed:** the outreach draft names no recipient address, because none was verified.

## 2026-11-24 (early morning) — QA leftovers, ADRs, pace by compound, sectors

- **Pablo:** fix the QA leftovers, write ADRs for the round's proposals, build suggestions 1 (pace by
  compound) and 4 (sectors), put the rest on the ROADMAP.
- **Done:** QA leftovers (ROADMAP 5.A); ADRs 0010–0015 (all proposed); 2.12 and 2.13; 2.14–2.17 logged.
- **Proposed:** pace by compound uses a race-lap trend term instead of the fuel constant (it absorbs
  fuel and track evolution together), and an error gate (show a difference only beyond 2 SE; nothing
  above ±0.1 s). Without the gate a quarter of races said mediums were slower than new hards.
- **Proposed:** "No lap (out on L1 or did not start)" — the feed has no DNS signal (checked Britain 2025);
  a finish time that contradicts the order is withheld (Bahrain 2026). Lap-chart payloads as deltas
  (−1.8 KB gz). Buttons 40 px (all pages). Schema v13.

## 2026-11-24 — phase 8: QA (3 agents) and fixes

- Three agents that had not seen the work: mobile, content accuracy (recomputed from the raw cache and
  published results), UI/accessibility (desktop, both themes). Two paused on a usage limit and resumed.
- **Fixed (content):** unserved time penalties now added after the finish (Monaco 2026: Hadjar P3);
  "under SC" stops use the in-lap only (Mexico: 6, not 7; ANT pitted on a green lap); the Mexico
  insight's wording (those drivers paid for a stop the rest did not need; standing start, not an SC
  restart); qualifying ranks entrants with no lap last; race control keeps aborted/standing starts and
  reprimands; penalty "incident" wording; "least wear" only on positive slopes. Schema v11.
- **Fixed (mobile):** elevation profile and challenge chart at the phone's width (half the lap was
  unreachable by touch); tap keeps the lap readout; race-control axis labels; share link; name wrap.
- **Fixed (UI/a11y):** readout contrast, search options (nested-interactive), browser shortcuts in the
  3D view, stale duel lap in the URL, button names, ±Q screen-reader text.
- **Recorded, not fixed:** ROADMAP 5.A (post-race disqualifications and reversals have no source; tap
  targets < 40 px; hydration reflow; label collisions; ghost clock; og:image `site`).
- **Proposed:** the classification note saying post-race decisions are not in the data, rather than a
  hand-kept list of disqualifications (an owner decision if wanted).

## 2026-11-24 — phase 7: known issues (ROADMAP 5.A)

- **Penalties:** reason taken from the incident message with the same clock time; Albon (Silverstone
  2026) has no reason anywhere in the feed → "incident (no reason given)". **Found:** drive-through
  and length-less stop-and-go penalties were never read (Monaco 2025 RUS, Miami 2026 BOT…), and
  known-but-uncoded reasons read "reason not given"; fixed (new codes; others quoted). Schema v9.
- **Switch windows (Pablo: field median):** checked first — the leader *could* show a gain (a shared
  reference cancels); the real distortion was the leader's trend being 0 by construction. Now gaps
  are relative to the per-lap field median: net gains moved by a median 0.9 s (p90 3.2 s).
- **SC → red → SC** is one insight with how many had already stopped (Mexico City 2026: 7).
- **Top-speed ties** named (8 of 45 races). Schema v10.
- **Decimal separator (Pablo):** lap times keep the dot in PT-BR, now an explicit AGENTS.md exception
  with a test. **Found:** 119.9996 s formatted as "1:60.000"; fixed.
- **Interlagos:** checked against Mercedes-AMG F1 (2025): T7 Ferradura, T8 Laranjinha, T9
  Pinheirinho, T13 Café (three were wrong). **Proposed:** that source over Wikipedia, whose numbering
  differs; it matches the official 15-corner numbering upstream uses.
- **"Kuala Lumpur":** the 2026 Bahrain GP was held at Sepang; shown as "Sepang (Malásia/Malaysia)"
  (**proposed** wording), upstream untouched.
- **THREE.Clock:** still in r3f 9.8.2 (latest stable); left as is.

## 2026-11-24 — phase 6: lab backlog (payload trim, 3.2, 3.3, 3.4)

- **Payload first:** explorer and challenge profiles now travel as integer deltas at the same
  precision; lab page 49.5 → 33.2 KB gz (curvature kept to 1e-8 1/m instead of 4 significant digits).
- **Pablo (applied):** sim import (3.1) skipped until a sample; C (racing lines from sim exports)
  recorded under ROADMAP 3.1 as later.
- **Proposed:**
  - Guided course (3.2): challenge zones ranked by the GT3 elevation effect, max 7; fewer than 5 →
    other zones fill in as "look only" stops; lap order. Progress reuses the challenge scoreboard
    (no new storage key). Buttons reuse the page's `data-challenge` / `data-cursor` handler.
  - Realistic model (3.3), challenge only: trail-braking taper (35% of the energy drop, floor 40%,
    tyres' force only) and F1 MGU-K energy (350 kW cap, 40% rear share) reported in kJ, not as a
    braking effect (at the grip limit it replaces friction braking). Taper and rear share are
    illustrative; scores kept apart as `<zone>|<car>|real`.
  - Follow camera and keyboard (3.4): 42% distance, target slides to the car at 6/s; arrows rotate
    15° / tilt 6°, + − zoom, F follow, 0 recentre.

## 2026-11-24 — phase 5: debrief backlog (2.6b, 2.7, 2.2, 2.1, 2.4, 2.5, 2.6, 2.9)

- **Found:** the repo was at v0.17.1 (`203ce4d`, car markers back to dots), not v0.17.0 as in the
  handoff; built on top of it. The 2026 Bahrain GP was **held at Sepang, Malaysia** (FIA/F1 reports),
  so upstream's "Kuala Lumpur" circuit name is close to right — phase 7 treats it as a labelling issue.
- **Pablo (decisions applied):** best lap per stint (2.2); qualifying order labelled "qualifying
  position", grid penalties not included (2.1); Satori + resvg at build time (2.6); 2025 only (2.9).
- **Proposed:**
  - Chart drivers in the link as `?positions=`, `?gaps=`, `?laps=` (codes joined by `-`, empty =
    cleared) and `?duel=NOR.30-VER` for a stint lap. Read through `useSyncExternalStore`.
  - Phone-width charts only for islands (lap charts, duel), below 640 px; server-rendered charts
    still scroll (they can't measure). Duel legend moved to HTML with swatches (team-coloured text
    would fail contrast).
  - Table view: native `<details>`, table built only once opened (no HTML cost).
  - Stint laps: fastest green, non-pit lap per stint (never lap 1), same gates as the best laps;
    served per driver (`/data/telemetry/<y>/<slug>/<DRV>.json`), menu in the main file.
  - Qualifying from the feed's `qs` column, not session-status times (simpler, exact). Checked:
    Italy and Bahrain 2026, Australia/Britain/Abu Dhabi 2025 match published results.
  - Tyre wear: labelled as a fuel-corrected trend (negative values exist: drying track, track
    evolution, fuel saving), 0.03 s/kg × fuel allowance (110 kg ≤ 2025, 70 kg 2026) ÷ laps; drying
    stints flagged; least wear marked per compound. Confidence ~60% absolute, ~85% order.
  - Race control: a section with two lanes on the race strip's lap grid plus the messages verbatim
    (English); track limits, blue/yellow flags and "NOTED" messages left out.
  - Share image layout (title, first insight, strip, winner's stints, disclaimer); static Archivo
    WOFF inlined with `?inline` so the web layer stays free of `node:*`. `og:image` uses `site`,
    still the placeholder `racecraft.local`.
  - Quick-search index moved to `/data/search/<locale>.json` (fetched on first open): −1.5 KB gz
    per page, and it no longer grows with each season.
  - Lab pages stay on 2026 only (`TRACK_SEASONS`); `report.json` now lists `years`.
- **Schema v8** (v5 stint laps, v6 qualifying, v7 tyre wear, v8 race control). New devDependencies:
  satori, @resvg/resvg-js, @fontsource/archivo (build-only). Build: 140 pages, ~18 s.
- **Found, not fixed (phase 7):** `penalties.ts` misses drive-through and stop-and-go penalties
  without seconds ("DRIVE THROUGH PENALTY FOR CAR …"); the timeline already shows them.

## 2026-11-23 (late night) — car icons back to dots

- **Pablo:** didn't like the car icons (poor visibility); back to dots. Removed the silhouette, the
  heading code and the theme/reduced-motion hooks that only the 3D car used; the 3D relief has its
  original sphere again. The 2D maps (no-WebGL fallback, ghost lap) draw dots; a second car of the
  same team is an outlined dot.

## 2026-11-23 (night) — phase E: downforce lesson

- **Proposed:** lesson 3 in the lab (the zones table becomes lesson 4). `corneringLimit` returns
  either a speed or "no grip limit" with the critical radius r = 2m/(μρ·CL·A), instead of dividing
  by zero. Mass fixed at 768 kg (2026 minimum); sliders for radius, CL·A (0–7 m²) and μ (0.8–2.0);
  air density of the track or sea level. Ranges and sources in docs/methods.md (confidence ~70%).
- The lab page is now at 49.8 KB gz of the 50 KB budget: the next lab feature needs a trim first
  (ROADMAP 5.A).

## 2026-11-23 (night) — phase D: setup fingerprint

- **Pablo:** reference = field median.
- **Proposed (ADR 0009):** slow ≤ 120 < medium ≤ 200 < fast km/h on the field-median minimum speed;
  flat out (< 15 km/h drop) left out; segments split halfway between markers, ≤ 150 m each side;
  ≥ 2 corners per class, ≥ 6 drivers. Server-rendered scatter + table (no new island). **Schema v4.**
- Copy says "effects of setup and driving" and names the other causes of top speed (tyres, fuel,
  slipstream, energy use). Bahrain and Spain 2026 have no corner markers upstream: no fingerprint.

## 2026-11-23 (night) — phase A: ghost lap

- **Pablo:** inside the duel section, synced by time since each lap started.
- **Proposed:** the telemetry JSON gains **one** `path` (median x/y of all drivers on the 10 m grid,
  whole feed units): +5.5 KB raw (≈ +2 KB gz) on a ~130 KB file. Per-driver x/y would be the same
  path plus noise (median 0.06 m apart), so the cars are placed on the shared path by distance.
  **Schema v3.** Gap shown to 1 m and 0.1 s. The duel chart now draws the shared cursor and moves it
  on hover; the ghost listens and follows, and ignores the events it sent itself.
- The replay ends where the shared grid ends (shortest lap's distance), a few metres before the line.

## 2026-11-23 (night) — build round A/B/D/E: owner answers, phase B (car marker)

- **Pablo (step 0):** PT-BR lap times keep the dot (`1:23.456`) as a documented exception; ghost duel
  lives inside the duel section, synced by time since each lap started (the telemetry has no session
  time, and each driver's best lap is a different race lap); previous seasons = 2025 only; sim import
  (3.1) skipped until there is a sample; share images with Satori + resvg; duel on any lap = best lap
  per stint; real grid = qualifying order, labelled as such, penalties not included (no source);
  setup fingerprint reference = field median.
- **Found:** `.gitignore`'s `data/` also matched `src/pages/data/`, so the duel's telemetry endpoint
  was never committed (a fresh clone built no telemetry). Patterns anchored to the root.
- **Built (B):** original top-down open-wheel silhouette (`src/components/car-shape.ts`), one
  definition for SVG (`CarIcon`) and three.js (flat `ShapeGeometry`, +0.3 KB gz on the scene). Heading
  from x/y (`src/core/track/heading.ts`). Replaces the sphere in the 3D relief.
- **Proposed:** heading = chord over ±3 samples (±15 m on the 5 m profile grid) to smooth the ±2–3 m
  position noise; the 3D car eases its yaw (rate 12/s), snaps under reduced motion; colour = theme
  accent read through `useThemeToken` (follows the theme toggle). There was no 2D map with a dot, so
  the 2D marker first appears in a new no-WebGL fallback (flat map + car following the cursor) and,
  next, in the ghost duel.

## 2026-11-23 (evening) — owner decisions, racing lines and aero questions

- **Pablo:** keep the proprietary licence for now; contact = his GitHub profile in the footer
  (repository link later); deploy postponed. Done: footer "Made by", README contact, e2e check.
- **Pablo asked:** racing-line comparison in 2D, and an aero/downforce simulation. Checked on real
  data: x/y put every car on nearly the same path (median 0.06 m apart), so racing lines can't be
  compared; no aero data exists. Options proposed instead (ROADMAP 2.10, 2.11, 3.4), not built.

## 2026-11-23 (later) — next steps before deploying

- **Pablo:** "implement the next steps before deploying"; asked if open-sourcing and a public,
  non-monetised deploy is safe. Answer in docs/data-sources.md ("Publishing as open source").
- Built: section nav, my driver, glossary, quick search, mobile chips, performance (payloads + budget).
- **Proposed:** glossary popovers use the native popover API (no JS); search uses `<dialog>`;
  "my driver" lives in localStorage and syncs islands through a same-tab event.
- Not built yet (ROADMAP 2.6, 2.6b, 3.x): OG images, chart selection in links, width-responsive
  charts, lab courses, sim-lap import.
- Decisions left to Pablo (ROADMAP 7): licence for the open-source release, contact, deploy target.

## 2026-11-23 (afternoon) — editor TypeScript, footer, roadmap items, data provenance

- **Pablo:** tsconfig showed errors in his editor. Cause: the editor's bundled TypeScript 5.x does not
  know `erasableSyntaxOnly` (5.8+); the repo's `tsc` 6.0.3 is clean. Fix: `.vscode/settings.json`
  points the editor at the workspace TypeScript (accept the prompt once). Kept the option: it guards
  the Node type-stripped pipeline.
- Footer rebuilt as a real footer (brand, explore, data credit with links, version, disclaimer);
  the "data generated on" line moved there.
- Done from ROADMAP: CI workflow (unrun), duel deep links, 3D zoom + fit, ReadPixels stall, pace ties.
- **Pablo asked whether the data is public and official.** Answer recorded in docs/data-sources.md:
  official origin (F1 timing feed), unofficial access (FastF1 → TracingInsights, Apache-2.0); fine
  for personal and non-commercial use, not for a paid product without a licence.

## 2026-11-23 — two QA agents (UI and content), and fixes

- **Content QA** recomputed summaries from the raw cache. Fixed: SC finish margins, red-flag tyre
  changes and duplicates in "stopped under the safety car", lapped cars' laps, stop counts that
  disagreed between summary and strategy, VER's retirement from P3 missing, a P15 battle chosen
  over the fight for the win, tied climbers, lap-1 damage stops called "the most expensive stop",
  "Velocidade máxima" that was only the speed trap. PT-BR: ~25 strings (pelotão, one term per
  concept, full GP name as the race title, Singapura/Cidade do México, penalty wording).
- **UI QA** drove every control in both themes. Fixed: black chart text and cropping in exports,
  mobile title overflow on Spa, wheel trapped by the 3D canvas, hover readout covering chart labels
  (now under the chart, every driver, arrow keys), keyboard scrubbing on the elevation profile,
  unnamed sliders, focus after "Levar ao desafio", the what-if input fighting edits, phase labels
  under lines, the 12× scale breaking the view (max 8×), a T14 row without explanation.
- Left for later: ROADMAP 5.A.

## 2026-11-23 — light theme, motion, PT-BR pass (asked by Pablo)

- **Pablo:** wants a light theme and quality-of-life animations "like Marksage" while staying fast;
  reported the lap button going blank, Recenter doing nothing and awkward PT-BR.
- Root causes: the pressed style painted accent text on the accent-coloured primary button; the
  reset remounted OrbitControls, which keeps the camera where it is.
- **Proposed:** light theme on the same token names; `--color-accent` split from the tyre yellow for
  interactive highlights (contrast). Motion system copied in spirit from Marksage (tokens, `anim-*`),
  CSS-first; JS only where state changes (icon keys, camera glide). No animation library added.
- PT-BR rewritten against the vault playbook; Grand Prix names localised (`src/i18n/events.ts`).
- e2e now runs axe in both themes; it caught two light-theme contrast failures (amber on grey
  buttons, green on paper), fixed by darkening those tokens.

## 2026-11-23 — independent review of v0.7, and fixes

An agent that had not seen the work reviewed docs against code and the built pages. Confirmed and fixed:
- Cars out on lap 1 with no timed lap showed as "+44 laps" with a position (Belgium RUS and four more).
- "Gap to the leader" was the gap to the eventual winner (negative values drawn at 0); now the lap
  leader. **Schema v2** — regenerate `data/`.
- Dry pace counted lap 1 though the page said it didn't.
- "Challenge" buttons did nothing until the challenge island had hydrated (`client:visible`).
- With localStorage blocked, the scoreboard was not kept even for the page.
- Pit-stop counts differed between the index and the race page (red-flag tyre changes).
- The duel's export kept the default pair; the unreliable-race heading showed "A × B".
- `npm run data` could do nothing and exit 0 (`--offline --refresh`, `--concurrency abc`).
- Doc mismatches (signatures, the determinism claim, the React lint wording).
Left as is, recorded in ROADMAP 5.0: upstream names the Bahrain circuit "Kuala Lumpur".

## 2026-11-23 — v0.7: the MVPs rebuilt as Racecraft

- **Pablo:** name *Racecraft*; proprietary license; PT-BR + EN from day one; Astro + React islands
  (he had planned to study Astro). Project is for himself first.
- **Proposed:** Astro **7.4** rather than 6 — current major since 2026-06-22, foundations-only changes (ADR 0001).
- **Proposed:** rebuilt from the domain up, not by converting the HTML templates: the MVP's
  domain/application/infrastructure code moved into `src/core`, `src/application`, `src/pipeline`
  with its tests (now Vitest); pages were written fresh as Astro + React.
- **Proposed:** things that were prose or page logic in the MVP became tested core functions:
  insights (talking points), penalty grouping, telemetry gap reasons, duel comparison, what-if,
  zone reading, challenge judgement and personal-best rule, vertical extremes.
- **Proposed:** clocks injected into use cases; datasets carry `schemaVersion`; `--generated-at` makes runs byte-identical.
- **Fix found while porting:** zone readings claimed "the crest matters more" on zones with no crest
  (Spa T1: load 0.96). The twist is now named only when the vertical shape is really there.
- **Fix found by axe on mobile:** horizontally scrollable charts were not keyboard-reachable; they now take focus.
- **Perf:** lab index 613 KB → 133 KB by drawing mini-maps as elevation-banded polylines.
- **Delivery:** creating `~/Documents/Projects/racecraft` on Pablo's Mac was not permitted from this
  session; the repository (with its git history) is delivered another way — see the session summary.

## Before Racecraft — the validation MVPs (2026-11-22, `racing-projects` v0.2–0.3)

- Single-file HTML pages generated by Node scripts; 21 debriefs + 21 tracks; 66 tests.
- Independent review fixed: switch scoring vs the winner instead of a virtual leader, SC ignored,
  retirement lap counted as completed, garage visits as "slowest stop", red-flag tyre changes as
  stops, unsanitised upstream text, GT3 no-brake zones mislabelled, an off-by-one in battles.
- Data gates calibrated on real data: telemetry profile deviation ≤ 1.74% in healthy races vs 7–14%
  in Hungary; elevation sanity figures Spa 102 m … Melbourne ~2 m.
- ADRs 001–003 of that phase live in Pablo's vault (`Personal/Projects/Racing Projects/Decisions/`).
