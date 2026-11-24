# 0015 — Guided course selection, realistic braking model, profile payload encoding

Status: proposed (2026-11-24).

## Context
ROADMAP 3.2–3.4 and the lab page's size budget.

## Decisions
- **Course** (`courseStops`): challenge zones ranked by |GT3 elevation effect|, max 7; fewer than 5 →
  other zones fill in as "look only" stops; lap order. Progress reuses the challenge scoreboard.
- **Realistic model** (challenge only; lessons stay simple): trail-braking taper (tyres' force to 40%
  over the last 35% of the energy drop) and, for F1, MGU-K recovery (350 kW cap, 40% rear share)
  reported in kJ — not as a braking effect, since at the grip limit it replaces friction braking.
  Taper and rear share are illustrative; scores kept apart (`|real`).
- **Profile payloads**: integer deltas at fixed precision (lab page 49.5 → 33.2 KB gz).
- **3D view**: follow camera (42% distance, target slides at 6/s); arrows/±/F/0 when focused;
  modifier shortcuts pass through.

## Consequences
The realistic model still under-predicts real F1 braking distances (~130 m vs ~180 m into Interlagos
T1); it shows the direction, not the number.
