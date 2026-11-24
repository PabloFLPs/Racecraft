# 0019 — GT World Challenge: feasibility spike only

Status: proposed (2026-11-24). Scope only; findings in the addendum (phase D).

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

## Addendum (phase D, 2026-11-24): spike findings

**File examined:** GTWC Europe Sprint Cup Round 2, Brands Hatch, Race 1 (3 May 2026), "Class Result List",
Provisional ver 1.0, notice-board document #182:
`https://api.gt-world-challenge-europe.com/documents/notice/10459/notice-board_document-number-189_69f7356a59e7ebed52e99750_03052026-11-45-46.pdf`
(read through the web reader; the sandboxes can't download from SRO's hosts).

| Question | Finding |
| --- | --- |
| Format | PDF with text (2 pages), signed by the race director; the same layout as the overall "Result List" (e.g. Endurance Cup Paul Ricard final classification). |
| Columns | Nr. · Drivers · Team · Laps · Total Time · Gap · Kph · Lap Time · Kph, with car model and entrant on a second line; class blocks (Pro/Gold/Silver/Bronze) in the class version. |
| Per-lap times | **No.** One "Lap Time" per car: its best lap, paired with the lap it was set on. |
| Sectors | **No.** |
| Driver per lap | **No.** The crew is one field ("T.Mosca/M.Zagazeta"); only the class footer names the driver of the class's fastest lap ("Car 48 driver Maro Engel on lap 30"). |
| Other public places checked | The results pages on gt-world-challenge-europe.com (classification table only, no files); the notice board (result lists, timetables, decisions); Al Kamel's public archives (they hold ELMS/WEC/Le Mans Cup "Analysis" PDFs with sectors, none for GTWC Europe found). Live timing needs Al Kamel credentials (off-limits). |

**Decision (proposed):** no parser and no `TimingSession` extension now: the public file has nothing
per lap, so a car ≠ driver model would have no data to hold. What it does support (classification with
crews, classes, best lap and its lap, penalties as text) is a results table, not a debrief.
Confidence ~75% that no public per-lap file exists for 2026 (not checked: team-shared files, SRO's
media centre behind a login).

**What would change this:** SRO publishing a lap analysis (as Al Kamel does for ELMS), or SRO granting
access to one. A car ≠ driver model should then be designed on that file's shape (a driver column per
lap or stint changes), not guessed now.
