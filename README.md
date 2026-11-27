# Racecraft

Post-race **F1 debriefs** and an **elevation lab** for braking, built from public timing data.
A personal project (proprietary, see [LICENSE](LICENSE)). Português: [README.pt-BR.md](README.pt-BR.md).

- **Debrief** (`/debrief/<year>/<race>/`): race strip, talking points, classification, dry pace,
  positions, strategy and pit-stop battles, tyre-switch windows with a what-if, gap to the leader,
  a telemetry duel for any two drivers, lap times, PNG / 9:16 / text export.
- **Elevation lab** (`/lab/<year>/<track>/`): the track in 3D at its real altitude with lap playback,
  elevation profile, two physics lessons, every real braking zone read for slope and crest/compression,
  and a braking challenge on the real elevation.
- **Experiments** (`/experimentos/`), marked "Experimental" on every page:
  - **Stock Car** (`/stock-car/<year>/<round>/<race>/`): debriefs from Chronon's official timing PDFs
    only (positions, lap and sector times, stints, a likely safety car estimated from lap times).
  - **Curvelo relief** (`/circuitos/curvelo/`): Circuito dos Cristais in 3D and its altitude profile
    from Copernicus DEM + OpenStreetMap, low precision.
- PT-BR at `/`, English at `/en/`.

## Quick start

```bash
nvm use               # Node ≥ 22.23 (see .nvmrc); TypeScript runs natively in Node for the pipeline
npm install
npm run data          # download + cache public data (see Data sources), write data/
npm run dev           # http://localhost:4321
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run data` | Build datasets into `data/` (`--offline`, `--refresh`, `--only races\|tracks`, `--event "…"`, `--generated-at <iso>`) |
| `npm run dev` / `build` / `preview` | Astro dev server, static build into `dist/`, serve `dist/` |
| `npm run check` | oxlint + `tsc` + `astro check` + Vitest |
| `npm run test:e2e` | Playwright smoke + axe on desktop and mobile (needs a build) |
| `npm run changelog` | Regenerate `CHANGELOG.md` and `package.json` version from git history |
| `npm run changelog:check` | Fail if either is out of date |

## Layout

```
src/core/          pure domain: race analysis, strategy, insights, duel, what-if, track profile, physics
src/application/   use cases (build a Debrief / TrackPage) behind ports — no I/O
src/pipeline/      Node only: download + cache (TracingInsights, Chronon, OSM, Copernicus), adapters, CLI
src/i18n/          locales, formatting, PT-BR (source) and EN messages, insight writers
src/components/    Astro + React components that render on the server (charts are React SVG)
src/islands/       React components that hydrate in the browser (pickers, duel, 3D, challenge, export)
src/pages/         routes; [...locale] gives "/" (PT-BR) and "/en/" from one file
src/content/       MDX lessons per locale
data/              generated datasets (gitignored) · .cache/ raw upstream files (gitignored)
docs/              architecture, data pipeline, methods, design, ADRs
```

## Data sources

`npm run data` downloads what is missing into `.cache/` (gitignored), once per file, and rebuilds `data/`:

| Source | For | Cached as |
| --- | --- | --- |
| TracingInsights (GitHub JSON, Apache-2.0) | F1 debriefs and the lab | `.cache/<year>/…` |
| Chronon timing PDFs (Stock Car) | Stock Car debriefs | `.cache/stockcar/<year>/` (never committed or served) |
| OpenStreetMap API (ODbL) | Curvelo centreline | `.cache/osm/curvelo.osm` |
| Copernicus DEM GLO-30, AWS Open Data | Curvelo altitude (HTTP range reads, only the tiles needed) | `.cache/dem/curvelo-crop.json` |
| MYLAPS Speedhive results API | Not So Stock Challenge (one 2024 session, ADR 0020) | `.cache/speedhive/` (JSON; no transponder ids kept) |

`--offline` uses only `.cache/`. A missing file or a failed download is listed in `data/report.json`
and makes `npm run data` exit non-zero, locally and in CI. CI (`.github/workflows/ci.yml`) runs on every
push and pull request, every Thursday, by hand, and when an hourly check (Friday to Tuesday) sees new
TracingInsights commits; it restores `.cache/`, runs `npm run data` online (races of the last 10 days
downloaded again), checks and tests the build, and on `main` deploys that build to Vercel (setup and
limits: [docs/deploy.md](docs/deploy.md)). Licences, credits and limits: [docs/data-sources.md](docs/data-sources.md); how each
step works: [docs/data-pipeline.md](docs/data-pipeline.md).

## Documentation

- [AGENTS.md](AGENTS.md): rules for anyone (human or AI) changing the code. Read first.
- [PRODUCT-SPEC.md](PRODUCT-SPEC.md): who it is for, what each feature must do, non-goals.
- [ROADMAP.md](ROADMAP.md): what is done, what is next, the improvement plan.
- [IMPLEMENTATION-CONTEXT.md](IMPLEMENTATION-CONTEXT.md): dated log of decisions and why.
- [docs/architecture.md](docs/architecture.md) ([PT-BR](docs/architecture.pt-BR.md)) ·
  [docs/data-pipeline.md](docs/data-pipeline.md) · [docs/methods.md](docs/methods.md) ·
  [docs/design.md](docs/design.md) · [docs/deploy.md](docs/deploy.md) · [docs/adr/](docs/adr/)
- [docs/data-sources.md](docs/data-sources.md): where the data comes from, how reliable it is, what the licence allows.
- [CHANGELOG.md](CHANGELOG.md): generated from commits.

Data: [TracingInsights](https://github.com/TracingInsights) (Apache-2.0), via FastF1. Unofficial project.

## Contact

Bugs, ideas or takedown requests: [Pablo FELPs on GitHub](https://github.com/PabloFLPs).
