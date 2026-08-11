import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
    // The Task 13 backend (server/) has its own vitest config, in-memory DB,
    // and node test environment -- keep it out of the frontend jsdom run.
    exclude: ['**/node_modules/**', 'server/**', 'e2e/**'],
  },
});
