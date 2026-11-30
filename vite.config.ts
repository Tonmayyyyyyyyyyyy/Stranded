import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { offlineBuild } from './scripts/offline-build.ts';

// Relative base so the build works on GitHub Pages or any sub-path.
export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/work/**'] } },
  plugins: [react(), offlineBuild()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
