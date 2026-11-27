# Data pipeline

`npm run data` → `src/pipeline/cli.ts`. Source: TracingInsights' public repositories
(`https://raw.githubusercontent.com/TracingInsights/<year>/main/<Event>/<Session>/…`, Apache-2.0,
produced with FastF1).

## Files read per session

| File | Used for |
| --- | --- |
| `session_laptimes.json` (columnar) | laps: driver, lap, time, compound, stint, tyre life, position, track status, pit in/out, deleted |
| `drivers.json` | code, number, names, team, team colour |
| `corners.json` | corner numbers and distances, circuit name, rotation, pit-loss estimates |
| `rcm.json` | race-control messages (penalties) |
| `session_info.json` | race date, total laps |
| `<DRV>/<lap>_tel.json` | per-lap telemetry: distance, time, speed, throttle, brake, gear, x/y/z (decimetres) |

Missing values arrive as `null` or `"None"`; `src/pipeline/source/coerce.ts` turns them into `null`.

## Cache and modes

- Every file lands in `.cache/<year>/<event>/<session>/…` on first download.
- `--offline`: cache only. A race whose `session_info.json` is not cached is listed as "Not in the cache"
  and skipped; any other missing file of a cached race is a `DataSourceError`. No race at all → error.
- `--refresh`: download everything again (TracingInsights sometimes fixes data after a race). Cannot be combined with `--offline`.
- `--refresh-days <n>`: download again only the events whose cached race started in the last `n` days
  (`t0_date` in the cached `Race/session_info.json`, read as UTC), every session of the event; once per
  file per run. CI uses 10. Cannot be combined with `--offline`.
- `--concurrency` must be a positive integer.
- Behind an HTTP proxy, Node's `fetch` needs `NODE_USE_ENV_PROXY=1`.

## What gets written

| Path | Type | Notes |
| --- | --- | --- |
| `data/races/<year>/<slug>.json` | `Debrief` (`src/core/race/types.ts`) | ≈ 400 KB; best lap and best lap per stint of every classified driver on a 10 m grid, qualifying order, tyre wear, race-control events |
| `data/tracks/<year>/<slug>.json` | `TrackPage` (`src/application/build-track.ts`) | ≈ 50 KB; 5 m grid profile |
| `data/report.json` | `BuildReport` | races and tracks built, every failure with its cause |

`<slug>` is the event name without "Grand Prix", ASCII, kebab-case (`São Paulo Grand Prix` → `sao-paulo`).

## Quality gates (summary; details in [methods.md](methods.md))

- **Races:** a retirement lap without a time doesn't count as completed; pit-lane times < 0.7× or > 2×
  the reference median are anomalies; red-flag tyre changes are not stops.
- **Telemetry duel:** laps slower than 107%, with a length > 3% off the median, or with a time profile
  > 3% off the median are left out and listed with a reason code.
- **Tracks:** plausibility gate on each trace, outlier rejection, lap-to-lap spread ≤ 1 m, else
  fall back to Qualifying (Monaco and Hungary 2026 use it).

## Reproducibility

`npm run data -- --offline --generated-at 2026-11-23T00:00:00Z` twice → byte-identical `data/`
(checked by hand on 2026-11-23; not automated). `src/pipeline/real-race.test.ts` automates the core of
it — two in-memory runs of the cached São Paulo GP serialise identically — plus golden numbers, and is
reported as skipped when that race is not cached.

## Adding a season or a race

- New race of the current season: nothing to do; `publishedRaces()` discovers it once the upstream folder exists.
- Seasons: `EVENTS_BY_YEAR` in `src/pipeline/source/calendar.ts` (2025 and 2026). `npm run data` builds
  every season's races; `--year 2025` limits it. Track pages are built only for `TRACK_SEASONS` (2026).
  A new season also needs its race fuel allowance in `RACE_FUEL_KG` (`src/application/build-debrief.ts`)
  for tyre wear, and PT-BR names for new events (`src/i18n/events.ts`, checked by a test).
- Each race also reads its Grand Prix's `Qualifying/session_laptimes.json` (qualifying position).

## Stock Car and terrain (ADR 0017, 0018)

`npm run data` also builds the Stock Car debriefs and the Curvelo relief. It makes sure their raw files
are in `.cache/` (with `--offline` it only reports what is missing; missing files are failures in
`data/report.json`):

- Chronon timing PDFs listed in `src/pipeline/source/chronon.ts` → `.cache/stockcar/<year>/` (one
  download per file). Never committed or served. Parsing: `src/pipeline/adapters/chronon-pdf.ts`.
- OpenStreetMap export of the circuit's box (one API 0.6 `map` call) → `.cache/osm/<circuit>.osm`.
- Copernicus GLO-30: the crop around the circuit → `.cache/dem/<circuit>-crop.json`, read by HTTP range
  from the public AWS bucket (only the COG tiles under the crop) unless the full tile is in `.cache/dem/`.

- MYLAPS Speedhive (ADR 0020), for each session in `src/pipeline/source/speedhive.ts`: the event, the
  classification and every car's laps, as JSON (`Accept: application/json`), one request at a time →
  `.cache/speedhive/event-<id>.json`, `.cache/speedhive/<session>/classification.json`, `laps-<position>.json`.
  Adapter: `src/pipeline/adapters/speedhive-session.ts` (loose times such as "2:1.036" = 2:01.036).

These hosts answer from CI; the cloud sandboxes reach none of them, and the Mac VM shell not Speedhive
(stage the files, or copy them through a browser).
