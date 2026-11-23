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
- `--offline`: cache only; a missing file is a `DataSourceError`, never a silent skip.
- `--refresh`: download everything again (TracingInsights sometimes fixes data after a race).
- Behind an HTTP proxy, Node's `fetch` needs `NODE_USE_ENV_PROXY=1`.

## What gets written

| Path | Type | Notes |
| --- | --- | --- |
| `data/races/<year>/<slug>.json` | `Debrief` (`src/core/race/types.ts`) | ≈ 220 KB; telemetry traces for every classified driver on a 10 m grid |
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

`npm run data -- --offline --generated-at 2026-11-23T00:00:00Z` twice → byte-identical `data/`.
`src/pipeline/real-race.test.ts` checks it (plus golden numbers) on the cached São Paulo GP and is
reported as skipped when that race is not cached.

## Adding a season or a race

- New race of the current season: nothing to do; `publishedRaces()` discovers it once the upstream folder exists.
- New season: add its calendar to `src/pipeline/source/calendar.ts` and allow the year in `cli.ts`.
  Routes already include the year.
