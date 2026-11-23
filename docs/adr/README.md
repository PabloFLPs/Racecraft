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

"proposed" = implemented this way at v0.7, waiting for the owner's review. Changing one means a new
ADR that supersedes it, not an edit. Template: Context · Options · Decision · Consequences.
