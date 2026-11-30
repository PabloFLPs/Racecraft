# 0025 — Weather now and an estimated track temperature beside the radar

Status: accepted by Pablo (2026-11-29: "Ok for the track temperature estimate"); proposed 2026-11-28. Pablo asked for current weather, wind (speed, force, direction) and "can we
estimate track asphalt temperature live? If so, implement it"; the source, the model and its constants are
the agent's choices.

## Context
- The radar page (ADR 0024) shows rain that has fallen; on a race day the next questions are wind and how
  hot the track is. Nobody publishes a live track temperature for Circuito dos Cristais.
- Open-Meteo's forecast API (same provider as ADR 0023, CC BY 4.0, free for non-commercial use, CORS open)
  gives "current" values from 15-minute model data, every hourly variable included (checked live on
  2026-11-28: `shortwave_radiation` works in `current`), and `past_days=1` gives yesterday hour by hour.

## Options for the track temperature
1. Don't show one (honest, but Pablo asked).
2. A rule of thumb (track = air + k·sunlight): no lag, no wind, no night.
3. **A small surface energy balance stepped through time:** a 5 cm asphalt layer gains α·sunlight, loses
   heat by convection (h = 5.7 + 3.8·v), long-wave radiation to the sky (Swinbank clear sky, moved to air
   temperature by cloud cover) and conduction to the pavement below (k/d = 8 W/m²K, deep layer at the
   day's mean surface temperature, found by a second pass). Stepped every 60 s from yesterday 00:00.

## Decision (proposed)
- Option 3, in `core/weather/track-temperature.ts` (pure, tested). Constants in `TRACK_TEMPERATURE_MODEL`:
  absorptivity 0.90, emissivity 0.93, layer 2,300 kg/m³ × 920 J/(kg·K) × 0.05 m, wind near the ground
  0.75 × the 10 m wind. Shown rounded to whole degrees with "≈", labelled "estimated", with the method and
  "about ±6 °C, not compared with a thermometer yet" under the map. Also today's estimated high and when.
- Weather tiles: sky (WMO code → words), air, feels-like, humidity; wind speed, direction (8-point compass,
  Portuguese letters L/O in PT-BR), gusts, Beaufort force and name; rain in the last 15 minutes and cloud.
  A wind chip on the map (arrow points where the wind blows to).
- Fetched by the visitor's browser together with the radar (same click, same "remembered" switch), refreshed
  with it every 5 minutes; a failed weather call never stops the radar. Page CSP adds `api.open-meteo.com`.

## Consequences
- Sanity checks (tests): full sun at 30 °C air → peak 50–70 °C between 12:00 and 14:30; at night within a
  few degrees of the air; more wind → cooler; cloudy night → warmer than clear. With the 2026-11-28 forecast
  for Curvelo (air 28.9 °C, 996 W/m²) it gives ~57 °C at 14:00. Confidence that the true value is within
  ±6 °C in steady sun: ~60 %; worse right after rain (no evaporative cooling, no wet track in the model).
- Calibration is ROADMAP 8.13: Audace Tech publishes measured "Temperaturas de pista" for Stock Car rounds;
  comparing them with this model on the archive weather of those days would fix the constants.
