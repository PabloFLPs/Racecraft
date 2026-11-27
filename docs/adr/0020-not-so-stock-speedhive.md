# 0020 — Not So Stock Challenge from MYLAPS Speedhive: a track-day debrief demo

Status: accepted by Pablo for the scope (2026-11-27: "a demo with the 2024 session only"); the analysis
rules and the privacy posture are proposed. Not legal advice.

## Context
- Not So Stock Challenge: track days at Circuito dos Cristais (Curvelo) with Porsche Center BH, "closed
  event, drivers and guests only" (notsostock.com.br). Timing by **TechTime** (Curvelo), per Pablo's
  contact; TechTime published on **RaceHero**, which shut down on 2024-12-31 and took the 2022–2024
  results with it (eKartingNews, 2024-12-06; RaceHero's own notice).
- The only public session found (2026-11-27): "2ª MOBIL 1-NOT SO STOCK CHALLENGE", 2024-04-20, "TREINO
  UNICO", 35 cars, uploaded by **RM Racing** with Orbits to **MYLAPS Speedhive**, full 4.42 km layout.
  Nothing for 2025–2026 on Speedhive, RaceHero or the organiser's site.
- Speedhive's public results API (the one its pages call) returns the classification (name, car number,
  class, best lap) and every car's laps (time of day, lap time, average speed). It also returns
  transponder and account ids. No sectors, no pit-lane flag, no car models.
- The organiser's ranking page names drivers with their lap times in public; Speedhive shows the same
  names to anyone.

## Options
1. Wait for TechTime exports from the organisers (with their OK). 2. **Demo from the one public
   session** (Pablo). 3. Drop it.

## Decision
- Option 2. `SPEEDHIVE_SESSIONS` lists that one verified session; the pipeline downloads the event,
  the classification and each car's laps **once each** into `.cache/speedhive/` (JSON, one request at a
  time, the project User-Agent) and never keeps transponder or account ids. Pages: `/not-so-stock/` and
  `/not-so-stock/2024/2-etapa/`, in the Experimentos hub, "Experimental" badge, source line with a link
  to the Speedhive session, a "can't show" list.
- **Names as published** (proposed): the page names drivers exactly as the organiser published them,
  says so, and offers removal on request (footer contact). Initials-only was the alternative.
- **Analysis rules** (proposed, `TRACK_DAY_RULES`): against each car's own best lap, a lap over 1.5× is
  one with a stop (it opens a new run, and only an out-lap of 1.25× best counts as time on track); up to
  1.05× is a fast lap; spread = standard deviation of fast laps from 4 of them. No flags, so a slow lap
  may be traffic, a yellow or cooling down; the page says so.

## Consequences
- The session ran the full 4.42 km layout; the relief is the 3.3 km Stock Car layout (ADR 0018). The page
  says so; a full-layout relief is ROADMAP work.
- A future round needs only a new `SPEEDHIVE_SESSIONS` entry if the organisers publish there again, or a
  TechTime/Orbits CSV importer if they send files.
