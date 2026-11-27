# 0023 — Session weather from open models, and a Circuito dos Cristais page

Status: proposed (2026-11-27; Pablo asked for both, the design is the agent's).

## Context
- Track-day sessions carry lap times and times of day only. Pablo wanted the weather of the session
  (he was not at the 2024 one) and a page that shows, without naming any event, what Racecraft offers
  for Circuito dos Cristais today and with more data (the partnership pitch lives in a separate doc).
- Racecraft stays free, without ads and non-commercial (Pablo, 2026-11-27).

## Options (weather)
1. **Open-Meteo historical API** (free for non-commercial use, CC BY 4.0, no key): ECMWF IFS analysis
   (~9 km) and ERA5 reanalysis (~25 km), hourly.
2. An INMET station: measured, but whether one is close to the circuit was not confirmed.
3. Weather radar replay: no free archive found (RainViewer keeps ~2 h and dropped its archive API).

## Decision
- Option 1, with **two models**: ECMWF IFS shown hour by hour, ERA5 as a cross-check summary of the same
  window. Hours from the one at or before the first run's start to the one at or after the last run's
  end. "Dry" = under 0.2 mm in the window. No asphalt temperature (no open model computes it).
- Asked once per day, place and model; cached in `.cache/weather/`. A model that can't be fetched is
  left out with a warning; the page drops the section when none answers. TRACK_DAY schema 1 → 2.
- The circuit's centre (mean of the full layout's OSM points, −18.8058, −44.408) is the place asked for.
- **Page `/circuito-dos-cristais/`**: both layouts (relief stats), what exists (relief, races, the timed
  session and its weather), what more data unlocks, a contact link. It names no event: links to the
  session page use a neutral label. Footer credits written for this page.

## Consequences
- 20 Apr 2024, 09:00–11:44: both models dry, air 23–28 °C; they disagree on cloud (IFS 100 % from 10:00
  with 596 W/m² of sunlight, ERA5 47–81 %), which the page shows rather than hides.
- Confidence (proposed): ~80 % on dry/wet and the temperature range at this scale; ~50 % on cloud cover.
- Live radar for an event weekend stays a ROADMAP item (RainViewer: personal/educational use, zoom ≤ 7).
