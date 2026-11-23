# 0005 — Charts are React SVG components, server-rendered, reused by islands

Status: proposed.

## Options
| Option | For | Against |
| --- | --- | --- |
| **Own React SVG components + d3-scale/d3-shape** | Same component renders statically (zero JS) or inside an island; full control of bands, labels, export | We maintain axes and layout ourselves |
| Chart library (Recharts, visx, ECharts) | Faster for standard charts | The domain charts (race strip, stint Gantt, phase/SC bands, duel) are custom anyway; heavier bundles; client-only for some |
| Canvas | Fast for many points | No SSR, worse accessibility and export |

## Decision
React SVG with a shared geometry module (`src/components/charts/geometry.ts`), fixed 760-unit
viewBox, horizontal scroll under 640 px, colours from CSS variables.

## Consequences
- Static charts cost no JS; interactive ones (`LapExplorer`) wrap the same `LapChart`.
- Chart text scales with width on large screens; a responsive-width renderer is a ROADMAP item.
