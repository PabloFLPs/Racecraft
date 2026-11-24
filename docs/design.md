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

**Light theme** (`:root[data-theme='light']`, same token names): cool paper `#f3f4f6` (not cream),
white surfaces, ink `#1b2027`. The white "hard" tyre becomes `#b8bdc4` so it shows on white;
good/bad/accent are darkened (`#12733f`, `#c4362c`, `#6e5000`) to keep 4.5:1 text contrast.
`--color-accent` is the interactive highlight (pressed buttons, focus ring, cursors, "you" markers):
yellow on dark, deep amber on light. The theme is applied before first paint by an inline script
(saved choice in `localStorage['racecraft:theme']`, else `prefers-color-scheme`). Exports and the 3D
canvas read the current tokens, so a PNG made in light mode is light.

**Share image** (`src/lib/share-image.ts`): 1200×630, dark tokens as literal hex (an image has no CSS
variables), normal-width Archivo 400/800 (Satori reads WOFF, not WOFF2, and has no `font-stretch`): kicker,
GP name, circuit line, the first insight, the race strip, the winner's stints, the disclaimer. No F1 or team marks.

**Type**: Archivo (variable, self-hosted via Fontsource) in two voices — expanded (`font-stretch`
118%, weight 820) for display titles, normal width for reading. Tabular figures everywhere.
Sentence case, no all-caps labels.

## Rules

- Charts render at a 760-unit viewBox. Below 640 px, island charts (lap charts, duel) measure their
  container and draw at its width, so 12 px text stays 12 px with no sideways scroll; server-rendered
  charts can't measure and still scroll sideways there.
- Lap charts have a "Show as a table" alternative (a native `<details>`; the table is built only when opened).
- Legends next to an HTML chart use a colour swatch and chalk text, never team-coloured text (contrast).
- Teammates share a colour: the second is dashed.
- Motion is quality of life, never decoration (modelled on Marksage). Tokens `--ease-out`
  `cubic-bezier(0.22, 1, 0.36, 1)` and `--ease-spring` `cubic-bezier(0.34, 1.56, 0.64, 1)`; enter
  160–260 ms, exit 120–220 ms; classes `anim-fade`, `anim-rise`, `anim-pop`, `anim-spin-in`,
  `anim-stagger`, `skeleton` in `src/styles/global.css`. Where it is used:
  - feedback: buttons press (scale 0.96), pressed state eases in, busy exports shimmer, the status line rises in and clears itself;
  - state changes: play↔pause and recenter icons spin in, the theme icon swaps, the duel crossfades on a new pair, a new chart series fades in, what-if results pop, challenge verdicts rise in;
  - loading: skeletons for the 3D view and the duel instead of text;
  - layout: race filters and track sorting animate through the View Transitions API; pages cross-fade (`@view-transition`);
  - camera: Recenter glides the 3D camera back in 520 ms.
  Everything collapses under `prefers-reduced-motion` (durations → 0.01 ms, view transitions off, the braking run jumps to the result).
- The race-control timeline reuses the race strip's lap grid (one CSS grid column per lap), so a
  penalty on lap 42 sits under lap 42 of the strip.
- Cars are dots: accent in the lab, team colour in the ghost lap (teammate outlined). A silhouette
  marker was tried in v0.14 and dropped (poor visibility at map scale).
- Every scrollable region is focusable; every control is a real button or input with a label.
- Copy is plain and specific: buttons say what happens ("Download PNG", "Brake"), errors say what to do.

- 3D view: "Follow the car" brings the camera to 42% of the overview distance and slides the target
  onto the car (rate 6/s, instant under reduced motion) while the reader can still rotate; the view is
  focusable: ← → rotate 15°, ↑ ↓ tilt 6°, + − zoom, F follow, 0 recentre (which also stops following).

Known compromises (see ROADMAP): chart text grows on wide screens (fixed viewBox); SVG markers in the lessons jump rather than glide (SVG attributes are not CSS-transitionable everywhere).
