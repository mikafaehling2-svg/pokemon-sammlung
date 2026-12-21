import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Veröffentlicht unter https://mikafaehling2-svg.github.io/pokemon-sammlung/
export default defineConfig({
  base: '/pokemon-sammlung/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Pokémon-Sammlung',
        short_name: 'Sammlung',
        description: 'Pokémon-Karten erfassen, Preise verfolgen, Wunschliste führen',
        lang: 'de',
        theme_color: '#0b0d17',
        background_color: '#0b0d17',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/\/data\//, /datenschutz\.html$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'katalog' },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'assets.tcgdex.net' || url.hostname === 'images.pokemontcg.io',
            handler: 'CacheFirst',
            options: {
              cacheName: 'kartenbilder',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'api.tcgdex.net',
            handler: 'NetworkFirst',
            options: { cacheName: 'kartendetails', expiration: { maxEntries: 500 } },
          },
        ],
      },
    }),
  ],
})
