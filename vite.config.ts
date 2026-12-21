import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// js-clipper (Teil der Texterkennung) ist nicht als UTF-8 gespeichert – als Latin-1 einlesen
const latin1Clipper: Plugin = {
  name: 'latin1-clipper',
  enforce: 'pre',
  load(id) {
    if (id.includes('js-clipper') && id.endsWith('clipper.js')) return readFileSync(id, 'latin1')
  },
}
import { VitePWA } from 'vite-plugin-pwa'

// Veröffentlicht unter https://mikafaehling2-svg.github.io/pokemon-sammlung/
export default defineConfig({
  base: '/pokemon-sammlung/',
  // nur das WebAssembly-Backend von ONNX Runtime (kleiner, ohne WebGPU)
  resolve: { alias: [{ find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' }] },
  plugins: [
    latin1Clipper,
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
        // Texterkennung (groß) nicht vorab laden, sondern erst beim ersten Scan
        globIgnores: ['ocr/**', 'assets/build-*.js', 'assets/*.wasm', 'assets/ort*.js'],
        navigateFallbackDenylist: [/\/data\//, /datenschutz\.html$/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'katalog' },
          },
          {
            // Texterkennung (~30 MB) nur einmal laden
            urlPattern: ({ url }) => url.pathname.includes('/ocr/') || /\/assets\/(build-|ort)/.test(url.pathname) || url.pathname.endsWith('.wasm'),
            handler: 'CacheFirst',
            options: { cacheName: 'texterkennung', expiration: { maxEntries: 10 } },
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
