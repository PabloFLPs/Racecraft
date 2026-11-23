# 0001 — Astro 7 static site with React islands

Status: accepted (Pablo, 2026-11-23). Supersedes the single-file HTML MVPs (`racing-projects`, v0.3).

## Context
Dozens of content-heavy pages (one per race and per circuit, × 2 locales), regenerated after each
Grand Prix, with a few interactive parts: pickers, a telemetry duel, a 3D relief, a physics
challenge, image export. The MVPs proved the content; inlined HTML templates did not scale (strings
of SVG, physics inlined by stripping types, no components, no i18n). Pablo wanted to learn Astro.

## Options
| Option | For | Against |
| --- | --- | --- |
| **Astro + React islands** | HTML by default; JS only for interactive parts; content collections fit generated JSON and MDX lessons; React for charts and r3f | Two component models (`.astro` + `.tsx`) |
| Next.js (App Router) | Pablo knows it; RSC can also ship little JS | Heavier for a static content site; server features unused |
| Vite + React SPA (Marksage's stack) | Proven by Pablo in Marksage | Everything client-rendered; worse first paint and SEO for content pages |

## Decision
Astro, static output, React 19 islands, Tailwind 4. **Astro 7** (current major since 2026-06-22)
instead of 6: it is a foundations release (Rust compiler, Vite 8) with almost no API change, so what
one learns for 6 applies.

## Consequences
- Pages are `.astro`; anything stateful is a `.tsx` island with `client:visible`/`client:idle`.
- Static hosting anywhere (no server). Dynamic per-user features would need an adapter later.
