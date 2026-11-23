# Design

## Direction: "pit wall at night"

Asphalt surfaces, chalk-white text, and **the five tyre-compound colours as the only accents** — the
one colour code every F1 fan already reads. One memorable element per feature, everything else quiet:

- **Debrief → the race strip.** A full-width band under the title: one cell per lap, coloured by tyre
  phase, hatched yellow for SC/VSC and red for a red flag, with the winner's stints underneath. The
  whole race at a glance, before any chart.
- **Lab → the track itself.** Mini maps coloured by altitude (low = wet blue, high = medium yellow),
  and the 3D relief with a curtain down to the ground so height reads as height.

## Tokens (`src/styles/global.css`)

| Token | Hex | Use |
| --- | --- | --- |
| asphalt | `#1c2026` | page background |
| surface / raised | `#242a31` / `#2d343c` | chart frames / controls |
| line | `#3b434d` | rules, borders |
| chalk / fog | `#ecebe5` / `#9ba4ae` | text / secondary text |
| soft · medium · hard · inter · wet | `#e5483f` `#f2c230` `#e8e8e2` `#3cb46a` `#3d8be0` | compounds, phases; medium doubles as the action/focus colour (yellow flag) |
| good / bad | `#4cc47c` / `#ef6a5f` | gained / lost time |

**Type**: Archivo (variable, self-hosted via Fontsource) in two voices — expanded (`font-stretch`
118%, weight 820) for display titles, normal width for reading. Tabular figures everywhere.
Sentence case, no all-caps labels.

## Rules

- Charts render at a 760-unit viewBox and scroll sideways below 640 px, so chart text never shrinks below legibility.
- Teammates share a colour: the second is dashed.
- Motion only answers the user (lap playback, the braking run); `prefers-reduced-motion` skips the run animation.
- Every scrollable region is focusable; every control is a real button or input with a label.
- Copy is plain and specific: buttons say what happens ("Download PNG", "Brake"), errors say what to do.

Known compromises (see ROADMAP): chart text grows on wide screens (fixed viewBox); the 3D view has no
keyboard controls yet.
