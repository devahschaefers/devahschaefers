// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

import tailwindcss from '@tailwindcss/vite';
import rehypeLegs from './src/lib/rehype-legs.mjs';

// https://astro.build/config
export default defineConfig({
  integrations: [mdx()],
  // Every write-up is cut at its h2s into stations along the footpath.
  markdown: { rehypePlugins: [rehypeLegs] },
  vite: {
    plugins: [tailwindcss()]
  },
  site: "https://devahschaefers.fyi",
  // Honor an externally assigned port (e.g. tooling that sets PORT) so
  // multiple dev servers can coexist; falls back to Astro's default 4321.
  server: process.env.PORT ? { port: Number(process.env.PORT) } : {},
});
