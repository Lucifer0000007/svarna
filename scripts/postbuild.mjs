// Writes dist/sw.js: a cache-first worker that precaches every built file, adapted from saboot-clean scripts/sw.mjs.
// Change for this host: the app is served from an S3 REST URL, which has no default document, so the worker precaches
// and answers navigations with ./index.html (never './').
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const OUT = 'dist';
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const files = walk(OUT).map((p) => relative(OUT, p).replace(/\\/g, '/')).filter((p) => p !== 'sw.js' && !p.endsWith('.map'));
const h = createHash('sha256');
for (const f of files) h.update(f + createHash('sha1').update(readFileSync(join(OUT, f))).digest('hex'));
const version = h.digest('hex').slice(0, 12);
const precache = files.map((f) => './' + f);
writeFileSync(join(OUT, 'sw.js'), `// Generated at build time (scripts/postbuild.mjs). Cache-first; navigations get ./index.html.
const V = 'svarna-${version}';
const PRECACHE = ${JSON.stringify(precache)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html', { ignoreVary: true }).then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req)));
});
`);
console.log(`sw.js: ${precache.length} files precached (version ${version})`);
