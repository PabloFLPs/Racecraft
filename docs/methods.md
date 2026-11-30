# Methods

How each number is computed, and its limits. Code is the reference: file names point to it.

## Debrief (`src/core/race/`)

| Analysis | How | Limits |
| --- | --- | --- |
| Classification (`analysis.ts`) | Laps completed = last lap with a time; finish order from the final lap; retired (DNF) when the last timed lap ends before the winner finishes or there is no timed lap at all, otherwise lapped | Grid position is not in the data. Without qualifying, "places gained" is measured from the end of lap 1 |
| Post-race penalties (`unservedTimePenalties`, `applyPostRacePenalties`) | Time penalties issued in race control minus those with a "PENALTY SERVED" message are added to the lead-lap finishers' race times, which are then re-ranked (Gasly, Monaco 2026: +10 s, Hadjar to P3) | Decisions after the race (disqualifications, reversed penalties) are not in the feed |
| Qualifying position (`qualifying.ts`) | Pablo: qualifying order, labelled "qualifying position". From the qualifying session's laps and the feed's `qs` column (Q1/Q2/Q3): Q3 drivers by best Q3 time, then Q2-out by best Q2 time, then Q1-out; deleted laps never count; no valid time = last in that part; race entrants with no qualifying lap at all rank last. ±Q = qualifying position − finish (null for a retirement) | Not the grid: grid penalties and pit-lane starts are not in the data (e.g. Hadjar's 5-place penalty at the 2026 Bahrain GP in Malaysia). Checked against published results for Italy and Bahrain 2026 (top 5 identical). Confidence: ~90% — based on those two checks and the feed's own segment column. The lap-1 based insight (biggest climber) is unchanged |
| Tyre phases (`detectPhases`) | Majority tyre family per lap across the field (inters and full wets count as one wet-weather family), merged into phases | — |
| Neutralisations (`track-status.ts`) | FastF1 track status on the winner's laps: 4 = SC, 5 = red flag, 6/7 = VSC | — |
| Pit stops (`strategy.ts`) | Pit exit − pit entry; delta vs the median of green-flag stops (all stops when fewer than 3 are green) | Stops < 0.7× or > 2× the median are anomalies (garage repair, timing glitch) and leave highlights and battles; red-flag tyre changes are not stops |
| Pit battles (`pitBattles`) | Adjacent cars ≤ 3 s apart when one stops; rival stops within 6 laps; gap compared before the first stop and 2 laps after the second | Ignores stops under SC/VSC and weather calls, on purpose |
| Switch windows (`analyseSwitchWindow`) | Change in each driver's gap **relative to the field's median gap** on each lap (since 2026-11-24; was the gap to the lap leader) across the window, minus the 5-lap median trend before it, vs the field median. With the leader as reference the leader's trend was 0 by construction and his lap-time noise went into everyone's trend; the change moved net gains by a median 0.9 s (p90 3.2 s) over 95 entries | Mixes the call, the stop, the out lap and traffic (hence the split columns); windows with SC/VSC/red flag are flagged and kept out of the summary |
| What-if (`what-if.ts`) | Remove X s from a lead-lap finisher's race time and re-rank | No traffic or interaction; lapped cars cannot be re-ranked |
| Dry pace (`dryPaceRanking`) | Median of clean laps in the longest slick phase: never lap 1, green flag, no pit in/out, ≤ 107% of the driver's median, ≥ 5 laps | Not fuel-corrected |
| Telemetry duel (`buildTelemetrySet`, `duel.ts`) | Each driver's best race lap resampled every 10 m on a shared grid; delta = elapsed time B − A; biggest loss/gain over 300 m windows, located at the nearest corner | Best laps differ in compound, fuel and moment. Gates: > 107% of the fastest lap, length > 3% off the median, time profile > 3% off the median (corrupt distance channel; healthy 2026 races stay ≤ 1.74%, Hungary 7–14%) |
| Duel on any lap (`stintBestLaps`, `stintLapTrace`) | Pablo: best lap **per stint**. Per stint, the fastest lap that is timed, not deleted, not lap 1, green flag and not an in- or out-lap; the overall best stays the default. Put on the best laps' grid with the same gates: covers the grid, length ≤ 3% over it, elapsed-time profile ≤ 3% from the median best-lap profile | A stint lap that fails a gate or whose file is missing is not offered. Laps from different stints differ in fuel and tyre age: the summary says "the chosen laps", not "best laps" |
| Ghost lap (`ghost.ts`, `sharedPath`) | Both best laps replayed on one clock: time since each lap started (the telemetry has no session time, and the laps are different race laps). Distance at time t by inverting each lap's elapsed-time trace; gap in metres = distance A − B; gap in seconds = how much later the car behind reaches the leader's current point (the duel delta, read at the leader). Cars sit on one **shared** path: the median x/y of the drivers' laps on the 10 m grid | Positions place a car along the lap, not across the track. Gap shown to 1 m and 0.1 s (car data every ~0.24 s). The replay ends at the shared grid's end (the shortest lap's distance), a few metres before the line |
| Setup fingerprint (`setup-fingerprint.ts`) | On the duel's best laps (10 m grid): each corner marker gets a segment (halfway to its neighbours, ≤ 150 m each side); its class comes from the field-median minimum speed (slow ≤ 120 < medium ≤ 200 < fast km/h; flat out when the field slows < 15 km/h) — ADR 0009. Per driver: top speed on the trace, mean minimum in fast corners, and segment time minus the field-median segment time, summed per class. All vs the **field median** (Pablo) | Effects of setup, energy use and driving, not aerodynamics (no aero data in the feed). Best laps come from different moments (tyres, fuel, slipstream). Sums rounded to 0.05 s; a class needs ≥ 2 corners, a race ≥ 6 drivers and corner markers |
| Tyre wear (`tyre-wear.ts`) | Per slick stint: clean laps (timed, not deleted, green flag, dry, not lap 1, not an in- or out-lap, ≤ 3% over the stint median), least-squares slope of lap time over tyre age (laps on the set), ≥ 6 laps. Fuel correction added to every slope: 0.03 s/kg × race fuel allowance ÷ race laps (110 kg up to 2025, 70 kg from 2026) — e.g. 0.030 s/lap at São Paulo 2026 | The correction is the same for everyone in a race, so it never changes who wore their tyres least; only the absolute value depends on it. Track evolution, a drying track (flagged for stints starting ≤ 10 laps after a wet phase), fuel saving and traffic also move the slope: a negative value means the car got faster anyway. Confidence: ~60% on the absolute values — based on a rule of thumb ("10 kg ≈ 0.3 s", varies by track) and the assumption that the full allowance is burned evenly; ~85% on the order within a compound |
| Pace by compound (`compound-pace.ts`, proposed) | One least-squares fit per race over clean slick laps (tyre-wear filters): lap time = driver + compound + wear_compound × tyre age + trend × race lap. The race-lap trend absorbs fuel burn and track evolution together, so no fuel constant is used. Offsets are relative to the hardest compound raced; standard errors from σ²(XᵀX)⁻¹. Shown as a difference only when > 2 standard errors; "too uncertain" above 0.1 s | Compounds are run in different phases of the race; when every driver uses them in the same order, offset and trend are hard to separate (e.g. Bahrain 2026: ±0.83 s → not shown). Needs ≥ 20 laps, ≥ 3 drivers and ≥ 2 drivers who also ran another compound. Confidence: ~60% on a published offset, ~70% on wear per lap |
| Sectors (`sectors.ts`) | Best time per sector over every non-deleted lap; theoretical lap = sum of the three; difference = best lap − theoretical; fastest per sector (ties named) | Sector times as the feed rounds them (ms). In a race the theoretical lap is a ceiling: tyres and fuel differ between the laps that set each sector. Confidence ~90% |
| Gap to the leader (`gapsToVirtualLeader`) | Session time at the line minus the first car across the line on that lap (≥ 0) | Since schema v2; v1 measured the gap to the eventual winner |
| Insights (`insights.ts`) | Facts with thresholds: a notable loss is > 4 s; a costly stop is > 4 s over the median; a neutralisation story needs ≥ 3 stops. An SC/VSC within one lap of a red flag is part of that red flag's incident (one insight, with how many drivers had already stopped under it) | Wording is per locale in `src/i18n/insights/` |
| Race-control timeline (`race-control.ts`) | Messages matched by pattern into kinds: SC/VSC deployed, SC/VSC ending, red flag, investigation ("UNDER INVESTIGATION", "WILL BE INVESTIGATED"), no further action, penalty (time, drive-through, stop-and-go), penalty served, black-and-white flag; drivers from "CAR n (XXX)". Same message on the same lap collapses. Shown on the race strip's lap grid with the SC/VSC/red periods from the timing data behind the track lane | Track-limits deletions, yellow/blue flags and "NOTED" messages are left out (hundreds per race). Messages stay in English, verbatim |
| Penalties (`penalties.ts`) | Race-control "N SECOND … PENALTY FOR CAR n (DRV) - REASON", "DRIVE THROUGH PENALTY …" and "STOP-AND-GO PENALTY …" (no length), grouped by driver, seconds, kind and reason. A penalty without a reason takes it from the incident message with the same clock time "(15:04:34)" naming the driver; when that has none either, the reason is "incident" and the incident's own wording is kept | Unknown reasons keep the upstream text, quoted, instead of "reason not given" |
| Traffic cost (`traffic.ts`, ADR 0022, proposed) | Per stint, least squares lap time = a + b·lap + c·traffic; c is the cost per lap. Traffic: < 1.0 s behind the car ahead at the start of the lap; clear: > 2.0 s or leading; in between left out. Out: lap 1, pit in/out laps, neutralised laps and the lap after, wet laps, laps > 7 % over the stint median (Italy 2026: the unflagged restart after the red flag). ≥ 3 laps per group per stint; stints weighted by n_traffic·n_clear/(n_traffic+n_clear) | Dirty air, trains, blue flags and defending all count as traffic. When the traffic laps all come early in the stint the trend term cannot separate them from early-race effects (Madrid 2026). < 5 traffic laps is marked. Confidence ~65 % per driver, ~75 % on the race median |
| Undercut value (`undercutValue`, ADR 0022, proposed) | Median of what the first to stop gained in the race's pit battles (same-lap battles left out), with min and max; needs ≥ 2 duels | One race, few duels: a description of that race, not a property of the track |
| Race weather (`parseWeather`, schema 17) | Median track and air temperature over the session's `weather.json` samples; min/max track; exact zeros dropped as sensor dropouts | One value per race; the track heats and cools during it (São Paulo 2026: 20–43.6 °C) |
| Season view (`build-season.ts`, ADR 0022, proposed) | Sums of duels won/lost and net seconds per driver, positions gained; per race: undercut value, traffic median, track temperature and median wear per compound (stints ≥ 8 laps, not drying-track) | Descriptive; wear against temperature mixes track, surface and downforce. Confidence ~50 % on any temperature trend |

Sources for the fuel correction: F1 Chronicle, "F1 Fuel Flow in 2026: 3000MJ/h and the 70kg Race
Allowance"; the "10 kg ≈ 0.3–0.4 s per lap" rule of thumb is widely quoted (e.g. jthorvaldur's F1 stats,
"Weight distribution"); no team publishes its own figure.

Golden numbers (São Paulo 2026, `src/pipeline/real-race.test.ts`): VER/HAD gaps 14.602/24.485 s;
RUS/BEA/HAM first-stop pit lane 24.97/39.88/24.38 s; phases inter 1–16 / slick 17–61 / inter 62–71;
NOR vs VER best-lap delta ≈ 0.15 s.

## Timing-only analyses (`src/core/race/timing.ts`, ADR 0016, proposed)

For series whose only source is the official timing sheets (Stock Car: Chronon PDFs). They read a
minimal `TimingSession` (laps with time, pit flag, optional sectors, position and line-crossing time).
F1 does not use them; `timingSessionFromRace` maps an F1 race onto the same port to test them.

| Analysis | How | Limits |
| --- | --- | --- |
| Stints (`timingStints`) | A stint ends with a lap the source marks as a pit lap (Chronon `p`, F1 in-lap); the next lap starts the next stint | **Checked on the Curvelo 2026 sheets:** Chronon's `p` is the in-lap and the stop is inside it (the `p` lap has no S3 and runs ~31–35 s over the median; the next lap has no S1 and runs ~+3.5 s), and the `p` count per car equals RES "In Pits" for all 63 cars. A pit visit with no tyre change (a drive-through, #24 in race 1) still counts as a stop |
| Lap chart (`lapChartFromCrossings`) | Lap n's order = the order in which cars completed lap n (the source's position when it gives one); gap = crossing time − first crossing | Same reading as F1's gap to the lap leader. On Curvelo 2026 it equals Chronon's own printed lap chart in all 1,664 cells of both races (`chronon-pdf.test.ts`) |
| Probable safety car (`estimateSlowLaps`) | From lap 2, the median lap time of the cars that did not pit on that lap; reference = median of the faster half of those medians; a lap is slow when its median is ≥ 20% over the reference; consecutive slow laps form one period. Labelled "estimated from lap times" | Checked on the 45 cached F1 races (2025–2026) against FIA track status (a lap counts as neutralised when most cars' status is SC/VSC/red): at 20%, lap precision 0.93, recall 0.72, and 54 of 66 SC/VSC/red periods found (10%: 0.80 / 0.82; 30%: 0.95 / 0.59). The 13 extra laps are red-flag laps the status marks green (Italy and Mexico City 2026), double-yellow laps and rain (Britain 2025). Missed laps: the last lap of a period, short VSCs. A wet race can sit just under the threshold (São Paulo 2026's wet phase is +19%); laps where the field changes tyres can cross it (São Paulo 2026 laps 17 and 62, no SC). Confidence ~75% that a reported period is a neutralisation |
| Pace drop per lap of stint (`stintPaceDrop`) | Per stint, clean laps only (timed, not lap 1, not a pit lap or the lap after it, not a slow lap or the lap after it, ≤ 3% over the stint median), ≥ 6 laps; least-squares slope of lap time over lap of stint with its standard error (`fitWithErrors`). Published only when the error is ≤ 0.1 s/lap, otherwise "too uncertain" | **Tyre wear and fuel burn together, not separable**: there is no fuel model, so a positive slope means the tyre loss outweighed the fuel gain. Traffic and track evolution also move it. Confidence ~55% on a published value, as a relative reading between cars of the same race |
| Best lap per stint (`stintBestLapTimes`) | Fastest timed lap of each stint, never lap 1, a pit lap or the stint's first lap after a stop | — |
| Sectors (`sectors.ts`) | The F1 analysis, typed on the lap fields it needs, so timing sheets with S1–S3 use it unchanged | As for F1 |

### Stock Car pages (Chronon sheets → `buildTimingDebrief`)

- **Classification** comes from the RES sheet as printed (positions, laps, total time, In Pits); gaps
  are total-time differences for cars on the winner's lap. Not-classified cars follow, in printed order.
- **Start** = lap 0 of the lapchart printed at the end of the VAV sheet: the order the timing recorded
  at the start, so grid changes (Baptista's exclusion in round 1) are already in it. It is not the
  qualifying order. Places gained = start − finish. In race 1 the recorded start is the race-2 grid's top
  12 reversed **except places 10–11 (#1 and #4) swapped**; the reason is not in the files, so the page
  states the regulation (Art. 8.2) and the recorded order, not a claim that they match exactly.
- **Not shown:** the RES letter after the team (S/Q/A) and the number left of In Pits (it equals the
  lap of the car's best lap for all 63 cars, so it adds nothing); the VAV "Speed" column (≈206 km/h on
  green laps, empty on out-laps: a speed at a fixed point Chronon doesn't name); the stewards'
  "Announcements" (parsed and kept by the adapter, not a full decision feed).
- **Names** change case only ("ENZO ELIAS" → "Enzo Elias"); accents the sheets leave out stay out.
- **Colours** identify teams, not liveries: eight validated hues in the order of each team's best
  finish, teammates dashed, other teams neutral grey; charts label every line with the car number.

## Terrain relief (`src/core/track/terrain.ts`, ADR 0018, proposed)

For circuits with no car positions (Curvelo). **Low precision**: the page carries the precision label
(ADR 0018). Readers: `src/pipeline/adapters/osm.ts` (`.osm` XML, no dependency) and
`dem-geotiff.ts` (`geotiff`, D6), which saves a ~2 km crop as `.cache/dem/curvelo-crop.json`.

**Curvelo result (2026-11-24):** OSM way 583743501 (tagged `name=Curvelo Short`, `oneway=yes`) is the
only closed `highway=raceway` loop within 3% of 3,330 m: 3,304.5 m resampled (−0.8%); the other loop is
2,991 m (−10%). Anticlockwise: passes. Heights 677.9–707.7 m (range 29.8 m), total climb 43.9 m per lap,
14 estimated corners. The distance origin is the way's first node, not the start/finish line.

| Step | How | Error sources |
| --- | --- | --- |
| Centreline | OSM `highway=raceway` way(s), closed, in driving order; local east/north metres (equirectangular around the first point) | OSM is traced by volunteers from imagery: offsets of a few metres; the line is the track's middle, not a racing line |
| Gates | Length within 3% of the published 3,330 m; direction by the shoelace sign must be anticlockwise; otherwise `TerrainError` with a code and nothing is published | — |
| Heights | Every 10 m along the line, bilinear between the four nearest grid cells (cell centres) | Copernicus GLO-30 is a **surface** model: grandstands, buildings and trees next to the track raise it. Vertical accuracy (Copernicus DEM Product Handbook v5.0, 2022): specified < 4 m LE90 (Table 1); WorldDEM validation against ICESat, mean LE90 1.95 m outside EEA39 (Table 12; measured on the unedited WorldDEM, not on GLO-30 itself). The tile is `PixelIsPoint`: the tie point is the centre of the top-left cell (handbook §1.2.2; read from the file's GeoKeys). Datum: the grid's (EGM2008 geoid for Copernicus) |
| Smoothing | Centred moving average over 40 m (≥ the ~30 m posting), wrapping around the lap | Flattens crests and dips shorter than ~40 m |
| Summary | Min, max and total climb (sum of rises along the smoothed lap) | Total climb grows with noise; reported to 0.1 m but meaningful to a few metres |
| Estimated corners | Heading change over ±30 m; a corner is a run turning ≥ 0.25°/m (radius ≤ ~230 m) with ≥ 25° in total, placed at its sharpest point; labelled "curvas estimadas" | Fast sweepers above ~230 m radius are not counted; no official numbering is claimed |

## Track-day sessions (`src/core/track-day/session.ts`, ADR 0020, proposed)

| Measure | Rule | Limits |
| --- | --- | --- |
| Lap kind | Against the car's own best lap: over 1.5× = a lap with a stop (pits, paddock, red flag); up to 1.05× = fast; between = slow (out-lap, traffic, cooling) | No pit-lane flag or flags in the data: a slow lap is not explained |
| Runs | A lap with a stop opens a new run; only its last 1.25× best counts as time on track (an out-lap estimate) | The out-lap length is a guess; time on track is approximate |
| Spread | Standard deviation of the fast laps, from 4 of them | Few laps, few drivers: a ranking of spreads is loose |
| Gain | Best of the first run minus the session best | Track and air temperature change through the morning; a gain is not only the driver |
| Cars on track | Every run, minute by minute | Built from the estimated run starts |
| Weather (`core/weather/session-weather.ts`, ADR 0023) | Open-Meteo hourly values for the circuit's centre: ECMWF IFS (~9 km) hour by hour over the session's hours, ERA5 (~25 km) as a summary beside it; dry = < 0.2 mm in the window; rain is the total of the hour before each mark | A model for a grid cell, not a reading at the track: a lone shower can be missed. No asphalt temperature. Cloud cover disagrees between models (Curvelo 2024: 100 % vs 47–81 %). Confidence ~80 % on dry/wet and air range, ~50 % on cloud |
| Track temperature, estimated (`core/weather/track-temperature.ts`, ADR 0025 and addendum) | Energy balance of a 5 cm asphalt layer, stepped every 60 s from the day before with hourly air, sunlight, wind and cloud: absorptivity 0.85 (Curvelo 0.90) · sunlight in; convection (5.7 + 3.8·v, v = 0.5 × 10 m wind), long-wave to a Swinbank sky moved to air temperature by cloud (ε 0.93) and conduction (12 W/m²K) to a deep layer at the day's mean surface temperature, out. Constants fitted to Audace Tech's measured track temperatures (2026, 35 days, 9 circuits) | Mean absolute error 3.5 °C, 82 % of half-hours within ±6 °C (leave-one-event-out RMSE 5.1 °C); 10–17 °C off on days the weather model gets wrong (unforecast cloud, rain). Whole degrees, "≈", labelled estimated |
| Track temperature, measured (`core/weather/track-readings.ts`, ADR 0025 addendum) | Audace Tech's minute readings: per minute the mean of the sensors that read; over the race window min, max and mean (≥ 5 minutes) | Three points on the track, not the whole lap; a sensor in shade or a wet line reads differently |
| Wind words (`core/weather/live.ts`, ADR 0025) | 8-point compass from the direction the wind comes from; Beaufort force from km/h (WMO bands); WMO weather code → sky words | Model values for the grid cell around the circuit, not a reading at the track |

## Elevation lab (`src/core/track/`)

**Profile** (`profile.ts`): the z coordinate of the cars' position telemetry, from up to 6 laps by
different drivers, resampled on a 5 m grid, averaged, smoothed (Gaussian, σ 15 m for height, 25 m for
curvature), then gradient and vertical curvature are derived. Quality gates:
1. Plausibility: drop a lap whose height jumps more than 1 m + 25% of the sample spacing, or whose length is > 3% off the median.
2. Outliers: drop laps that deviate from the point-wise median by more than max(1 m, 3× the typical deviation).
3. Consistency: lap-to-lap spread must be ≤ 1 m, else `TrackDataError` → the pipeline retries with Qualifying.

Sanity check against known figures: Spa 102 m, Red Bull Ring 63 m, Interlagos 43 m, Monaco 42 m,
Suzuka 40 m, Hungaroring 35 m, Melbourne / Mexico City 2–3 m.

**Braking zones**: stretches where the reference lap brakes and the speed drops by ≥ 10 km/h; each
gets its mean gradient and mean vertical load factor `1 + v²κ/g`.

**Physics** (`physics.ts`): point mass at the tyre limit,
`a = [μ(m g cosθ + m v² κ + ½ρ ClA v²) + ½ρ CdA v² + m g sinθ] / m`, with air density from the
circuit's altitude, `ρ = 1.225·exp(−h / 8434)` (≈ 1.12 kg/m³ at Interlagos, ≈ 0.94 at Mexico City).
Cars (road, GT3, F1) use illustrative parameters: they compare effects; they don't predict lap times.

**Downforce lesson** (`corneringLimit` in `physics.ts`, lesson 3): steady flat corner at the grip
limit, m·v²/r = μ(m·g + ½ρ·C_L·A·v²) → v² = μ·m·g / (m/r − ½μρ·C_L·A). When the denominator is ≤ 0
(r ≥ 2m / (μρ·C_L·A)) the model has no grip limit and says so instead of dividing by zero. Labelled
as a model on the page. Ranges and their sources:
- Mass fixed at **768 kg**, the 2026 minimum (car + driver, no fuel): formula1.com, "12 rule changes
  you need to know in 2026"; Red Bull Racing's 2026 regulations guide.
- **C_L·A 0–7 m²**, default 4.5: Pat Symonds (Autosport, "The numbers that reveal F1's aerodynamic
  efficiency improvements") gives a frontal reference area just under 1.5 m² and an illustrative
  lift coefficient of 4.5 on that area (≈ 6.75 m²); the FIA expects 2026 cars to have ~30% less
  downforce (formula1.com, "FIA unveils Formula 1 regulations for 2026…"), ≈ 4.7 m². 0 = no wings.
  The braking lab's illustrative F1 (3.8 m²) sits inside this range.
- **μ 0.8–2.0**, default 1.7: Motor Sport Magazine's "Technofile — the slick tyre" (July 1999) puts a
  modern slick around 1.8; Vehicle Physics Pro's tyre notes give 1.7–1.9 for racing slicks. Real μ
  falls as load rises (load sensitivity), which this model ignores.
- **Air density**: this track's, from its altitude (formula above), or ISA sea level 1.225 kg/m³.
- **Radius 20–400 m**: a model input, not a claim about any corner.
Confidence: ~70% that these ranges bracket a 2026 F1 car — based on public, partly illustrative
figures; teams don't publish theirs.

**Zone reading and challenge** (`braking.ts`): the F1 entry/exit speeds are scaled per car; the
ideal braking point is found by binary search on the simulated approach over the real profile, and
compared with the same approach on a flat track. Verdicts: overshoot (> 3 km/h over the target at the
apex), early (> 6 m before the ideal point), on target. A "twist" (the climb helps but the crest
matters more, or the reverse) is only named when the zone's vertical shape is actually a crest or a
compression.

**Realistic model** (`realisticTerms` in `physics.ts`, challenge only; lessons keep the simple model —
proposed): (1) trail braking — in the last 35% of the speed-energy drop (v² − v_target²) the tyres'
braking force tapers linearly to 40% at the target speed; drag and slope keep acting. (2) Energy
recovery, F1 only — the MGU-K takes up to 350 kW from the rear axle's share (40%) of the tyres' braking
power, reported as kJ per stop; at the grip limit it replaces friction braking, so it does not move the
braking point. Effect: a downhill, Interlagos-T1-like F1 stop moves from ≈103 m to ≈130 m before the
apex (real ≈180 m), ≈0.6 MJ recovered. Sources for the fixed numbers: 350 kW MGU-K and ~9 MJ per lap
(F1technical, "F1MATHS: The telemetry reveals key differences between a 2026 and a 2025 flying lap at
Spa-Francorchamps"). The 35% / 40% taper and the 40% rear share are illustrative (no published
value). Confidence: ~50% on absolute distances; the direction (earlier, longer zones) is solid.
Realistic scores are kept apart in the scoreboard (`<zone>|<car>|real`).

**Guided course** (`courseStops` in `braking.ts`, proposed): challenge zones ranked by |GT3 elevation
effect| (metres between the ideal braking point on the real relief and on a flat track), at most 7;
when fewer than 5 qualify, the other zones fill in, ranked the same way, as stops to look at; shown in
lap order. A stop counts as done when any car has an on-target attempt in the challenge scoreboard.

**Known limit**: real drivers trail-brake and, in 2026, manage energy under braking, so real F1
braking zones are longer than the model's (≈ 180 m of brake into Interlagos T1 vs ≈ 100 m modelled).
The lessons rest on the *difference* elevation makes, not on absolute distances.
