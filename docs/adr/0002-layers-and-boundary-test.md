# 0002 — Four layers with an enforced import boundary

Status: proposed.

## Context
The MVP domain was already split (domain / application / infrastructure). In a framework project the
easy failure is rules leaking into components ("compute the undercut in the island").

## Options
1. Folders + discipline only — cheap, erodes silently.
2. **Folders + a Vitest test that parses imports** (`tests/unit/architecture.test.ts`) — zero deps, fails CI with the offending file.
3. A lint plugin (eslint-plugin-boundaries / dependency-cruiser) — richer, but another tool and config next to oxlint.

## Decision
Option 2. `core` imports only `core`; `application` adds core; `pipeline` adds Node; the web may use
core and application types but never pipeline.

## Consequences
- Islands import core (physics, duel, what-if) instead of duplicating rules.
- The test's regex parser covers `import … from`, `export … from` and `import()`; exotic syntax could slip through.
