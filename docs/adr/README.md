# Architecture decision records

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-stack-astro-react-islands.md) | Astro 7 static site with React islands | accepted (Pablo, 2026-11-23) |
| [0002](0002-layers-and-boundary-test.md) | Four layers with an enforced import boundary | proposed |
| [0003](0003-generated-datasets.md) | Generated, gitignored, schema-versioned datasets read as content collections | proposed |
| [0004](0004-insights-as-facts.md) | Insights are facts in core; wording lives in i18n | proposed |
| [0005](0005-charts-as-react-svg.md) | Charts are React SVG components, server-rendered, reused by islands | proposed |
| [0006](0006-telemetry-endpoint.md) | Telemetry traces served as static JSON fetched on demand | proposed |
| [0007](0007-i18n-routing.md) | PT-BR at the root, English under /en/, typed message parity | accepted (Pablo, 2026-11-23) |
| [0008](0008-proprietary-license.md) | Proprietary license for now | accepted (Pablo, 2026-11-23) |
| [0009](0009-corner-classes.md) | Corner classes (slow/medium/fast bands, flat-out rule) for the setup fingerprint | proposed (reference: Pablo) |
| [0010](0010-per-driver-stint-laps.md) | Stint laps served per driver; lap menu in the main telemetry file | proposed (best lap per stint: Pablo) |
| [0011](0011-search-index-endpoint.md) | Quick-search index as a static JSON per locale | proposed |
| [0012](0012-share-images-build-time.md) | Share images at build time: layout, inlined fonts, URLs | proposed (Satori + resvg: Pablo) |
| [0013](0013-seasons-and-track-seasons.md) | Several seasons for debriefs, one for the lab | proposed (2025 only: Pablo) |
| [0014](0014-race-analysis-rules.md) | Race analysis rules of the 2026-11-24 round | proposed (quali, field median: Pablo) |
| [0015](0015-lab-course-and-realistic-model.md) | Guided course, realistic braking model, payload encoding | proposed |
| [0016](0016-multi-series-model.md) | Multi-series: one `Debrief` with `series`, experiment-only routes | proposed (D1, D2 defaults) |
| [0017](0017-stock-car-source-and-licence.md) | Stock Car timing from Chronon PDFs; local-only until permission | proposed (D3, D4 defaults) |
| [0018](0018-terrain-relief-low-precision.md) | Curvelo relief from OSM + Copernicus DEM, low precision, no braking model | proposed (D5 default) |
| [0019](0019-gtwc-spike-scope.md) | GT World Challenge: feasibility spike only | proposed |
| [0021](0021-security-headers-csp.md) | CSP: Astro's hashed meta policy + security headers in vercel.json | proposed |
| [0022](0022-season-traffic-undercut-weather.md) | Traffic cost, undercut value, race weather, season view | proposed |
| [0023](0023-session-weather-and-cristais-page.md) | Session weather from Open-Meteo (two models); Circuito dos Cristais page | proposed |
| [0025](0025-weather-now-and-track-temperature.md) | Weather now and an estimated track temperature beside the radar | accepted (Pablo, 2026-11-29) |
| [0024](0024-live-rain-radar.md) | Live rain radar (RainViewer, on demand, page-only CSP) | accepted (Pablo, 2026-11-29) |
| [0020](0020-not-so-stock-speedhive.md) | Not So Stock track-day demo from MYLAPS Speedhive | accepted (scope: Pablo); rules, names proposed |

"proposed" = implemented this way at v0.7, waiting for the owner's review. Changing one means a new
ADR that supersedes it, not an edit. Template: Context · Options · Decision · Consequences.
