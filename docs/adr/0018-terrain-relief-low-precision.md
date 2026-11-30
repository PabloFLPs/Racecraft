# 0018 — Curvelo relief from terrain data, labelled low precision

Status: proposed (2026-11-24). D5 default applied (relief only, no braking model).

## Context
The F1 lab derives elevation from the cars' position z (docs/data-sources.md). Circuito dos Cristais
(Curvelo, 3,330 m, 16 corners, anticlockwise) has no car positions, so its relief needs a
terrain model and a centreline from elsewhere. There is no Stock Car speed trace, so the lab's
braking physics have no input there.

## Options
- Elevation: **Copernicus DEM GLO-30** (free licence, ~30 m posting, a *surface* model: buildings and
  trees included) or **SRTM 1″** (public domain, ~30 m, older). Survey data: none public found.
- Centreline: **OpenStreetMap** `highway=raceway` (ODbL) or tracing satellite imagery (licence
  issues, more error).
- Physics: none, or a braking model fed by a guessed speed trace.

## Decision
- Centreline from OSM; elevation from Copernicus GLO-30, falling back to SRTM if the tile can't be
  fetched. Sample every ~10 m with bilinear interpolation, smooth with a window ≥ 30 m, report
  min/max and total climb.
- Gates: the OSM length must be within 3% of 3,330 m and the direction anticlockwise; otherwise the
  relief is reported and not published.
- The page carries a mandatory precision label (PT-BR source): "Relevo de baixa precisão — estimado a
  partir de um modelo de superfície por satélite de 30 m; erro típico de alguns metros; arquibancadas
  e árvores perto da pista podem aparecer como elevações." The cited vertical accuracy comes from the
  Copernicus product handbook (checked in phase 3).
- Corner markers come from OSM curvature, labelled "curvas estimadas" (no official numbering source).
- **No braking model** (D5): no invented speed trace.
- Attribution: the Copernicus notices from the licence's Art. 6 (b, c) and "© OpenStreetMap
  contributors" next to the relief; the derived track JSON is offered under ODbL (ADR 0017 table in
  docs/data-sources.md).

## Consequences
- A relief good for the *shape* of the lap (where it climbs and drops), not for metre-level numbers.
- Experiment-only, like the Stock Car pages (ADR 0017).

## Addendum (phase C, 2026-11-24)

- **D6 (default applied, proposed):** `geotiff` 3.0.5 (MIT, `engines: node >=10.19`), pinned exactly as
  a devDependency, allowed by the architecture test only in `src/pipeline/adapters/dem-geotiff.ts`
  (as pdf.js in the Chronon adapter). It brings 8 small transitive packages. It is needed only to cut
  the crop: once `.cache/dem/curvelo-crop.json` exists (21 KB), the pipeline reads the crop and does not
  load `geotiff`, and the 41 MB tile can be deleted. Alternative not taken: a reader on `node:zlib`
  (DEFLATE + floating-point predictor, ~120 lines) — no dependency, more code to own.
- **Gates passed** on the real files: 3,304.5 m (−0.8%), anticlockwise. The centreline is chosen as the
  only closed raceway loop within the length gate; if a future export has two, the build fails rather
  than guess. OSM names this loop "Curvelo Short"; the page says so.
- **Vertical accuracy cited** (Copernicus DEM Product Handbook v5.0, tables 1 and 12) next to the
  precision label.
- **Page (proposed URL):** `/stock-car/relevo/curvelo/` (+ `/en/`), linked from the Curvelo race pages;
  experiment-only. The derived track (`/data/experiments/curvelo-track.json`: points every 10 m with
  latitude, longitude and height) is offered under ODbL with `/data/experiments/LICENSE-ODbL.txt`
  beside it; both are built only with `RACECRAFT_EXPERIMENTS=1`.
- Still no braking model (D5).

## Addendum (2026-11-24, night): downloads and the 3D track

- **Downloads:** the OSM export comes from one API 0.6 `map` call for the box of Pablo's export; the
  GLO-30 crop is read by HTTP range from `copernicus-dem-30m.s3.amazonaws.com` (COG: only the tiles under
  the crop; tested against a local range server serving the real tile: identical crop, < 5 MB moved).
  `--offline` fetches nothing. The sandboxes can't reach these hosts; a Mac or CI can.
- **3D track (Pablo's request):** the relief page reuses the Elevation Lab's `TrackExplorer`, fed from
  terrain (OSM plan in metres, DEM altitude and gradient). Without speed data it draws no speed line or
  braking, shows no km/h, and plays back at a fixed 100 km/h, which the page says. Still no braking
  model (D5). "Altitude ao longo da volta" is unchanged.

## Addendum (2026-11-24, night): its own section

Pablo's choice: the relief isn't about Stock Car, so it leaves that section. It moves to
`/circuitos/curvelo/` (+ `/en/`), listed in the `/experimentos/` hub beside Stock Car; URLs describe the
content, so an experiment that graduates keeps its address. Its footer credits Copernicus and OSM only.

## Addendum (2026-11-27) — start/finish origin and the full layout
- Distance 0 was the first OSM node. OSM marks no start/finish line at Curvelo, so the loop now starts at
  the point beside the middle of the pit lane (raceway way 677318164: 657 m, oneway, 12–18 m beside the
  loop, joining it at both ends), labelled as an estimate on the page; an anchor over 40 m from the loop
  fails the run. Schema 2 (`meta.startFinish`). Pablo asked for the origin (ROADMAP); the method is proposed.
- Full 4.42 km layout (`/circuitos/curvelo-completo/`): OSM has no closed way for it; it is the "Curvelo
  Short" loop with ~270 m swapped for way 1422286879 (`circuitWithDetour`), 4,420.9 m against 4,420 m
  published. Same DEM tile, same pit lane. Not So Stock links to it (ADR 0020). Proposed.

## Addendum (2026-11-29): the DEM predates the track; more DEMs would not help

Pablo asked for ROADMAP 8.11 (ANADEM, "where 3–4 DEMs agree"). Checked first: Copernicus GLO-30 comes from
TanDEM-X passes of 2011–2015 (Copernicus Data Space collection page); the circuit broke ground in 2013 and
opened in September 2016. Every other free global DEM is older or derived from the same passes: SRTM/NASADEM
(2000), ALOS AW3D30 (2006–2011), FABDEM and ANADEM (GLO-30 with vegetation/buildings removed). So agreement
between them would measure the terrain before the earthworks, not the track as built, and could read as
false confidence. Not built. Done instead (proposed): the precision note now says the model's passes date
from 2011–2015, before and during construction, so later cuts and fills don't show. Ways to real precision,
in order of cost: GNSS lap logs from track days (ROADMAP 8.9; a good logger at 10–25 Hz averages to
decimetres over many laps), DLR's TanDEM-X DEM 2020 (acquired 2017–2020, after the track; science proposal
to DLR, not public), or a topographic survey from the circuit.
