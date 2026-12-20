import { defineConfig } from 'vite';

// Every URL is relative (base './') and the app never relies on path rewrites, so it can be served from any static
// host or sub-path. Routing is hash-based and the service worker answers navigations with ./index.html.
export default defineConfig(({ command }) => ({
  base: './',
  define: { __BUILD__: JSON.stringify(command === 'build' ? new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'dev') },
  build: { target: 'es2022', assetsInlineLimit: 0, reportCompressedSize: false },
  server: { port: 5174 },
}));
