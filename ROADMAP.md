# Roadmap

Numbered sections so items can be referenced ("ROADMAP 2.3"). Priorities are proposals: Pablo decides.

## 0. Done

### v0.7 — MVP parity on the new stack (2026-11-23)
- Astro 7 + React islands, strict TypeScript, Tailwind 4, Vitest, Playwright + axe, oxlint, layer boundary test.
- Pipeline: cache/offline/refresh, Qualifying fallback, `data/report.json`, `--generated-at` for byte-identical runs.
- Debrief: every MVP card, plus — new in v0.7 — a full-width race strip, insights as typed facts in two
  languages, telemetry fetched on demand, what-if per window, keyboard-focusable charts.
- Lab: react-three-fiber relief with playback sharing a cursor with the profile, MDX lessons per
  locale, zone readings and challenge logic moved into tested core functions, personal bests via `useSyncExternalStore`.
- PT-BR and English across every page; generated CHANGELOG and version from commits.

## 1. Now — make it the tool Pablo uses after each race

1.00 Done on 2026-11-23 (v0.12): section nav with scroll-spy, "my driver" across races, glossary
     (popover per section + /glossary/), quick search (⌘K), compact island payloads and a size budget
     in CI (pages ≤ 50 KB gz), driver chips that scroll on phones.

1.0 Done on 2026-11-23: light theme, quality-of-life motion, PT-BR pass, play/recenter fixes (see IMPLEMENTATION-CONTEXT).

1.1 Qatar and Abu Dhabi: automatic since 2026-11-27 (CI probe); check the first runs' reports.
1.2 ✅ workflow written (`.github/workflows/ci.yml`); first run on GitHub still to confirm. CI (GitHub Actions): `npm run check`, `changelog:check`, build with the cached São Paulo race, e2e + axe.
1.3 Deploy (static): ✅ (2026-11-26) Vercel, https://racecraft-page.vercel.app; ✅ data step: CI builds
    data + site, tests it and deploys prebuilt on `main`, on Thursdays and within ~1–3 h of new
    TracingInsights data (hourly probe Fri–Tue; recent races re-downloaded) (docs/deploy.md). Needs the
    three Vercel secrets in GitHub. ✅ (2026-11-27) CSP + security headers (ADR 0021). Still open: drop
    `style-src-attr 'unsafe-inline'` by moving chart colours from style attributes to classes.
1.5 ✅ (2026-11-27) Link previews on every page (card PNG, og:url, canonical, twitter:*), ADR 0012 addendum.
1.6 ✅ (2026-11-27) Not So Stock Challenge demo (ADR 0020): one 2024 Speedhive session. ✅ full 4.42 km layout relief
    (2026-11-27). Next: TechTime/Orbits CSV import if the organisers send files.
1.4 ✅ (2026-11-24) Interlagos corner names checked against Mercedes-AMG F1 ("How the Interlagos Corners
    Got Their Names", 2025): T7 is Ferradura, T8 Laranjinha, T9 Pinheirinho (was T8), T13 Café (was
    Subida dos Boxes); T5 and T15 added. Wikipedia numbers some of these differently (older layout).
1.5 ✅ Size budget (scripts/size-budget.ts) — was: Performance budget: race page HTML ≤ 150 KB (today ≈ 265 KB: island props for positions, gaps
    and lap times are inline and partly duplicated) — pass compact arrays, share one data island per page.
1.6 Split messages per locale in island bundles (ADR 0007).

## 2. Debrief — next features

2.1 ✅ (2026-11-24) Qualifying position (Pablo: qualifying order, not the grid) and ±Q in the
    classification; grid penalties still unknown (no source).
2.2 ✅ (2026-11-24) Duel on any lap — Pablo: best lap per stint. A lap picker per driver; stint laps
    fetched per driver on demand; `?duel=NOR.30-VER` links a lap.
2.3 ✅ Shareable deep links: `?duel=NOR-VER`; drivers per lap chart (2.6b); ✅ (2026-11-27) the active
    section follows in the URL hash (replaceState, no history entries).
2.4 ✅ (2026-11-24) Tyre wear per slick stint (fuel-corrected slope), grouped by compound, least wear
    marked; drying-track stints flagged. Method and confidence in docs/methods.md.
2.5 ✅ (2026-11-24) Race-control timeline: track and stewards lanes on the race strip's lap grid,
    then the messages verbatim (English, marked `lang="en"` on PT-BR pages).
2.6 ✅ (2026-11-24) Share image per race and locale (`/og/<locale>/<year>/<slug>.png`, 1200×630):
    Satori + resvg at build time (Pablo), Open Graph tags and a download link in the summary. The
    og:image URL uses `site` in astro.config.ts — ✅ (2026-11-26) set to https://racecraft-page.vercel.app.
2.6b ✅ (2026-11-24, v0.18) Lap charts keep their drivers in the link (`?positions=`, `?gaps=`, `?laps=`);
     lap charts and the duel draw at the container width below 640 px. Still scrolling on phones: the
     server-rendered charts (stints, pace bars, switch windows, setup scatter) — they can't measure.
2.7 ✅ Keyboard lap stepping; ✅ (2026-11-24) "Show as a table" under each lap chart (built only when opened).
2.10 ✅ Ghost lap (2026-11-23, v0.15): the duel's two best laps as two cars on the track map, one
    clock (time since each lap started), play/pause, scrub, 1×/2×/4×, gap in metres and seconds,
    shared cursor with the duel chart. x/y used only for position *along* the lap.
2.12 ✅ (2026-11-24) Pace by compound: new-tyre offset vs the hardest compound and wear per lap, one fit
    per race with driver and race-trend terms; shown only when the data pins it (± standard error).
2.13 ✅ (2026-11-24) Sectors: best per sector, theoretical lap vs best lap, fastest per sector marked.
2.14 ✅ (2026-11-27, ADR 0022 proposed) Traffic cost per driver (per-stint fit with a wear/fuel trend),
     race median on the page. Still open: traffic laps that all come first in a stint (the opening
     train) are confounded with early-race effects (Madrid 2026 +1.37 s/lap) — candidate: require the
     two groups to interleave in time.
2.15 ✅ (2026-11-27, ADR 0022 proposed) Undercut value: median gain of the first to stop over the race's
     pit duels (≥ 2), with the range, under the battles; per race in the season view.
2.16 2026 energy "clipping": full throttle with falling speed on a straight = out of deployable energy;
     map where each car clips. Needs validation against known cases first. ~55%. Not started
     (2026-11-27): no labelled cases to validate against yet — needs a list of laps where teams or
     broadcasters confirmed clipping before it can be built honestly.
2.17 ✅ (2026-11-27, ADR 0022 proposed) Race weather in the dataset (schema 17) and, in the season view,
     median wear per compound against track temperature (scatter + table). Descriptive only.
2.11 ✅ Setup fingerprint (2026-11-23, v0.16): top speed vs minimum speed in fast corners, and time
    vs the field median in slow / medium / fast corners. Effects of setup and driving; corner bands
    in ADR 0009 (proposed).
2.8 Optional LLM pass that only rephrases insight facts, never computes numbers (ADR 0004). Not done
    (2026-11-27): needs a paid LLM API at build time — Pablo's call.
2.9 ✅ (2026-11-24) 2025 season (Pablo: 2025 only): 24 debriefs, one list per season on the index;
    lab pages stay on 2026 (proposed). ✅ (2026-11-27) Season view `/debrief/<year>/temporada/`: pit
    duels per driver, race by race (undercut, traffic, track temperature, wear).

## 3. Lab — next features

3.1 Import your own lap from a sim (AMS2 / ACC / iRacing telemetry export) → your braking points vs the ideal for the relief.
    Skipped until Pablo sends a sample export (2026-11-24).
    - Later (C): racing lines from sim exports — a sim's own x/y is a real line (unlike the F1 feed,
      docs/data-sources.md), so two sim laps could be compared across the track. Not built.
3.2 ✅ (2026-11-24) Guided course per track: 5–7 corners in lap order (where elevation moves a GT3's
    braking point most), the challenge as the exercise, observation-only stops when fewer than 5
    zones qualify; progress read from the challenge scoreboard.
3.3 ✅ (2026-11-24) "Realistic" toggle in the challenge: trail braking (tyre force tapers in the last
    35% of the energy drop) and, for F1, MGU-K energy recovered per stop (350 kW cap). Lessons keep the
    simple model. Parameters illustrative (docs/methods.md).
3.4 ✅ (2026-11-24) "Follow the car" camera and keyboard controls for the 3D view (arrows, + −, F, 0).
    (A car-silhouette marker was built in v0.14 and removed in v0.17.1 at Pablo's request: dots read better.)
3.5 More corner names (community-sourced, per circuit).
3.7 ✅ Downforce lesson (2026-11-23, v0.17): slider model of how downforce raises cornering speed,
    with the no-grip-limit case. A model, not data.
3.6 Tracks outside the F1 calendar (Nordschleife, Curvelo) — needs another elevation source. Curvelo: ROADMAP 8.4.

## 4. Validation (from the MVP plan, still open)

4.1 Send São Paulo + Silverstone debriefs and 2 exports to 3–5 PT-BR creators. Passes if ≥ 2 use
    something or ≥ 1 asks for the next race.
4.2 Post a 30–60 s lab clip (Eau Rouge in 3D + Interlagos T1 challenge) in 2–3 sim-racing communities.
    Passes if ≥ 10 specific requests or ≥ 3 changed a braking point.

## 8. Multi-series (experimental)

Experiments build only with `RACECRAFT_EXPERIMENTS=1` and are not public (ADR 0017). (The handoff
called this "4.x"; section 4 already holds the validation plan, so it is section 8.)

8.1 Phase 0 ✅ (2026-11-24): facts re-checked, ADRs 0016–0019 (proposed), licence table in
    docs/data-sources.md, permission e-mail draft (docs/outreach/chronon-vicar.md).
8.2 ✅ (2026-11-24, schema 14) Series-agnostic timing debrief in core: `series` field, `TimingSession` port, slow-lap / safety-car
    estimate, stint-age pace drop (tyre + fuel), schema 14, F1 regression test.
8.3 Chronon PDF adapter and Curvelo 2026 round 1 debriefs (Corrida 1, Corrida 2).
    ✅ (2026-11-24) parser (`src/pipeline/adapters/chronon-pdf.ts`), synthetic tests, download step.
    ✅ (2026-11-24, schema 15) parser verified on the four real PDFs; `buildTimingDebrief`; pages
    `/stock-car/2026/curvelo-1/corrida-1/` and `corrida-2/` (+ EN) with badge, source line, "can't
    show" list, inverted-grid note, recorded start order; e2e + axe.
    ✅ (2026-11-24, night, schema 16) in every build (no flag), `/stock-car/` index + nav item; the
    stewards' notes shown as printed.
    ✅ (2026-11-24, night) `/experimentos/` hub (header item) lists Stock Car and the Curvelo relief
    separately; the relief moved to `/circuitos/curvelo/` (URLs by content, Pablo's choice).
    Open, needs Pablo: the qualifying sheet (to show the qualifying order beside the recorded start);
    what the RES S/Q/A letter and the VAV Speed column are (ask Chronon in the courtesy e-mail).
8.4 Curvelo relief from OSM + Copernicus GLO-30, labelled low precision; derived track JSON under ODbL.
    ✅ (2026-11-24) core (`src/core/track/terrain.ts`) and tests.
    ✅ (2026-11-24) OSM and GeoTIFF readers (D6: `geotiff`), crop in `.cache/dem/`, gates passed,
    page `/circuitos/curvelo/` (was `/stock-car/relevo/curvelo/`) with label, cited accuracy, notices, ODbL track file + note.
    ✅ (2026-11-24, night) OSM and DEM download steps (DEM by HTTP range from the AWS bucket); the
    page gets the Elevation Lab's 3D explorer (no speed: fixed playback pace, stated).
    ✅ (2026-11-27) distance origin at the estimated start/finish line (beside the middle of the pit lane);
    full 4.42 km layout page. Open: compare with a second source (SRTM) if Pablo wants a cross-check.
8.5 GT World Challenge spike (local only): one public results file, car ≠ driver model.
    ✅ (2026-11-24) spike done (ADR 0019 addendum): the public 2026 files are classification PDFs with
    no per-lap times, sectors or driver per lap, so no parser. Revisit if SRO publishes a lap analysis.
8.6 Publication: Pablo decided (2026-11-24, night) that the Stock Car pages ship with the site (ADR 0017
    addendum): derived data only, credit, no PDFs or logos, honour takedown requests. Still to do:
    send the courtesy e-mail once a contact is found. GTWC: nothing to publish (8.5).
8.7 ✅ (2026-11-27) The 2026 season: 19 races in rounds 1–8, 10 and 11, each sheet's header (round,
    circuit, length, date) and winner checked. Left out: round 6's main race (its lap sheet answers 404;
    the listing links round 2's file; ✅ 2026-11-28 built from the listing's laps CSV instead) and round 9
    (endurance, two drivers per car). Round 2 uses the
    STJD-revised results, the only ones published, and says so. ✅ (2026-11-28) Qualifying: the QF
    sheet of every round but 7 (wrong link) gives a "Quali" column; round 1 keeps its original results
    and links the later STJD revision. Still open: the official grid sheets (P1/P2 GRID) and the
    Audace Tech track-temperature page, both on the listings.
8.8 ✅ (2026-11-27, ADR 0023 proposed) Session weather on track-day pages (Open-Meteo, ECMWF IFS + ERA5
    cross-check) and the `/circuito-dos-cristais/` page (event-neutral). Partnership proposal: a separate
    doc (PT-BR), not a site page.
8.9 Track-day telemetry, if drivers opt in: read AiM / RaceChrono / VBOX exports into the F1 duel, ghost
    lap and corner tools; private per-driver pages (none exist yet) and a one-page consent/LGPD note first.
8.10 ✅ (2026-11-27, ADR 0024 proposed) Live rain radar on `/circuito-dos-cristais/`: last ~2 h of
     RainViewer frames, on demand, page-only CSP. Still open: a replay of past sessions, only possible
     from satellite (GOES cloud images, GPM rain estimates), labelled as such.
8.10b ✅ (2026-11-29, ADR 0024 revision 4) Radar full screen and the nearest rain read from the tiles.
8.12 Sharper rain radar (checked 2026-11-29): DECEA's REDEMET has an API (free registration, key) with
     georeferenced CAPPI/MaxCAPPI images from Três Marias/MG (~100 km from Curvelo), Gama/DF, Santa Teresa/MG
     and others; but REDEMET's terms reserve copyright and forbid showing its images framed in other sites,
     so it needs DECEA's written permission (a SAC request) before any use. CEMADEN has no API; Cemig/Igam's
     Mateus Leme radar has no public feed. A paid RainViewer tier stays out (non-commercial, free).
8.13 ✅ (2026-11-29, ADR 0025 addendum) Track-temperature estimate calibrated on Audace Tech's measured
     temperatures (35 Stock Car days, 9 circuits: MAE 3.5 °C); Stock Car race pages show measured vs estimated
     track temperature and the model weather. Still open: Not So Stock sessions (no measurements at track days).
8.11 Relief precision (2026-11-29, ADR 0018 addendum): extra DEMs dropped — every free one predates the
     track (GLO-30 passes 2011–2015; works 2013–2016) or derives from GLO-30 (ANADEM, FABDEM); the precision
     note now says so. Open, by cost: GNSS lap logs from track days (8.9), DLR's TanDEM-X DEM 2020
     (post-construction, science proposal), a survey from the circuit.

## 7. Before publishing (owner decisions)

7.1 Licence: decided 2026-11-23 to keep the proprietary licence (ADR 0008) for now. Revisit (new ADR)
    before announcing the repository as open source.
7.2 ✅ Contact: the owner's GitHub profile in the footer and README (2026-11-23). Switch to the
    repository's issues page once the repository exists.
7.3 Deploy: ✅ target Vercel (2026-11-26, Pablo). Still open: own domain (optional), the Vercel
    secrets in GitHub and the first deploying CI run.

## 6. Data licensing (before anything public or paid)

6.1 Read docs/data-sources.md. Personal and non-commercial use is fine; ads, paid tiers or a public
    product need a licensed data source or F1's permission.

## 5. Tech debt and known limits

5.A From the QA pass of 2026-11-23, not fixed yet:
- Lab page HTML is at 49.8 KB gz of the 50 KB budget (after lesson 3): trim the island payloads
  (explorer + challenge profiles share arrays) before adding more to the lab page.
- ✅ 3D zoom buttons, camera fits portrait canvases, `preserveDrawingBuffer` dropped (2026-11-23).
- `THREE.Clock` deprecation warning: checked 2026-11-24 — react-three-fiber 9.8.2 (latest stable, 14 Oct
  2026) still creates a `THREE.Clock` in its store; three deprecated it in r183 (we run r187). v10 is
  alpha/canary only. A console warning, no behaviour change; revisit when r3f 10 is stable.
- ✅ (2026-11-24) Penalty reason from the incident with the same clock time; Albon's Silverstone
  incident has no reason anywhere in the feed, so it reads "incident (no reason given)". Also fixed:
  drive-through and length-less stop-and-go penalties were not read; unknown reasons said "reason not given".
- ✅ (2026-11-24) Switch windows measure against the field's median gap per lap. Checked first: the
  leader could already show a gain (a common reference cancels out); the real effect was the leader's
  trend being 0 by construction. Net gains moved by a median 0.9 s (p90 3.2 s).
- ✅ (2026-11-24) SC → red → SC is one insight ("7 drivers had already stopped under the safety car;
  the red flag gave everyone else a free tyre change", Mexico City 2026).
- ✅ Ties named for the biggest climber and dry pace; ✅ (2026-11-24) and for the speed trap (8 of the
  45 races have one, e.g. four drivers at 333 km/h in Baku 2025).
- ✅ (2026-11-24) Decided by Pablo: PT-BR lap times keep the dot; documented in AGENTS.md (i18n) and
  tested. Also fixed: 119.9996 s read "1:60.000".

- ✅ (2026-11-24, v0.28) QA leftovers of 2026-11-24 fixed: `.btn`/selects 40 px tall and taller range
  inputs; no sideways flash before phone charts hydrate (wide SVG hidden below 640 px until measured);
  bigger lesson-diagram text on phones; "Replay time" and the replay's end explained; duel lede covers
  stint laps; race-control "no further action"/"served" rows behind a disclosure; tighter table cells
  on phones; search hydrates on load, shows "Ctrl K" off Apple devices, Esc closes at once; stacked
  SC/red labels and pushed-apart line-end labels; focus moves to the profile after "Show on the
  profile"; course lede reworded; og:image:alt; light-theme lane contrast; "No lap (out on L1 or did not
  start)"; a finish time that contradicts the order is withheld (Bahrain 2026, LEC).
- Still open from that pass:
  - Post-race decisions (disqualifications, reversals) need a source — owner decision (see 2026-11-24 note).
  - og:image needs the real `site` (deploy, 1.3).
  - Phone tap targets: section-nav links (28 px) and header links stay small by design (dense nav).
  - 3D relief framing on portrait phones (empty band reported once; not reproduced on 2026-11-24).
  - Bahrain 2026 winning margin reads 2.23 s vs 2.307 s published (feed timing).
  - ✅ (2026-11-24, night) fixed in the test: focus + key press retried until the readout answers (the chart
    re-renders right after hydration and can drop focus). Was: e2e flake (2026-11-24): `dark: lap readout and the open search dialog` timed out once waiting for
    the lap readout during a full run (hydration under load); passed on rerun (4/4). Seen again on
    `[desktop]` in the unflagged full run of 2026-11-24 (late); 16/16 on `--repeat-each 4`.

5.B From the QA pass of 2026-11-24 (late, Stock Car + relief pages, 3 agents). ✅ all fixed 2026-11-27:
  sticky driver cell in the classification tables (F1, Stock Car, Not So Stock); stint chart with a pinned
  label column and a 2 px gap between stints; driver chips as one Tab stop (roving tabindex, arrows/Home/End);
  lap-time chart says "no data (left out)" on excluded laps and uses 0.5 s ticks on narrow ranges; safety-car
  hatch at 34% in the light theme; line-end labels in ink with a coloured dash; phone charts reserve their
  final height before hydration (360 → 360 px measured). Lint: 0 warnings (helpers hoisted; the
  function-scoping style rule is off in `*.test.ts` only).
  Open: the heaviest page is at 49.7 KB gz of 50 KB (São Paulo: CSP hashes and preview tags added ~1.6 KB).
  2026-11-27: the traffic table took it to 51.9 KB; back to 50.0 KB by making five scoped `<style>`
  blocks global (no `data-astro-cid` on every element) and rounding chart coordinates. Zero headroom:
  the next race-page section needs a trim first (candidates: island payload floats, repeated glossary
  popovers per section).

5.0b ✅ (2026-11-24) Tables: `.table-scroll` is positioned, so an `.sr-only` cell off the right edge of a phone
    no longer widens the page (seen on the Stock Car table).

5.0 ✅ (2026-11-24) "Kuala Lumpur" on the 2026 Bahrain GP: the race really was moved to Sepang, Malaysia
    (F1: "Bahrain Grand Prix in Malaysia", 4 Oct 2026). Pages now show "Sepang (Malásia)" / "Sepang
    (Malaysia)" (`circuitName`, src/i18n/events.ts); upstream data left as is.

5.1 Chart text scales with width on large screens (fixed viewBox, ADR 0005).
5.2 three.js chunk is 936 KB (245 KB gzipped), loaded only on lab pages when the relief is visible; try importing OrbitControls from three's examples instead of drei, and measure.
5.3 Export e2e checks the downloads happen and are named right, not the image content; add a visual check.
5.5 `astro check` and `tsc` both run in `typecheck`; check whether `astro check` alone covers `.ts`.
