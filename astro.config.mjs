// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  integrations: [mdx()],
  vite: {
    plugins: [tailwindcss()]
  },
  site: "https://devahschaefers.fyi",
  // Astro 7 defaults to JSX whitespace rules, which drop the spaces between
  // text and inline tags at line breaks. Keep the Astro 6 lossless behavior.
  compressHTML: true,
  // The work index moved onto the home page's second sheet. The old index
  // and lens URLs still resolve through src/pages/experience/index.astro and
  // [category].astro (dark, script-first redirect pages, so no white flash);
  // the write-ups under /experience/<lens>/<slug> are unchanged.
  // Honor an externally assigned port (e.g. tooling that sets PORT) so
  // multiple dev servers can coexist; falls back to Astro's default 4321.
  server: process.env.PORT ? { port: Number(process.env.PORT) } : {},
});
