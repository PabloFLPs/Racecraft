# 0024 — Live rain radar on the Circuito dos Cristais page

Status: proposed (2026-11-27; Pablo asked for an F1/GT7-style weather radar, the design is the agent's).

## Context
- F1 engineers and Gran Turismo 7 show rain cells moving around the circuit. Racecraft is a static site.
- Free radar sources found: RainViewer's Weather Maps API — personal, educational and small-scale
  community use, attribution mandatory; since 2026-01-01: past ~2 h only (no nowcast), one colour scheme,
  zoom ≤ 7, 100 requests per IP per minute. No free archive for past sessions.
- Checked on 2026-11-27: RainViewer's coverage tile is filled over Curvelo, and its z7 tile (48, 70) had
  rain cells that afternoon.

## Decision
- A React island (`src/islands/RainRadar.tsx`) on `/circuito-dos-cristais/`: the visitor turns it on;
  only then does their browser fetch `weather-maps.json` and the z7 tiles (4 tiles for 150 km). Frames
  play or step on a slider, times in Brasília time. Drawn on a dark scope with 25/50/100/150 km rings,
  north, the circuit and a few towns at approximate positions.
- CSP: `connect-src https://api.rainviewer.com` and `img-src https://tilecache.rainviewer.com` are added
  **on that page only** (`Astro.csp.insertDirective`); every other page keeps the strict policy.
- Credit "Radar data: RainViewer" linked beside it; a privacy line says the IP goes to RainViewer.
- Tile geometry is pure core (`core/weather/radar-window.ts`, tested).

## Consequences
- Live only: a session's past radar cannot be replayed (ROADMAP 8.10 keeps the satellite idea).
- ~1.2 km per pixel: a local storm shows, drizzle over the track may not. RainViewer may change its free
  terms again; the island then shows its "didn't answer" state.
- Confidence that Racecraft's use fits "personal / small-scale community": ~75 % (free, no ads, one page,
  loaded on demand). Not legal advice.
