import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { resolve } from 'node:path';

const dataRoot = process.env.DATA_ROOT ?? '.';

export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:8787',
  trailingSlash: 'never',
  compressHTML: true,
  integrations: [sitemap()],
  publicDir: resolve(dataRoot, 'public'),
});
