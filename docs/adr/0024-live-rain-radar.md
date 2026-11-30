# 0024 — Live rain radar on the Circuito dos Cristais page

Status: accepted by Pablo (2026-11-29, with revisions 1–3: "it's really good how it ended up being"); proposed (2026-11-27; Pablo asked for an F1/GT7-style weather radar, the design is the agent's).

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

## Revision (2026-11-27, after Pablo's review: "we can do better")

- **A map screen, not a scope:** OpenStreetMap standard tiles under the radar (dark theme: the tiles are
  inverted and desaturated by CSS; light theme: muted), 16:10 (square on phones), distance rings and a
  crosshair from the track's centre, the track itself drawn in orange at the closest zoom.
- **Three zooms:** Region (z8, ±230 km, 50 km rings), Surroundings (z9, ±115 km, 25 km rings, default),
  Track (z12, ±14 km, 5 km rings). The radar stays at z7 (the free limit) and is scaled ×2 to ×32.
- **Broadcast controls:** frame-time chip on the map, "Live" / "n min ago", first / previous / play /
  next / latest, a scrubber with a tick per frame, ← → Home End and space on the focused map; every
  frame is preloaded and cross-faded (no flicker; no fade with reduced motion); playback holds the
  latest frame 1.6 s; the frame list refreshes every 5 minutes while open.
- OSM's tile policy allows this light use from browsers (referer sent, no heavy use, attribution
  "© OpenStreetMap contributors" linked). CARTO's dark tiles were the alternative; their raster tiles now
  need a registered API key, so not without Pablo's account. CSP for the page adds `tile.openstreetmap.org`.
- Pages that don't use the radar are unchanged.

## Revision 2 (2026-11-28, Pablo: real map, free zoom, auto loop, sharper rain)

- **Leaflet 1.9.4** (BSD-2, ~42 KB gz, loaded only when the radar turns on, as its own chunk) replaces the
  hand-drawn SVG: OSM tiles at their native size (crisp), drag, + / −, pinch, and the mouse wheel once the
  map has been clicked (so the page still scrolls past it). Zoom is free between **Region (z8)** and
  **Track (z14)**; the two buttons fly there.
- **Rain resolution:** checked live — RainViewer's free tiles stop at z7 (z8 returns "Zoom Level Not
  Supported") and its 512 px tiles carry the same detail as 256 px. So the rain cannot get sharper from this
  source; it is now smoothed with a blur that grows with the enlargement (0.6 px × 2^(z−7), ≤ 10 px), which
  reads as cells instead of blocks. Sharper rain needs another radar source (ROADMAP 8.12).
- **Loop by itself:** plays as soon as it loads (not with reduced motion), 0.9 s a frame, 0.6 s
  cross-fade, the latest held 2.2 s; pauses off screen or in a background tab; stepping pauses it.
- **Remembered:** after the first click the radar turns itself on (localStorage, wrapped), with a
  "Turn the radar off" link that forgets it.
- **Rings** are real geodesic circles, spaced so they stay ≥ 72 px apart at any zoom.
- **Its own page** `/circuito-dos-cristais/radar/` (shareable on race day); the hub links to it, and the
  page CSP lives there now.

## Revision 3 (2026-11-28, Pablo: centre on the track, a live button, smoother shortcuts)

- **Centre:** a ⌖ button pans back to the circuit at the current zoom.
- **Live:** a button that shows the latest frame and pauses the loop (and fetches the frame list at once);
  pressed again, the loop resumes. It replaces the separate "live" label; an "N min ago" label shows only
  while an older frame is on screen.
- **Smoother Region ↔ Track:** during a flight Leaflet scales drawn lines with the map, so the track's
  4 px outline grew to a large orange blob before the redraw. Lines, rings and ring labels now sit in a
  pane hidden during flights of more than one zoom level and faded back in after; the circuit's dot is an
  HTML marker (constant size) that stays visible and hides from z12, where the layout takes over. Flights
  last 1.4 s (none with reduced motion).
- Weather tiles and the track-temperature estimate beside the map: ADR 0025.

## Revision 4 (2026-11-29, Pablo: full screen and a "nearest rain" readout)

- **Full screen:** a ⛶ button uses the Fullscreen API on the whole radar panel; where it is missing (iPhone
  Safari) the panel becomes a fixed overlay. Same button (✕) or Esc to leave. In full screen the map takes
  the space and the explanatory notes hide.
- **Nearest rain:** the browser reads the same zoom-7 radar tiles the map draws (RainViewer sends CORS
  headers, so canvas pixels are readable; page CSP adds `tilecache.rainviewer.com` to `connect-src`). The free
  tier serves only the "Universal Blue" scheme (scheme 0, raw dBZ, was checked: it returns the same image), so
  colours are decoded back to dBZ by the nearest entry of RainViewer's published colour table. Rain = ≥ 20 dBZ
  (~0.6 mm/h); weaker translucent echoes are ignored. Shown: distance, compass direction and intensity band
  (light < 35, moderate < 45, heavy < 55, very heavy dBZ), plus the same reading 30 minutes earlier ("coming
  closer" / "moving away" when it changed by more than 2 km), within 150 km, and a dashed line on the map.
  Limits: radar pixels are ~1.2 km; the "before" reading is the nearest echo then, not the same storm cell.
- **Legend:** the old blue-only gradient was wrong for this scale (heavy rain is yellow, red and pink, not dark
  blue); it now shows the four bands with their colours.
