import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import packageJson from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react()],
  // Relative links, so the built app works from any folder on the site.
  base: './',
  // GitHub Pages serves this folder as it is, at /Cadence/next/.
  build: { outDir: '../next', emptyOutDir: true },
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  test: { include: ['src/**/*.test.ts'] },
});
