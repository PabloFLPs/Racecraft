# 0017 — Stock Car timing source (Chronon PDFs) and licence posture

Status: accepted for D3 by Pablo (2026-11-24, night); the 2026-11-28 (2) addendum (round 6 from the CSV, DQ rows after the not-classified ones) accepted by Pablo 2026-11-29; the rest proposed (2026-11-24). D4 had no answer from Pablo; default applied. D3 superseded: the pages ship with the site (addendum, 2026-11-24, night). Not legal
advice: a cautious, documented posture for a fan project.

## Context
- The Stock Car Pro Series is promoted commercially by **Vicar Promoções Desportivas S/A** and run
  operationally by Instituto Stock (CBA 2024 sporting regulation, Art. 1). The 2025 technical
  regulation says the championship is owned by **Grupo Veloci** and organised and promoted by Vicar.
- Official timing is by **Chronon** ("Cronometragem Oficial da Stock Pro Series…", chronon.com.br
  footer; site by Audace Tech). Chronon posts each session as PDFs: `*_RES.pdf` (classification) and
  `*_VAV.pdf` (lap by lap), named `SP<yy>_<round>_<session>_<kind>.pdf`. The 2026 round 1 race files
  carry the race director's and three stewards' digital signatures.
- The chronon.com.br home page shows "Copyright All Rights Reserved © 2025" and "Audace Tech - Todos
  os direitos reservados © 2025". No terms of use and no contact address were found (2026-11-24).
- There is no public car telemetry and no tyre-compound data for the series (ADR 0016).

## Options
1. Publish derived analyses on the public site now, with credit.
2. **Build experiments locally only**; publish nothing until Chronon and/or Vicar agree in writing.
3. Don't use the data at all.

## Decision (default D3, D4)
- Option 2. Pages under `/stock-car/` are built only with `RACECRAFT_EXPERIMENTS=1`; the default
  `npm run build` leaves them out. Pablo flips this only after written permission
  (draft in `docs/outreach/chronon-vicar.md`).
- Files are downloaded **once each** (polite User-Agent naming the project, no crawling, no guessed
  URLs in a loop) into `.cache/stockcar/<year>/`. The PDFs are **never committed or served**; only
  derived numbers and charts are, with the source line "Cronometragem: Chronon".
- Round 1 (6–8 March 2026), both races. Round 8 (Curvelo, September) only if its files are found:
  `SP26_8_P2_VAV.pdf` under `2026/09/` did not resolve on 2026-11-24, so it is skipped.
- No series, team, manufacturer or sponsor logos, liveries, fonts or photos. Names as text only.

## Legal context (Brazil; confidence ~65–70%)
Lei 9.610/98, Art. 7 XIII protects databases and compilations for the *selection, organisation or
arrangement* of their content, and §2 says that protection does not cover the data themselves. Lap
times are facts. Brazil has no EU-style sui generis database right. This supports "derived facts, not
copies", but it does not replace permission, and the PDFs as documents are left alone.

## Dependency (added in phase 2)
- Reading PDF text needs a PDF parser. **`pdfjs-dist` 6.5.438** (Mozilla pdf.js, Apache-2.0,
  `engines: node >=22.13`), pinned exactly, as a devDependency: the pipeline's first npm package.
  `tests/unit/architecture.test.ts` allows it only as `pdfjs-dist/legacy/build/pdf.mjs` and only in
  `src/pipeline/adapters/chronon-pdf.ts`. `unpdf` (MIT) was tried first and dropped: it declares
  `engines: node >=24`, and the project runs Node 22.
- pdf.js merges neighbouring text runs ("Lap Time S1"), so the adapter splits each item into words
  and places them by character share; tested on a minimal PDF written by the test itself.

## Consequences
- The experiments are useful to Pablo locally now; nothing is public until permission arrives.
- The parser depends on Chronon's PDF layout (MyLaps Orbits output), which can change between
  seasons: typed parse errors make a change visible instead of producing wrong numbers.

## Addendum (phase B, 2026-11-24): the real files

- The four round-1 PDFs were supplied by Pablo into `.cache/stockcar/2026/`. The parser was fixed to
  the real layout (results header on three baselines, unlabelled columns, wrapped team names) and is
  tested on both races (lap counts, pit counts, the lap chart cell by cell).
- **D7 changed premise (proposed):** the handoff assumed no grid source. The VAV's lapchart has a lap 0
  (the start order as the timing recorded it). The pages show that start order and places gained from
  it, labelled as such, plus the inverted-grid note. The qualifying order itself is still not shown.
- Pages: `/stock-car/2026/curvelo-1/corrida-1/` and `corrida-2/` (+ `/en/`), built only with
  `RACECRAFT_EXPERIMENTS=1` (Astro `env` schema, `src/lib/experiments.ts`). Without the variable the
  build's pages are identical to before (checked: only asset hashes and island ids differ).
- The footer on these pages credits Chronon and disclaims Stock Car, Vicar and Chronon; it does not
  mention TracingInsights.

## Addendum (2026-11-24, night): the pages ship with the site — Pablo's decision

- **Decision (Pablo):** the Stock Car pages and the Curvelo relief are part of every build;
  `RACECRAFT_EXPERIMENTS` is gone. The site itself isn't online yet (ROADMAP 7.3).
- **Basis Pablo gave:** an AI search answer (Google, 2026-11-24): facts and sports results aren't
  protected by Brazilian copyright; don't redistribute the PDFs, don't use logos, don't scrape
  aggressively, don't monetise the raw data. Checked against the law: Lei 9.610/98 art. 7 XIII
  protects databases and compilations for their selection, organisation or arrangement, and § 2 says
  that protection doesn't cover the data themselves; art. 8 lists what isn't protected.
- **What Racecraft does, matching that:** derived numbers and charts only, credited "Cronometragem:
  Chronon"; PDFs never committed or served; no logos, liveries or official fonts; one polite download
  per file; non-commercial. The footer invites takedown requests (GitHub).
- **Residual risk (stated to Pablo):** that answer is not legal advice; the practical risk is a
  takedown request from Chronon/Vicar, not a claim on the numbers. The courtesy e-mail
  (`docs/outreach/chronon-vicar.md`) is still worth sending once a contact address is found.
- The "Experimental" badge, source lines and "can't show" lists stay.

## Addendum (2026-11-27): the rest of the 2026 season

- Rounds 2–8, 10 and 11 added (19 races). Lap sheets and results from Chronon's listing (rounds 2–7) and
  Audace Tech's (rounds 8–11, Chronon's new name and site). Each header was read against the race list;
  each winner against its sheet (real-file tests skip when the PDFs are not in `.cache/`).
- Parser changes met on the way: a car with no completed lap (total time in seconds, no best lap,
  best speed 0,00); best laps under a minute (Velopark, 55.4 s); Audace Tech's track-limits report
  appended to the results PDF ends the table.
- Round 2: only the STJD-revised results are published; the page says so (`SeriesNote` code
  `results-revised`, schema 18). Pablo had chosen "original, with a note"; no original is published, so
  the note explains the revision instead (proposed).

## Addendum (2026-11-28): qualifying and round 1's later revision

- The final qualifying sheet ("Classificatório Geral", QF) of rounds 1–6, 8, 10 and 11 fills the
  debrief's existing `qualifying` order (last segment run and its time); the page shows a "Quali" column.
  Round 7 has none: its listing links round 4's file. Times go to the segment column whose header is
  nearest (Q1 is run in two groups); a car disqualified from qualifying keeps its times, ranked last.
- **Correction:** round 1 (Curvelo) also has STJD-revised results (the listing now links them; on
  2026-11-27 I said only round 2 had). As Pablo chose, round 1's pages keep the original sheets and link
  the revision, naming the cars it moved down: race 1, #38 from 2nd to unclassified (and #27 20th → 22nd);
  race 2, #85 16th → 27th (a 20 s penalty). SeriesNote `results-revised-later`, debrief schema 19.


## Addendum (2026-11-28 (2)): round 6's main race from the laps CSV; disqualified cars

- **Round 6, race 2 (Velocitta):** its lap PDF answers 404 and the listing's PDF link points to round 2's
  file, but the listing also links the round's own "Laps (CSV)" (`SP26_6_P2_LAPS_CSV.csv`). Checked on round
  6's sprint, where both exist: all 470 laps identical (lap, pit, lap time, three sectors, time of day, speed
  trap; same SHA-256 of a canonical dump). The CSV has no pit mark: the pit lap is the one without an S3 time,
  which is exactly the PDF's "p" lap on every car of that check. It has no lap chart either, so the page has
  no Start and ±P columns and says why (SeriesNote `laps-from-csv`, debrief schema 20). Winner Felipe
  Baptista (#121, 32 laps), matching the results sheet. Proposed.
- **Disqualified cars were dropped silently (bug, now fixed):** the results parser skipped rows whose position
  reads "DQ" — round 1 race 1's revision (#38), round 3 (#33 in both races, #111 in race 2), round 6 race 2
  (#12) and round 8 race 2 (#7). They are now read as `disqualified`, listed after the not-classified cars as
  "Desclassificado (DQ)".
- **One missing file no longer blocks the season:** a race whose file is missing is skipped and reported;
  the other races are built (before, every Stock Car page waited for every file).
- **Wording:** the race pages no longer say they exist "only in the local build" — they ship with the site
  since the 2026-11-24 night addendum; the sentence had been left behind.
