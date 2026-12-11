// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

// Pages are static (fast, cached on Vercel's CDN).
// Only /api/* routes run as serverless functions (they set `prerender = false`).
export default defineConfig({
  site: 'https://example.com', // TODO: replace with the real domain
  adapter: vercel(),
  vite: { plugins: [tailwindcss()] },
});
