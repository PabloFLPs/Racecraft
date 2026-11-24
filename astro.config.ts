import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';

// Static site: every race and track page is generated at build time from data/ (see docs/architecture.md).
export default defineConfig({
  site: 'https://racecraft.local',
  output: 'static',
  trailingSlash: 'always',
  integrations: [react(), mdx()],
  i18n: {
    locales: ['pt-br', 'en'],
    defaultLocale: 'pt-br',
    routing: { prefixDefaultLocale: false },
  },
  // RACECRAFT_EXPERIMENTS=1 adds the experiment pages (Stock Car, Curvelo relief; ADR 0017). Read at
  // build time only; without it the build is the same as before the experiments existed.
  env: {
    schema: {
      RACECRAFT_EXPERIMENTS: envField.enum({ context: 'server', access: 'public', values: ['0', '1'], default: '0' }),
    },
  },
  vite: { plugins: [tailwindcss()] },
});
