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
  // The work index moved onto the home page's second sheet. The old index
  // and lens URLs still resolve (static output writes a meta-refresh page
  // for each); the write-ups under /experience/<lens>/<slug> are unchanged.
  redirects: {
    '/experience': '/#work',
    '/experience/ml': '/for/ml#work',
    '/experience/swe': '/for/swe#work',
    '/experience/agents': '/for/agents#work',
    '/experience/data': '/for/data#work',
  },
  // Honor an externally assigned port (e.g. tooling that sets PORT) so
  // multiple dev servers can coexist; falls back to Astro's default 4321.
  server: process.env.PORT ? { port: Number(process.env.PORT) } : {},
});
