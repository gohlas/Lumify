import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  // Dev proxy target â€” pick up VITE_DEV_FIREFLY_URL from a .env file or the
  // shell environment so no IP is hardcoded in the repo. See .env.example.
  const env = loadEnv(mode, process.cwd(), '')
  const devFireflyUrl =
    process.env.VITE_DEV_FIREFLY_URL ||
    env.VITE_DEV_FIREFLY_URL ||
    'http://localhost:6182'

  const devImmichUrl =
    process.env.VITE_DEV_IMMICH_URL ||
    env.VITE_DEV_IMMICH_URL ||
    'http://localhost:2283'

  return {
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'Lumify',
        short_name: 'Lumify',
        description: 'Personal finance dashboard powered by Firefly III',
        theme_color: '#0b0f1a',
        background_color: '#0b0f1a',
        display: 'standalone',
        orientation: 'portrait-primary',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
        categories: ['finance', 'productivity'],
        shortcuts: [
          {
            name: 'New Transaction',
            short_name: 'Add',
            url: '/?action=new-transaction',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Transactions',
            short_name: 'Transactions',
            url: '/transactions',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }],
          },
        ],
      },
      workbox: {
        skipWaiting: false,
        clientsClaim: false,
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // API calls must NEVER be cached â€” always go direct to the network
        // Caching Firefly III responses causes stale data after rebuilds
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 6192,
    host: true,
    proxy: {
      '/ff': {
        target: devFireflyUrl,
        rewrite: (path) => path.replace(/^\/ff/, ''),
        changeOrigin: true,
      },
      '/immich-api': {
        target: devImmichUrl,
        rewrite: (path) => path.replace(/^\/immich-api/, '/api'),
        changeOrigin: true,
      },
    },
  },
  }
})
