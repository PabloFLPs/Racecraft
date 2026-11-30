# Changelog

Generated from git history by `scripts/version.ts` (Conventional Commits). Do not edit by hand:
write a good commit message instead, then run `npm run changelog`.

## 0.60.0 — 2026-11-29

### Features

- **stock-car:** download the official grid sheets the listings link (parser next) (a2dcef7)

## 0.59.0 — 2026-11-29

### Features

- **weather:** calibrate the track-temperature estimate; track and weather on Stock Car races (1a12d8b)

## 0.58.0 — 2026-11-29

### Features

- **radar:** full screen and the nearest rain, read from the radar tiles (974dca3)

## 0.57.3 — 2026-11-29

### Fixes

- **lab:** draw the 3D view on demand; e2e waits for hydration before clicking (22fc73e)

## 0.57.2 — 2026-11-29

### Fixes

- **deps:** override satori's fflate to 0.8.3 (GHSA-px8p-9vwx-vf98) (c0e1e9f)

## 0.57.1 — 2026-11-28

### Fixes

- **stock-car:** ignore the byte-order mark at the start of Chronon's laps CSV (8f76bea)

## 0.57.0 — 2026-11-28

### Features

- **stock-car:** round 6's main race from the laps CSV; disqualified cars no longer dropped (67457a7)

## 0.56.0 — 2026-11-28

### Features

- **radar:** weather now, wind and an estimated track temperature; centre, live, smoother shortcuts (220dfce)

## 0.55.0 — 2026-11-28

### Features

- **stock-car:** qualifying position on every race, and round 1's later STJD revision (8c6496c)

## 0.54.0 — 2026-11-28

### Features

- **experiments:** rain radar on a real map that zooms and loops by itself (a9e3e2e)

## 0.53.0 — 2026-11-28

### Features

- **experiments:** the Experimentos page in three shelves (ed576a3)

## 0.52.0 — 2026-11-27

### Features

- **experiments:** the rain radar becomes a map screen with broadcast controls (eb39a38)

## 0.51.0 — 2026-11-27

### Features

- **stock-car:** the 2026 season, rounds 1 to 11 (ee1715f)

## 0.50.0 — 2026-11-27

### Features

- **experiments:** live rain radar around Circuito dos Cristais (6597a28)

## 0.49.1 — 2026-11-27

### Fixes

- **experiments:** the full layout's description names no event (7946ea0)

## 0.49.0 — 2026-11-27

### Features

- **experiments:** a Circuito dos Cristais page (2973ad8)

## 0.48.0 — 2026-11-27

### Features

- **experiments:** weather during a track-day session, from two open models (3ddc536)

## 0.47.0 — 2026-11-27

### Features

- **debrief:** traffic cost, undercut value and a season view (ca514db)

## 0.46.1 — 2026-11-27

### Performance

- **web:** lighter pages — global styles, rounded chart coordinates, a swatch class (781a2b6)

## 0.46.0 — 2026-11-27

### Features

- **data:** race weather in the debrief dataset (schema 17) (856da1b)

## 0.45.1 — 2026-11-27

### Fixes

- **web:** the open QA items on tables, charts and keyboard use (79dd81c)

## 0.45.0 — 2026-11-27

### Features

- Curvelo relief from the start/finish line, and the full 4.42 km layout (a2b16f2)

## 0.44.0 — 2026-11-27

### Features

- **web:** Content Security Policy and security headers (b5eb7a6)

## 0.43.0 — 2026-11-27

### Features

- **web:** link previews on every page and the Not So Stock pages (aece111)

## 0.42.0 — 2026-11-27

### Features

- **pipeline:** Not So Stock track-day sessions from MYLAPS Speedhive (aebc077)

## 0.41.0 — 2026-11-27

### Features

- **pipeline:** --refresh-days downloads recent races again (c7be5b5)

## 0.40.2 — 2026-11-27

### Fixes

- **web:** theme switch as one cross-fade instead of per-element transitions (7a72faf)

## 0.40.1 — 2026-11-26

### Fixes

- **web:** real site URL for share images and canonical links (985ef29)

## 0.40.0 — 2026-11-24

### Features

- **web:** Experimentos hub; the Curvelo relief leaves the Stock Car section (044c4c0)

## 0.39.0 — 2026-11-24

### Features

- **debrief:** stewards' notes on the Stock Car pages (59a789a)

## 0.38.0 — 2026-11-24

### Features

- **lab:** Curvelo in 3D, with the Elevation Lab's track explorer (5ac5a92)

## 0.37.0 — 2026-11-24

### Features

- **debrief:** Stock Car and Curvelo pages in every build (c542013)

## 0.36.0 — 2026-11-24

### Features

- **pipeline:** download the OSM export and read the DEM tile remotely (233b58d)

## 0.35.3 — 2026-11-24

### Fixes

- **debrief:** Stock Car page wording and accuracy from the QA pass (e6c926e)

## 0.35.2 — 2026-11-24

### Fixes

- **pipeline:** one team colour per round on the Stock Car pages (b15c0dd)

## 0.35.1 — 2026-11-24

### Fixes

- **web:** keep chart labels readable and inside the plot (446f4d0)

## 0.35.0 — 2026-11-24

### Features

- **lab:** experimental Curvelo relief page with ODbL track file (74612cd)

## 0.34.0 — 2026-11-24

### Features

- **pipeline:** Curvelo relief from OpenStreetMap and Copernicus GLO-30 (f099b78)

## 0.33.0 — 2026-11-24

### Features

- **debrief:** experimental Stock Car pages for Curvelo 2026 round 1 (e626a9b)

## 0.32.1 — 2026-11-24

### Fixes

- **web:** keep screen-reader text inside scrolling tables (baeb563)

## 0.32.0 — 2026-11-24

### Features

- **pipeline:** build Stock Car timing debriefs from the Chronon sheets (c00aaee)

## 0.31.1 — 2026-11-24

### Fixes

- **pipeline:** read Chronon results and lap charts as printed on the real sheets (73ee706)

## 0.31.0 — 2026-11-24

### Features

- **core:** terrain relief math for circuits without car positions (1753aa5)

## 0.30.0 — 2026-11-24

### Features

- **pipeline:** Chronon timing PDF parser and download step (experiments) (b911489)

## 0.29.0 — 2026-11-24

### Features

- **core:** series field and timing-only analyses (schema 14) (d5fd8d7)

## 0.28.0 — 2026-11-24

### Features

- **debrief:** pace by compound and sectors (37cfc04)

## 0.27.12 — 2026-11-24

### Performance

- **debrief:** lap-chart payloads as integer deltas (d9c81ae)

## 0.27.11 — 2026-11-24

### Fixes

- **web:** the QA leftovers — tap targets, hydration flash, labels, search, race-control list (a6ad879)

## 0.27.10 — 2026-11-24

### Fixes

- **web:** fixes from the UI and accessibility QA pass (b7bd95f)

## 0.27.9 — 2026-11-24

### Fixes

- **core:** fixes from the content QA pass (post-race penalties, SC stops, qualifying, timeline) (20332db)

## 0.27.8 — 2026-11-24

### Fixes

- **web:** phone fixes from the mobile QA pass (1ddeb3a)

## 0.27.7 — 2026-11-24

### Fixes

- **i18n:** show the 2026 Bahrain GP's venue as Sepang (Malaysia), not "Kuala Lumpur" (126dffc)

## 0.27.6 — 2026-11-24

### Fixes

- **lab:** Interlagos corner names checked against a cited source (03f5afd)

## 0.27.5 — 2026-11-24

### Fixes

- **i18n:** document the lap-time dot in PT-BR, and round lap times to the millisecond first (f5c8203)

## 0.27.4 — 2026-11-24

### Fixes

- **core:** name every driver tied on the speed-trap maximum (a479be8)

## 0.27.3 — 2026-11-24

### Fixes

- **core:** SC → red flag → SC told as one incident (6e0ff4b)

## 0.27.2 — 2026-11-24

### Fixes

- **core:** switch windows measure gaps against the field's median gap, not the lap leader (92c3212)

## 0.27.1 — 2026-11-24

### Fixes

- **core:** penalty reasons from the incident's clock time, drive-throughs, unknown reasons kept (8170bc1)

## 0.27.0 — 2026-11-24

### Features

- **lab:** camera that follows the car, and keyboard controls for the 3D view (97bfac1)

## 0.26.0 — 2026-11-24

### Features

- **lab:** "realistic" braking model in the challenge — trail braking and F1 energy recovery (412fc99)

## 0.25.0 — 2026-11-24

### Features

- **lab:** guided course of 5–7 corners per track, with the challenge as the exercise (f2aa6eb)

## 0.24.2 — 2026-11-24

### Performance

- **lab:** profile payloads as integer deltas (lab page 49.5 → 33.2 KB gz) (baccf04)

## 0.24.1 — 2026-11-24

### Fixes

- **web:** Enter in quick search works before the index has loaded (30a82e4)

## 0.24.0 — 2026-11-24

### Features

- **pipeline:** 2025 season debriefs, one list per season on the race index (cd502eb)

## 0.23.0 — 2026-11-24

### Features

- **debrief:** share image per race, rendered at build time (2f91b78)

## 0.22.0 — 2026-11-24

### Features

- **debrief:** race-control timeline aligned with the race strip (506a622)

## 0.21.1 — 2026-11-24

### Performance

- **web:** fetch the quick-search index on first open instead of inlining it (c706fc9)

## 0.21.0 — 2026-11-24

### Features

- **debrief:** tyre wear per stint, fuel-corrected (57e2934)

## 0.20.0 — 2026-11-24

### Features

- **debrief:** qualifying position and places gained since qualifying (44edb1e)

## 0.19.0 — 2026-11-24

### Features

- **debrief:** duel on any lap — best lap per stint, fetched per driver (600b70a)

## 0.18.0 — 2026-11-24

### Features

- **debrief:** chart drivers in the link, phone-width charts, table view for lap charts (2f0a744)

## 0.17.1 — 2026-11-23

### Fixes

- **lab:** car markers back to dots (the silhouette read poorly at map scale) (62d41da)

## 0.17.0 — 2026-11-23

### Features

- **lab:** downforce lesson — how wings raise the speed through a flat corner (68f83e8)

## 0.16.0 — 2026-11-23

### Features

- **debrief:** setup fingerprint — straight vs fast-corner speed, time per corner type (c69a5e2)

## 0.15.0 — 2026-11-23

### Features

- **debrief:** ghost lap — the duel's two best laps as cars on the track map (f2f4840)

## 0.14.0 — 2026-11-23

### Features

- **lab:** car marker that faces the direction of travel, in 3D and on a 2D map (2ea48cd)

## 0.13.1 — 2026-11-23

### Fixes

- **web:** track the telemetry endpoint that .gitignore's data/ rule hid (99ad557)

## 0.13.0 — 2026-11-23

### Features

- **web:** link the author's GitHub profile in the footer as the contact (40eed4c)

## 0.12.0 — 2026-11-23

### Features

- **web:** section navigation, "my driver", glossary and quick search (6a14320)

## 0.11.1 — 2026-11-23

### Performance

- **web:** compact island payloads and lighter SVG paths; size budget in CI (c81b3d2)

## 0.11.0 — 2026-11-23

### Features

- **debrief:** duel deep links (?duel=HAM-RUS) and ties named in the dry-pace insight (a574fc9)

## 0.10.0 — 2026-11-23

### Features

- **lab:** zoom buttons and a camera that fits the canvas; drop preserveDrawingBuffer (f939933)

## 0.9.0 — 2026-11-23

### Features

- **web:** a real footer — sections, data source with links, version and disclaimer (5d3ad10)

## 0.8.2 — 2026-11-23

### Fixes

- **web:** legible themed exports, keyboard chart reading, accessible sliders and focus, PT-BR/EN wording from QA (2615604)

## 0.8.1 — 2026-11-23

### Fixes

- **core:** insights a journalist can quote — SC finishes, retirements, tied climbers, front battles first, honest stop counts (641df73)

## 0.8.0 — 2026-11-23

### Features

- **web:** light theme and quality-of-life motion; fix the 3D lap button and recenter (80e91e5)

## 0.7.6 — 2026-11-23

### Fixes

- **i18n:** rewrite awkward PT-BR strings per the PT-BR writing playbook; localised Grand Prix names (0521cee)

## 0.7.5 — 2026-11-23

### Fixes

- **web:** challenge requests survive hydration, page-lifetime scores without storage, consistent stop counts, live duel export (5be58a8)

## 0.7.4 — 2026-11-23

### Fixes

- **core:** retirements without a timed lap, lap 1 in dry pace, gap to the lap leader, strongest vertical extremes (c83feac)

## 0.7.3 — 2026-11-23

### Fixes

- **debrief:** duel delta axis gets numeric ticks; corner and legend labels no longer overlap (94ecdb9)

## 0.7.2 — 2026-11-23

### Fixes

- **debrief:** word the stops note as "17 drivers with 2 stops" instead of a label soup (9be9265)

## 0.7.1 — 2026-11-23

### Performance

- **lab:** draw index mini-maps as elevation-banded polylines (lab index 613 KB → 133 KB) (326f72e)

## 0.7.0 — 2026-11-23

### Features

- **lab:** track pages with 3D relief, elevation profile, MDX lessons and braking challenge (870f8c9)

## 0.6.0 — 2026-11-23

### Features

- **web:** home, season index with filters and elevation lab index (ad7be34)

## 0.5.0 — 2026-11-23

### Features

- **debrief:** race pages with server-rendered charts and interactive islands (bc163a3)

## 0.4.0 — 2026-11-23

### Features

- **i18n:** PT-BR and EN messages with typed parity and per-locale insight writers (95bd67f)

## 0.3.0 — 2026-11-23

### Features

- **core:** telemetry duel comparison, what-if re-ranking and locale-aware formatting (961cd8c)

## 0.2.0 — 2026-11-23

### Features

- **pipeline:** build race and track datasets from TracingInsights with cache, offline and refresh modes (db1759f)

## 0.1.0 — 2026-11-23

### Features

- **core:** race analysis, strategy and track physics domain with structured insights (1f1b6f7)
