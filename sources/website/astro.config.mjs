import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://wow.52okp.com',
  output: 'static',
  outDir: process.env.WOW_PORTAL_BUILD_DIR ?? './dist',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    assets: 'assets',
    inlineStylesheets: 'never',
    concurrency: 8,
  },
  integrations: [vue()],
  vite: { plugins: [tailwindcss()] },
});
