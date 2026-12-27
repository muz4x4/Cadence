import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import packageJson from './package.json' with { type: 'json' };

const { version } = packageJson;

/** Puts the version beside the app, where copies already open can see that there is a newer one. */
const versionFile: Plugin = {
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version })}\n` });
  },
};

export default defineConfig({
  plugins: [react(), versionFile],
  // Relative links, so the built app works from any folder on the site.
  base: './',
  // The libraries' licences ask for their notices to go wherever the app does.
  build: { license: { fileName: 'licences.txt' } },
  define: { __APP_VERSION__: JSON.stringify(version) },
  test: { include: ['src/**/*.test.ts'] },
});
