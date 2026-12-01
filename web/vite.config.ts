import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Base URL of the API, fixed at build time (VITE_API_URL):
 * - "/api" (default): same origin (Vite proxy in dev, Nginx proxy in Docker).
 * - "https://api-test-nova.datniel.com/api": API on its own domain (needs CORS_ORIGIN in the API).
 */
const apiUrl = (process.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export default defineConfig({
  plugins: [react()],
  define: {
    __API_URL__: JSON.stringify(apiUrl),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
