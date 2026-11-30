# Data sources and how far to trust them

Checked on 2026-11-23. This is a summary for decisions, not legal advice.

## The chain

```
F1 live-timing feed (Formula One Management; what the official timing screens and app show)
  → FastF1 (open-source Python library, unofficial; reads that feed after each session)
    → TracingInsights/<year> (community repo on GitHub, Apache-2.0; FastF1 output as JSON, ~30 min after a session)
      → Racecraft pipeline (.cache/ → data/) → pages
```

- **Origin is official, access is not.** The numbers come from F1's own timing system (the same
  feed as the official live timing). Neither FastF1 nor TracingInsights is affiliated with F1; both
  say so. There is no public, documented, licensed F1 API behind this.
- **TracingInsights** publishes the 2026 files under Apache-2.0. That licence covers their files and
  processing; it cannot grant rights F1 holds over the underlying timing data.
- **Formula 1's own terms** treat results and timing data as F1 intellectual property and allow
  limited personal / educational, non-commercial use.

## What this means for Racecraft

| Use | Status |
| --- | --- |
| Personal analysis (today) | Fine: public data, non-commercial, credited on every page |
| Sharing images/clips on social media, unmonetised | Low risk in practice (common in the F1 data community), same caveat as above |
| A public site with ads, paid tiers, or selling data/analysis | **Not covered.** Needs a licensed source (F1 data partners) or explicit permission |

## Publishing as open source, non-monetised (asked 2026-11-23)

Short answer: low risk, not zero. This is the same footing as FastF1, TracingInsights' own site and
many public F1-data projects. What keeps it low:

- **The code is yours** and can be open source under any licence you choose (changing LICENSE is an
  owner decision: ADR 0008). Apache-2.0 or MIT match the data's Apache-2.0; AGPL-3.0 matches Marksage.
- **The repo holds no F1 data**: `data/` and `.cache/` are gitignored. The deployed site does serve
  derived numbers and per-race telemetry JSON (`/data/telemetry/…`), which is a redistribution of
  processed timing data. Keep it non-commercial and credited.
- **No F1 or team branding**: no logos, official F1 typeface, photos or team marks. Driver names,
  results and team colours as plain hex are facts. "Racecraft" does not use an F1 mark.
- **Disclaimer on every page** (footer): unofficial, no ties to F1/FIA/teams, numbers are analysis.
- **Be ready to comply**: put a contact (GitHub issues or e-mail) in the footer and README; if F1
  asks, take the telemetry endpoints down first.
- **LinkedIn**: post your own screenshots and code; avoid F1 imagery in the post itself.

Anything with money attached (ads, sponsors, paid tiers, selling exports) changes the answer: see the
table above. This is a risk summary, not legal advice.

## Reliability (accuracy, not licence)

- Lap times, positions, pit timing, compounds and race-control messages come straight from the
  timing feed: as reliable as the official screens, with known glitches (pit-lane times of a few
  seconds or a garage visit — flagged as anomalies; see docs/methods.md).
- Car telemetry (speed, throttle, brake, gear, x/y/z) is the **public** feed: sampled at a few Hz,
  interpolated by FastF1, and sometimes corrupt (Hungary 2026 distance channel, Monaco's missing
  positions). Racecraft gates it and says when a duel or relief is unreliable.
- Elevation is derived from car position z, not surveyed: good for relative shapes (crest vs
  compression, ~1 m between laps), not a survey-grade altitude.
- **Position x/y cannot show racing lines.** Measured 2026-11-23 on cached laps (Hungary
  qualifying, Spain race): the lateral distance between different drivers' laps is a median of
  0.06 m, p90 0.3 m, p99 under 2 m, while real lines differ by metres. The feed places every car on
  (almost) the same path; a FastF1 maintainer describes it the same way, and TracingInsights quotes
  ±2–3 m precision. So x/y are good for *where along the lap* a car is, not *where across the
  track*. Any "racing line" overlay from this data would be the feed's path plus noise.
- **No aerodynamic data exists in the public feed** (no wing settings, ride height, loads or
  downforce). Speed, throttle, brake, gear, RPM and DRS can show the *effects* of a setup (top speed
  vs minimum speed in fast corners), not the aerodynamics. Car data is sampled every ~0.24 s
  (~20 m at 300 km/h), so time differences between drivers inside one corner are meaningful at
  roughly the 0.05 s level, not in milliseconds. The `acc_x/acc_y` channels are derived by
  TracingInsights from speed and the path, not measured.
- Qualifying comes from the same Grand Prix's `Qualifying/session_laptimes.json`; its `qs` column
  says which part (Q1/Q2/Q3) each lap belongs to. There is no results or grid file upstream.
- Everything else on the pages (insights, switch windows, what-if, physics) is **our analysis** of
  that data, with the methods and limits in docs/methods.md. It is not official.

## Other series (experimental, checked 2026-11-24)

Not legal advice, and not a legal opinion: a cautious, documented posture (ADR 0017). Since
2026-11-24 (night) the Stock Car and relief pages are in every build (Pablo's decision); online at
https://racecraft-page.vercel.app since 2026-11-26 (data deployed by CI: docs/deploy.md).

| Source | What Racecraft uses | Terms found | Posture |
| --- | --- | --- | --- |
| Chronon timing PDFs (Stock Car Pro Series) | Lap times, S1–S3, pit laps, positions, classification, as derived analyses | Home page: "Copyright All Rights Reserved © 2025" and "Audace Tech - Todos os direitos reservados © 2025"; no terms of use, no contact address found. The PDFs are posted publicly and signed by the race director and stewards. Commercial rights to the series: Vicar (promoter); owner: Grupo Veloci (2025 technical regulation). | Download each file **once** into `.cache/stockcar/` (polite User-Agent, no crawling). **Never commit or serve the PDFs.** Publish only derived numbers and charts, credited "Cronometragem: Chronon"; those pages' footer credits Chronon instead of TracingInsights. In the normal build by Pablo's decision (ADR 0017 addendum): derived data are not protected as such (Lei 9.610/98 art. 7 XIII § 2); honour any takedown request; the courtesy e-mail is still worth sending (draft: `docs/outreach/chronon-vicar.md`). |
| Brazilian law context | — | Lei 9.610/98, Art. 7 XIII: databases and compilations are protected for the selection, organisation or arrangement of their content; §2: that protection does not cover the data themselves. Lap times are facts. Confidence ~65% for how this applies to timing sheets. | Supports "derived facts, not copies"; does not replace permission. Brazil has no EU-style sui generis database right (confidence ~70%). |
| SRO / GT World Challenge results (live timing: Al Kamel) | Results / analysis from public files only. Spike done (ADR 0019 addendum): the public 2026 race files are classification PDFs on the notice board, with no per-lap data | "© 2026 SRO Motorsports Group. All Rights Reserved."; live V2 feed needs Al Kamel credentials. SRO is UK-based; the UK keeps a sui generis database right (confidence ~70%). | **Spike only** (ADR 0019): parse one public file locally, publish nothing, no live timing. Ask SRO before any public page. |
| MYLAPS Speedhive (Not So Stock Challenge, ADR 0020) | One 2024 session: names, car numbers, classes and lap times as derived analyses | Public results API (an OpenAPI spec is public); MYLAPS publishes Terms of Use for its apps (2025 PDF), not reviewed in full. MYLAPS' privacy notice says results built from the organiser's registration data are published on Speedhive. The organiser's own site lists drivers with lap times. | Download each file **once** into `.cache/speedhive/`; never keep transponder or account ids. Names exactly as published, removal on request. Pablo's contact is one of the organisers: their written OK is worth asking for before more rounds (confidence ~60% that publishing an amateur track day's public results needs nothing more). |
| Open-Meteo historical weather (ADR 0023) | Hourly air temperature, humidity, rain, cloud, wind and sunlight for a session's day (ECMWF IFS, ERA5) | Free API for non-commercial use (fewer than 10,000 calls a day); data under CC BY 4.0, attribution required (open-meteo.com/en/terms, /en/licence) | One call per day, place and model, cached in `.cache/weather/`; "Open-Meteo.com (CC BY 4.0)" linked beside the numbers. Racecraft stays non-commercial (Pablo), so the free tier fits. |
| Open-Meteo forecast API (ADR 0025) | Current conditions (15-minute model data) and yesterday + today hourly at the circuit, fetched by the visitor's browser on the radar page | Same terms as the historical API above (free non-commercial, CC BY 4.0, attribution) | Nothing stored; fetched with the radar after the click, every 5 minutes while open; credit linked under the map. |
| Audace Tech track temperatures (ADR 0025 addendum) | Measured track temperature, 3 sensors, one reading a minute, per event day (crono.audacetech.com.br/temperaturas/, `indice.json` and `tt/temperaturas<date>.csv`) | Public page of the official timing provider; no stated licence: same footing as the timing sheets (ADR 0017) | Only listed race days, downloaded once into `.cache/track-temps/`, never served; pages show the race window's range and mean with a link; used to calibrate the estimate. |
| Chronon laps CSV (ADR 0017 addendum 2026-11-28 (2)) | Lap table of one race whose lap PDF is missing (round 6, race 2) | As the PDFs (ADR 0017) | Downloaded once into `.cache/stockcar/`, never served; equal to the PDF on round 6's sprint. |
| RainViewer Weather Maps API (ADR 0024) | Past ~2 h of radar tiles around Curvelo, fetched by the visitor's browser on demand | Free for personal, educational and small-scale community use; "Weather data by RainViewer" credit with a link is mandatory; free tier since 2026-01-01: no nowcast, zoom ≤ 7, 100 requests/IP/min | Nothing stored or rebuilt; loaded only after a click, from one page; credit and a privacy line beside it. |
| OpenStreetMap standard tiles (ADR 0024) | The base map under the rain radar, fetched by the visitor's browser on demand | ODbL data; tile usage policy: light use, referer sent, no heavy use, attribution required (operations.osmfoundation.org/policies/tiles) | Only after the radar is turned on, from one page; "© OpenStreetMap contributors" linked beside it. |
| Copernicus DEM GLO-30 | Elevation along the Curvelo centreline (a 21 KB crop of tile `S19 W045` is kept in `.cache/dem/`; the tile itself can be deleted) | "Licence for the use of the Copernicus WorldDEM-30": free, worldwide; Art. 6 requires a notice when data are adapted and a no-liability sentence. | Show both notices (below) in the page's source line and here. |
| SRTM 1″ (fallback) | Same | Public domain (USGS) | Credit anyway: "Elevação: NASA SRTM / USGS". |
| OpenStreetMap | Circuit centreline geometry | ODbL 1.0: a public Produced Work needs "© OpenStreetMap contributors" near it; a publicly used Derivative Database must be offered under ODbL. | Attribution next to the relief. The derived track JSON (OSM line + DEM heights) is treated as a Derivative Database (confidence ~70%) and offered under ODbL, with a `LICENSE-ODbL` note beside the file, linked from the page. |
| Logos, liveries, photos (all series) | — | Trademarks / copyright | Never used (Stock Car, Vicar, SRO, GTWC, manufacturers, teams, sponsors). Names as text only. |

Copernicus notices, verbatim from the licence (Art. 6 b and c):

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
> 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

> The organisations in charge of the Copernicus programme by law or by delegation do not incur any
> liability for any use of the Copernicus WorldDEM-30.

What these sources **can't** show, on every Stock Car page: no car telemetry (speed, throttle, brake
traces), no tyre compounds, no race-control feed (safety cars are estimated from lap times), no
penalties or post-race decisions beyond what the signed classification states.

## Sources
- FastF1 README and docs (docs.fastf1.dev): "uses data from F1's live timing service"; unofficial notice.
- TracingInsights/2026 README and docs (mintlify.com/TracingInsights/2026): FastF1-based, Apache-2.0, not affiliated.
- formula1.com legal notices and guidelines: timing data and statistics as F1 IP; non-commercial use only.
- Chronon: https://www.chronon.com.br/ (footer) and the 2026 round 1 files under
  https://www.chronon.com.br/wp-content/uploads/2026/03/ (`SP26_1_P1_VAV.pdf`, `SP26_1_P2_VAV.pdf`, `SP26_1_P1_RES.pdf`, `SP26_1_P2_RES.pdf`).
- CBA, Stock Car Pro Series sporting regulation 2024 (Art. 1, Vicar / Instituto Stock):
  https://cba.org.br/upload/downloads/722/stock-car-pro-series-regulamento-desportivo-2024-.pdf ;
  2026 sporting regulation (Art. 5.2 race format, Art. 8.2 inverted grid):
  https://www.cba.org.br/upload/downloads//860/stock-car-pro-series-regulamento-desportivo-2026-.pdf
- Lei 9.610/98: https://www2.camara.leg.br/legin/fed/lei/1998/lei-9610-19-fevereiro-1998-365399-normaatualizada-pl.html
- SRO: https://www.gt-world-challenge.com/about ; Al Kamel V2 credentials: https://help.hhtiming.com/timekeeper-specific-info/alkamel-v2/
- Copernicus DEM licence: https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf ;
  AWS bucket and tile naming: https://registry.opendata.aws/copernicus-dem/ , https://copernicus-dem-30m.s3.amazonaws.com/readme.html
- SRTM: https://data.usgs.gov/datacatalog/data/USGS:EROS5e83a3ee1af480c5
- OSM: https://osmfoundation.org/wiki/Attribution , https://osmfoundation.org/wiki/Licence_and_Legal_FAQ
