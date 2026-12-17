import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => ({
  base: process.env.CLIENT_BASE_PATH || '/',
  plugins: [react()],
  publicDir: 'client/public',
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'client/src'),
      '@client': path.resolve(import.meta.dirname, 'client'),
      '@shared': path.resolve(import.meta.dirname, 'shared'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));
