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
});
