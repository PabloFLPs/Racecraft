import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// Static site: every race and track page is generated at build time from data/ (see docs/architecture.md).
export default defineConfig({
  site: 'https://racecraft-page.vercel.app',
  output: 'static',
  trailingSlash: 'always',
  integrations: [react(), mdx()],
  i18n: {
    locales: ['pt-br', 'en'],
    defaultLocale: 'pt-br',
    routing: { prefixDefaultLocale: false },
  },
  vite: { plugins: [tailwindcss()] },
  // Content Security Policy as a <meta> per page (ADR 0021): Astro hashes every inline script and <style>
  // it emits, so script-src and style-src stay 'self' + hashes. Server-rendered style="" attributes (chart
  // colours, widths) need style-src-attr 'unsafe-inline'; frame-ancestors can't live in a meta tag and is
  // sent as a header (vercel.json) with the other security headers.
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
});
