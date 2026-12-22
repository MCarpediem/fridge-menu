import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE || '/fridge-menu/',
  server: {
    proxy: {
      '/api': {
        target: process.env.SHIWEI_API_TARGET || 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
  preview: {
    proxy: {
      '/api': {
        target: process.env.SHIWEI_API_TARGET || 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/')) {
            if (id.includes('/dexie')) return 'storage';
            if (id.includes('/zod/')) return 'validation';
            return 'vendor';
          }
        },
      },
    },
  },
});
