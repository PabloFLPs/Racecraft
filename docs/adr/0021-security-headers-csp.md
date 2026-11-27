# 0021 — Content Security Policy and security headers

Status: proposed (2026-11-27; Pablo asked to implement ROADMAP 1.3, the design is the agent's).

## Context
- Static Astro site on Vercel. Astro emits inline scripts (island loader, the theme script) and
  `<style>` blocks; pages carry server-rendered `style=""` attributes (486 on a race page: chart colours,
  widths). No third-party scripts, fonts, analytics or iframes.
- Astro 7.4 has `security.csp`: a `<meta http-equiv="content-security-policy">` per page with a hash of
  every inline script and style it emits. A meta CSP cannot carry `frame-ancestors`.
- Measured with the default `security.csp: true`: 0 script violations, every `style=""` blocked
  (`style-src-attr`: 486 on a race page, 43 on the Not So Stock page).

## Options
1. `script-src 'self' 'unsafe-inline'` as a header only. Simple; inline scripts unconstrained.
2. **Astro's hashed meta CSP, with `style-src-attr 'unsafe-inline'`**, plus a header for what a meta
   can't do. Scripts and `<style>` elements only by hash or same origin.
3. Hashes and no style attributes (move every `style=""` to classes or CSS variables): the strictest, a
   rewrite of every chart.

## Decision
- Option 2. `astro.config.ts`: `default-src 'self'`, `img-src 'self' data: blob:` (exported PNGs, SVG data
  URLs), `font-src`/`connect-src 'self'`, `worker-src 'self' blob:`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`, scripts and styles `'self'` + hashes, `style-src-attr
  'unsafe-inline'`.
- `vercel.json` headers: `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src
  'none'; form-action 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone,
  geolocation, payment, usb, browsing-topics off), `Cross-Origin-Opener-Policy: same-origin`, HSTS 2 years.

## Consequences
- e2e fails on any CSP violation while exporting, searching and opening the 3D pages; CI checks the live
  headers after each deploy.
- An inline script added by hand outside Astro's pipeline is blocked until Astro hashes it: keep scripts
  in `<script>` tags Astro processes or `is:inline` ones it sees at build time.
- Option 3 stays open (ROADMAP): moving chart colours into classes would drop `'unsafe-inline'` for
  attributes.
