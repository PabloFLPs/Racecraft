# 0019 — GT World Challenge: feasibility spike only

Status: proposed (2026-11-24). Scope only; findings are added to this ADR in phase 4.

## Context
- GT World Challenge (Europe, America, Asia, Australia) is run by SRO Motorsports Group; its sites
  carry "© 2026 SRO Motorsports Group. All Rights Reserved." (gt-world-challenge.com/about, checked
  2026-11-24). No terms-of-use link was found on that page.
- SRO is UK-based; the UK keeps a sui generis database right (confidence ~70%).
- Al Kamel Systems' live V2 feed needs a user name and password issued by Al Kamel (HH Timing docs),
  and since 2026 sessions are filtered by credentials. Off-limits.
- Cars are shared by two or three drivers and run in classes (Pro / Gold / Silver / Bronze): the
  current car = driver model does not fit.

## Decision
- A spike: find one public 2026 GTWC Europe results/analysis file, record its URL and format, and
  whether per-lap sectors and the driver of each lap are present. Parse it locally only if it is
  machine-readable, into a `TimingSession` extended with car ≠ driver. No page, nothing published,
  no live timing. Ask SRO before any public page.

## Consequences
- Either a parser and a model addendum here, or a written list of what is missing.
