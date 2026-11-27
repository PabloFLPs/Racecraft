# 0003 — Generated, gitignored, schema-versioned datasets read as content collections

Status: proposed.

## Context
21 races ≈ 4.6 MB of JSON, 21 tracks ≈ 1.1 MB, all regenerated whenever the method changes or upstream fixes data.

## Options
| Option | For | Against |
| --- | --- | --- |
| **Gitignore `data/`; build it with `npm run data`** | Clean history; data always matches the code that made it | A fresh clone needs the network (or a copied `.cache/`) before `npm run build` |
| Commit `data/` | Build works offline from a clone; diffs show method changes | ~6 MB churn per regeneration; noisy diffs of number arrays |
| Fetch at build time inside Astro | One command | Mixes slow network I/O into every build; harder to cache and to report failures |

Validation inside the content collection: full Zod mirror of `Debrief` (duplicate of the TS types,
~200 lines to keep in sync) vs **envelope check** (`schemaVersion` + `meta`) typed with `z.custom<Debrief>()`.

## Decision
Gitignored `data/`, written only by the pipeline. Collections validate the envelope; the shape is
guaranteed by the TypeScript types shared by producer and consumer. A version mismatch fails the
build with "run npm run data".

## Consequences
- Bump `DEBRIEF_SCHEMA_VERSION` / `TRACK_SCHEMA_VERSION` on any shape change.
- Deploys need a data step (CI job or a committed snapshot on a release branch) — see ROADMAP.
- Determinism is guaranteed by the injected clock and tested.

## Addendum (2026-11-26) — the data step is a CI job
Pablo chose GitHub Actions deploys: CI runs `npm run data` with `.cache/` cached, tests the build and
uploads it to Vercel prebuilt (`vercel deploy --prebuilt --prod`); Vercel's own Git builds are off in
`vercel.json`. No committed snapshot. Details: docs/deploy.md.
