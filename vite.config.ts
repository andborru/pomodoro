/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Focusly – fokus & pomodoro',
        short_name: 'Focusly',
        description: 'Pomodoro-timer med oppgaveliste, atmosfære og statistikk over arbeidstiden din.',
        lang: 'nb',
        start_url: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,png}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/backgrounds\/.*\.svg$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'focusly-backgrounds',
              expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    watch: {
      // Nettverksstasjoner (WebDAV-/SMB-andeler, f.eks. T:) støtter ikke fs.watch –
      // da krasjer Vite ved oppstart. Polling virker overalt, til litt høyere kost.
      usePolling: true,
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Skill tunge avhengigheter (recharts + d3) i egen chunk som lastes
        // kun når statistikk-siden vises.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](recharts|d3-|victory-vendor|react-smooth|recompose)[\\/]/.test(id)) return 'charts';
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
