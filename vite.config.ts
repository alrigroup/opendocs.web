/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

// Single-bundle output required by ARWE: main.arhtml + main.js + main.css.
export default defineConfig({
  base: '/',
  plugins: [react(), vue(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/arapi/opendocs': 'http://127.0.0.1:9680',
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    cssCodeSplit: false,
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'main.js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) return 'main.css';
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
});
