# 0008 — Proprietary license for now

Status: accepted (Pablo, 2026-11-23).

## Context
Personal project, possibly a product later (creators, sim racers). Data comes from TracingInsights
(Apache-2.0); the licensing of the original timing data for paid use is a grey area.

## Decision
"All rights reserved" (`LICENSE`), `"private": true`, `"license": "UNLICENSED"` in package.json.
The upstream data credit stays in every page footer and in each dataset (`meta.source`).

## Consequences
- Reconsider (AGPL like Marksage, or source-available) before making the repository public.
- Before charging for anything, review the licensing of the underlying timing data.
