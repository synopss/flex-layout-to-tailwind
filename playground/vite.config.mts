import { createRequire } from 'node:module';
import { defineConfig } from 'vite';

const { theme } = createRequire(import.meta.url)('../stubs/config.js');

export default defineConfig({
  base: './',
  define: { FLTT_SCREENS: JSON.stringify(theme.screens) },
});
