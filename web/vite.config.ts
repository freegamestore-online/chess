import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2,wasm,json}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: '/index.html',
      },
      manifest: {
        name: 'Chess',
        short_name: 'Chess',
        description: 'Chess — free forever',
        start_url: '/',
        display: 'standalone', orientation: 'any',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  server: { host: true },
  test: {
    setupFiles: "./src/test/setup.ts",
    environment: 'jsdom',
    css: true,
    // Generous, so that a busy machine is slow rather than red
    testTimeout: 30_000,
  },
})
