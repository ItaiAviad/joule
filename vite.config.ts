import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

/** The preview answers Israeli barcodes itself, with the code of `worker/` as it is now: no deploy for a test */
const israeliBarcodes: Plugin = {
  name: 'israeli-barcodes',
  apply: (_, { command, mode }) => command === 'serve' && mode !== 'test',
  config: () => ({ define: { 'import.meta.env.VITE_BARCODE_PROXY_URL': JSON.stringify('/israel') } }),
  configureServer(server) {
    const noCache = { default: { match: async () => undefined, put: async () => undefined } };
    Object.assign(globalThis, { caches: noCache });
    server.middlewares.use('/israel', async (req, res) => {
      const { default: worker } = await server.ssrLoadModule('/worker/src/index.js');
      const answer: Response = await worker.fetch(new Request(`http://localhost${req.url}`), {}, { waitUntil() {} });
      res.writeHead(answer.status, { 'content-type': 'application/json; charset=utf-8' }).end(await answer.text());
    });
  },
};

export default defineConfig({
  plugins: [
    israeliBarcodes,
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // src/offline.ts registers it, on the web only
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Joule — Nutrition & TDEE Tracker',
        short_name: 'Joule',
        description: 'Lightweight, offline-first calorie, macro & adaptive TDEE tracker',
        theme_color: '#161A25',
        background_color: '#161A25',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The OCR runtime (~7 MB) is fetched and cached only when a label is first scanned
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: /\/ocr\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'label-ocr',
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Few file watchers: a full IDE can already use most of the system's limit
  server: { watch: { usePolling: true, interval: 600, ignored: [/\/(android|dist|public|docs|worker|\.claude)(\/|$)/] } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The barcode tests compute for seconds, longer while the build runs beside them
    testTimeout: 30_000,
    // Its module files have no type in their package: Vite reads them, Node does not
    server: { deps: { inline: [/@zxing/] } },
  },
});
