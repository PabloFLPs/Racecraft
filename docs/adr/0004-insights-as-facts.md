# 0004 — Insights are facts in core; wording lives in i18n

Status: proposed.

## Context
The MVP built talking points as PT-BR HTML strings in the page script. With two locales, and with
journalists quoting the numbers, *what is worth saying* must be one tested rule, and *how to say it*
must be per language and safe from upstream text.

## Decision
`insightsOf(debrief)` returns a discriminated union of facts with thresholds in
`INSIGHT_THRESHOLDS`. Each locale has a writer (`src/i18n/insights/<locale>.ts`, exhaustive switch)
returning `RichText` segments (`string | { strong }`), rendered by React — never HTML strings.
The same applies to telemetry gaps (`TelemetryGapReason`), penalties (`PenaltyReason`) and zone
readings (`ZoneReading`).

## Consequences
- A new insight kind fails `tsc` until both locales word it, and a test checks every kind in both.
- An LLM could later rephrase facts (ROADMAP), but never produce the numbers.
