import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const isVitest = Boolean(process.env.VITEST);

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    ...(!isVitest
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg', 'pwa-icon.svg'],
            manifest: {
              name: 'Cadence — AI English Output Coach',
              short_name: 'Cadence',
              description:
                'Output-first English coaching across Listening, Speaking, Thinking, and Writing.',
              theme_color: '#0F5C45',
              background_color: '#F7F7F5',
              display: 'standalone',
              orientation: 'portrait',
              start_url: '/',
              icons: [
                {
                  src: '/pwa-icon.svg',
                  sizes: '512x512',
                  type: 'image/svg+xml',
                  purpose: 'any maskable',
                },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
              runtimeCaching: [],
            },
          }),
        ]
      : []),
  ],
  server: {
    port: 5173,
    host: true,
  },
});
