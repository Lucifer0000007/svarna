import { defineConfig } from 'vite';

// Served from an S3 REST URL (https://<bucket>.s3.<region>.amazonaws.com/index.html): every URL must be relative and the
// app never relies on path rewrites, so routing is hash-based and the worker serves ./index.html for navigations.
export default defineConfig(({ command }) => ({
  base: './',
  define: { __BUILD__: JSON.stringify(command === 'build' ? new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'dev') },
  build: { target: 'es2022', assetsInlineLimit: 0, reportCompressedSize: false },
  server: { port: 5174 },
}));
