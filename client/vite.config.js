import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Vite builds and serves the SPA; the same file configures Vitest (jsdom for components). */
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
  },
});
