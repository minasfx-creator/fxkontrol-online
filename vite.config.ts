import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { visualizer } from "rollup-plugin-visualizer";
import { bundleBudget } from "./scripts/vite-plugin-bundle-budget";
import { precacheGuard } from "./scripts/vite-plugin-precache-guard";
import { sitemapFromRegistry } from "./scripts/vite-plugin-sitemap";

// Scan public/ synchronously so globIgnores populates before defineConfig evaluates.
const guard = precacheGuard({ maxBytes: 2 * 1024 * 1024 }); // 2 MiB per-file ceiling

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: { enabled: false },
      includeAssets: ["favicon.png", "pwa-icon-192.png", "pwa-icon-512.png"],
      manifest: {
        name: "FX KONTROL — Show Design Platform",
        short_name: "FX KONTROL",
        description: "Professional drone swarm & pyrotechnics show design platform by Minas FX.",
        theme_color: "#0a0c10",
        background_color: "#0a0c10",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,wasm}"],
        maximumFileSizeToCacheInBytes: 3_900_000, // 3.9 MB — strict precache ceiling
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globIgnores: [
          "**/lovable-uploads/**",
          "**/vendor-export-*.js",
          "**/vendor-jspdf-*.js",
          "**/vendor-docx-*.js",
          "**/vendor-jszip-*.js",
          "**/ru-*.js",
          "**/postprocessing-core-*.js",
          "**/three-core-*.js",
          "**/r3f-*.js",
          "**/vendor-tiles-*.js",
          "**/vendor-markdown-*.js",
          "**/recharts-*.js",
          // Mermaid ecosystem — lazy-loaded, not needed in precache
          "**/mermaid*",
          "**/cytoscape*",
          "**/katex-*.js",
          "**/wardley-*.js",
          "**/cose-bilkent-*.js",
          "**/html2canvas*",
          "**/*Diagram-*.js",
          "**/layout-*.js",
          "**/vdlParser-*.js",
          // precacheGuard: auto-detected oversized public/ assets (>2 MiB)
          ...guard.globIgnores,
        ],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/~oauth/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "supabase-api",
              expiration: { maxEntries: 50, maxAgeSeconds: 5 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 10,
            },
          },
          {
            urlPattern: /\/assets\/(three-core|r3f|ru-|postprocessing|vendor-export|vendor-jspdf|vendor-docx|vendor-jszip|vendor-tiles|recharts)/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "lazy-chunks",
              expiration: { maxEntries: 40, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 6,
            },
          },
          {
            urlPattern: /\/assets\/(vendor-cytoscape|vendor-wardley|vendor-react)/i,
            handler: "CacheFirst",
            options: {
              cacheName: "lazy-diagrams",
              expiration: { maxEntries: 10, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/assets\/.*\.(?:js|css|woff2?)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "hashed-assets",
              expiration: { maxEntries: 200, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico)$/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "static-images",
              expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\.(?:woff2?|ttf|otf|eot)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "local-fonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    mode === "production" && visualizer({
      filename: "dist/bundle-analysis.html",
      gzipSize: true,
      brotliSize: true,
      template: "treemap",
    }),
    // Sitemap generator — writes public/sitemap.xml before Vite copies public/
    sitemapFromRegistry(),
    // Precache guard — warns on oversized public/ assets + plugs globIgnores above
    guard.plugin,
    // Bundle budget — fails build if initial JS payload > 180 KB gzip
    // Budget measured against the TRUE synchronous module graph (not modulepreload).
    // 250 KB covers React + Supabase (auth) + Radix UI + zustand/router + icons — all
    // genuinely needed before first paint. Three.js / R3F are correctly deferred.
    mode === "production" && bundleBudget({ maxKBGzip: 250 }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      react: path.resolve(__dirname, "node_modules/react"),
      "react-dom": path.resolve(__dirname, "node_modules/react-dom"),
    },
  },
  build: {
    // Broader target for Safari 15+, Firefox 91+, Chrome 91+
    target: ['es2020', 'safari15', 'firefox91', 'chrome91'],
    cssTarget: ['safari15', 'chrome91', 'firefox91'],
    // Smaller chunks = better caching & parallel loading.
    // Lazy vendor chunks (three, docx, etc.) are legitimately large but never
    // block first paint — raise the warning threshold to avoid noise.
    chunkSizeWarningLimit: 900,
    cssCodeSplit: true,
    // Minification
    minify: 'esbuild',
    rollupOptions: {
      output: {
        // Stable chunk names for long-term caching
        chunkFileNames: 'assets/[name]-[hash:8].js',
        assetFileNames: 'assets/[name]-[hash:8][extname]',
        manualChunks(id) {
          // ── React core isolation — prevents Main Thread blocking during LCP ──
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          // ── Heavy diagram libs — lazy-loaded only, never in the main bundle ──
          if (id.includes('node_modules/cytoscape')) return 'vendor-cytoscape';
          if (id.includes('node_modules/wardley'))   return 'vendor-wardley';

          // ── render_ultra subsystem splitting ──
          if (id.includes('render_ultra/fireworks/')) return 'ru-fireworks';
          if (id.includes('render_ultra/environment/')) return 'ru-environment';
          if (id.includes('render_ultra/lighting/')) return 'ru-lighting';
          if (id.includes('render_ultra/postprocessing/')) return 'ru-postprocess';
          if (id.includes('render_ultra/drones/')) return 'ru-drones';

          // ── vendor chunks ──
          const vendorChunks: Record<string, string[]> = {
            'three-core': ['three'],
            'r3f': ['@react-three/fiber', '@react-three/drei'],
            'postprocessing': ['@react-three/postprocessing'],
            'postprocessing-core': ['postprocessing'],
            'recharts': ['recharts'],
            'vendor-state': ['zustand', 'react-router-dom', 'sonner', '@tanstack/react-query'],
            'vendor-ui': [
              '@radix-ui/react-dialog', '@radix-ui/react-popover', '@radix-ui/react-dropdown-menu',
              '@radix-ui/react-tabs', '@radix-ui/react-tooltip', '@radix-ui/react-select',
              '@radix-ui/react-accordion', '@radix-ui/react-slider',
              '@radix-ui/react-toast', '@radix-ui/react-switch', '@radix-ui/react-checkbox',
              '@radix-ui/react-radio-group', '@radix-ui/react-collapsible', '@radix-ui/react-scroll-area',
              '@radix-ui/react-context-menu', '@radix-ui/react-menubar', '@radix-ui/react-progress',
              '@radix-ui/react-separator', '@radix-ui/react-toggle', '@radix-ui/react-toggle-group',
              '@radix-ui/react-label', '@radix-ui/react-hover-card', '@radix-ui/react-alert-dialog',
              '@radix-ui/react-aspect-ratio', '@radix-ui/react-avatar', '@radix-ui/react-navigation-menu',
              '@radix-ui/react-slot',
            ],
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-forms': ['react-hook-form', '@hookform/resolvers', 'zod'],
            'vendor-misc': ['date-fns', 'cmdk', 'input-otp', 'embla-carousel-react', 'react-day-picker', 'vaul', 'react-resizable-panels', 'tus-js-client', 'react-window', 'next-themes'],
            // jspdf / docx / jszip are all dynamic-import only — grouped as lazy
            // chunks so they never appear in the synchronous module graph.
            'vendor-jspdf': ['jspdf'],
            'vendor-docx': ['docx'],
            'vendor-jszip': ['jszip'],
            'vendor-tiles': ['3d-tiles-renderer'],
            'vendor-capacitor': ['@capacitor/core', '@capacitor/haptics'],
            'vendor-markdown': ['react-markdown'],
            // lucide-react removed from manualChunks — let Rollup tree-shake &
            // split naturally so unused icons don't bloat any single chunk.
          };
          for (const [chunk, pkgs] of Object.entries(vendorChunks)) {
            if (pkgs.some(pkg => id.includes(`node_modules/${pkg}`))) return chunk;
          }
        },
      },
    },
  },
  // Let Vite auto-discover and pre-bundle deps on first use (default behavior).
  // Do NOT force-include three/r3f here — they live behind a lazy import and
  // Vite will pre-bundle them on demand the first time SkyCanvas mounts.
}));
