import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server proxies the FastAPI backend so the frontend can use relative
// paths (/api, /assets) in both dev and production.
export default defineConfig({
  plugins: [react()],
  // Emit bundled JS/CSS under /static so /assets stays free for the backend's painted images
  // (env, policy and avatar PNGs served from the FastAPI /assets mount).
  build: {
    assetsDir: 'static',
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/assets': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
