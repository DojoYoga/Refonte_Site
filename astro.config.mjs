import { defineConfig } from 'astro/config';

export default defineConfig({
  build: {
    format: 'preserve',
  },
  compressHTML: false,
  devToolbar: {
    enabled: false,
  },
});
