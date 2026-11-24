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
