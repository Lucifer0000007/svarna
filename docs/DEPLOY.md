# Deploying

The app is a static site. It is deployed to Vercel with the CLI (the project is not linked to a git remote).

```
npm ci
npx vercel deploy --prod --yes
```

`vercel.json` runs `npm ci` and `npm run build` on Vercel and serves `dist/`. It sets `no-cache` on `index.html`,
`sw.js` and `demo/demo.json`, and long-lived caching on the hashed files in `assets/`.

## What `.vercelignore` keeps out of the upload

`test-data/`, `docs/`, `demo-pictures/`, `tests/`, `scripts/sweep.mjs`, plus build output and local folders
(`dist/`, `node_modules/`, `public/vendor/`, `.cache/`, `.tmp/`, `test-results/`, `playwright-report/`). The photos the
app itself needs are in `public/` and are uploaded.

## Check the live site

```
BASE_URL=https://svarna-saboot.vercel.app npx playwright test tests/app.spec.ts
```

This runs the home, about and card-screen checks against the live URL instead of a local preview.
`tests/live-ext.spec.ts` is separate: it needs third-party photos that are not in the repo (`EXT_DATA=1`).

A phone that opened an older build keeps it cached by the service worker: open the site and reload once after a deploy.
