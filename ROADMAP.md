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

1.1 Qatar and Abu Dhabi: `npm run data` as soon as TracingInsights publishes; check the report.
1.2 ✅ workflow written (`.github/workflows/ci.yml`), not run yet: push to GitHub to try it. CI (GitHub Actions): `npm run check`, `changelog:check`, build with the cached São Paulo race, e2e + axe.
1.3 Deploy (static): Cloudflare Pages or Vercel, CSP + security headers, a data step per ADR 0003
    (CI job running `npm run data` and caching `.cache/`).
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
2.3 Shareable deep links: ✅ `?duel=NOR-VER`; ✅ drivers per lap chart (2.6b); still to do: active section.
2.4 ✅ (2026-11-24) Tyre wear per slick stint (fuel-corrected slope), grouped by compound, least wear
    marked; drying-track stints flagged. Method and confidence in docs/methods.md.
2.5 ✅ (2026-11-24) Race-control timeline: track and stewards lanes on the race strip's lap grid,
    then the messages verbatim (English, marked `lang="en"` on PT-BR pages).
2.6 ✅ (2026-11-24) Share image per race and locale (`/og/<locale>/<year>/<slug>.png`, 1200×630):
    Satori + resvg at build time (Pablo), Open Graph tags and a download link in the summary. The
    og:image URL uses `site` in astro.config.ts — still the placeholder `racecraft.local` until deploy (1.3).
2.6b ✅ (2026-11-24, v0.18) Lap charts keep their drivers in the link (`?positions=`, `?gaps=`, `?laps=`);
     lap charts and the duel draw at the container width below 640 px. Still scrolling on phones: the
     server-rendered charts (stints, pace bars, switch windows, setup scatter) — they can't measure.
2.7 ✅ Keyboard lap stepping; ✅ (2026-11-24) "Show as a table" under each lap chart (built only when opened).
2.10 ✅ Ghost lap (2026-11-23, v0.15): the duel's two best laps as two cars on the track map, one
    clock (time since each lap started), play/pause, scrub, 1×/2×/4×, gap in metres and seconds,
    shared cursor with the duel chart. x/y used only for position *along* the lap.
2.11 ✅ Setup fingerprint (2026-11-23, v0.16): top speed vs minimum speed in fast corners, and time
    vs the field median in slow / medium / fast corners. Effects of setup and driving; corner bands
    in ADR 0009 (proposed).
2.8 Optional LLM pass that only rephrases insight facts, never computes numbers (ADR 0004).
2.9 ✅ (2026-11-24) 2025 season (Pablo: 2025 only): 24 debriefs, one list per season on the index;
    lab pages stay on 2026 (proposed). Still to do: season-level views (who gained most from strategy).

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
3.6 Tracks outside the F1 calendar (Nordschleife, Curvelo) — needs another elevation source.

## 4. Validation (from the MVP plan, still open)

4.1 Send São Paulo + Silverstone debriefs and 2 exports to 3–5 PT-BR creators. Passes if ≥ 2 use
    something or ≥ 1 asks for the next race.
4.2 Post a 30–60 s lab clip (Eau Rouge in 3D + Interlagos T1 challenge) in 2–3 sim-racing communities.
    Passes if ≥ 10 specific requests or ≥ 3 changed a braking point.

## 7. Before publishing (owner decisions)

7.1 Licence: decided 2026-11-23 to keep the proprietary licence (ADR 0008) for now. Revisit (new ADR)
    before announcing the repository as open source.
7.2 ✅ Contact: the owner's GitHub profile in the footer and README (2026-11-23). Switch to the
    repository's issues page once the repository exists.
7.3 Deploy: postponed (2026-11-23). Still open: target, domain, first CI run on GitHub.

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

- From the QA pass of 2026-11-24 (mobile), not fixed:
  - Tap targets under 40 px on phones: "Termos" (32 px), most `.btn` (36 px), section-nav links (28 px),
    range thumbs (16 px). Raising `.btn` affects every page; decide together with a type-scale pass.
  - Island charts first render at 760 units, then re-render at the phone's width after hydration
    (`client:visible`): a visible reflow, and section-nav jumps land a little off until islands settle.
  - Lesson diagrams (server SVG) scale down to ~7–9 px text on phones.
  - Ghost lap total ("0:00.000 de 1:12.696") is the replay length on the shared grid, shorter than both
    lap times; label it as the replay or show the lap times.
  - Race-control message list is long on phones (~2,700 px at São Paulo); consider collapsing
    "no further action" and "penalty served" rows.
  - 3D relief leaves an empty band under the track on portrait phones.
  - Tyre-wear and classification tables scroll sideways at 360 px (12 and 62 px).

- From the QA pass of 2026-11-24 (content), not fixed (no source in the public feed):
  - Post-race decisions: disqualifications (Las Vegas 2025: Norris and Piastri) and penalties reversed
    after the race (Antonelli, Australia 2025, from memory ~85%) are not in the data; the classification
    note says so. A results source (or a small hand-kept list with citations) would fix it — owner decision.
  - A car that did not start shows as "Retired" with 0 laps (Colapinto, Britain 2025).
  - Bahrain 2026: one sesT glitch puts LEC (P4) at +26.8 s behind HAD (P5, +8.7 s); the winning margin
    reads 2.23 s vs 2.307 s published.
  - "Least wear" is only given to a positive slope now; negative slopes still lead the list (they are
    explained in the note).

- From the QA pass of 2026-11-24 (UI and accessibility), not fixed:
  - Ctrl+K before the search island hydrates (`client:idle`) goes to the browser; the key hint shows
    "⌘K" on Linux/Windows; the first Esc only clears the field.
  - Ghost-lap clock shows the replay length on the shared grid, not the lap time (also in the mobile list);
    the duel lede still says "fastest race lap" when a stint lap is chosen.
  - Label collisions: band labels "safety car"/"red flag" at Mexico L44–45; line-end labels (ANT/RUS) in #trace.
  - "Show on the profile" moves the cursor and scrolls but keeps focus on the course button.
  - The course lede says "where the relief moves the braking point most", but on some tracks most stops
    have a small effect (Spa: 3 of 5) — reword or set a minimum effect.
  - og:image uses the placeholder `site` (racecraft.local) until deploy (ROADMAP 1.3); no og:image:alt.
  - Light theme: grey "no further action" cells in the race-control stewards lane have low non-text contrast.

5.0 ✅ (2026-11-24) "Kuala Lumpur" on the 2026 Bahrain GP: the race really was moved to Sepang, Malaysia
    (F1: "Bahrain Grand Prix in Malaysia", 4 Oct 2026). Pages now show "Sepang (Malásia)" / "Sepang
    (Malaysia)" (`circuitName`, src/i18n/events.ts); upstream data left as is.

5.1 Chart text scales with width on large screens (fixed viewBox, ADR 0005).
5.2 three.js chunk is 936 KB (245 KB gzipped), loaded only on lab pages when the relief is visible; try importing OrbitControls from three's examples instead of drei, and measure.
5.3 Export e2e checks the downloads happen and are named right, not the image content; add a visual check.
5.5 `astro check` and `tsc` both run in `typecheck`; check whether `astro check` alone covers `.ts`.
