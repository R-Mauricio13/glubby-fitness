# Web app (iPhones)

iPhone users run Glubby Fitness in Safari: **https://r-mauricio13.github.io/glubby-fitness/app/**
(why: `docs/DECISIONS.md`, 2026-12-15). Same code as the Android app, built with `expo export --platform web`.
They tap Share → Add to Home Screen to keep it like an app (Home shows a card asking for this in a Safari tab).

## Build, try, publish
```sh
node scripts/build-site.mjs                        # site-build/: profile page at the root, web app at app/
python3 scripts/serve-web.py site-build --pages    # like GitHub Pages: http://127.0.0.1:8765/glubby-fitness/app/
node scripts/build-site.mjs --publish              # push both to gh-pages (ask RJ first: it's live for everyone)
```
Publishing replaces the whole `gh-pages` branch, so it always includes the app (`--no-app` refuses to publish).
Pages updates a minute or two after the push. Phones pick up a new version the next time the app goes out of sight
and comes back (the service worker downloads it in the background; the old version keeps working until then).

## How it works
- `app.config.js` adds `experiments.baseUrl = /glubby-fitness/app` only when `GLUBBY_WEB_BASE` is set (by `build-site.mjs`). Android builds never set it.
- `site/app/boot.js` replaces the app's `<script>` tags in `index.html`. It starts the app only once the page is cross-origin
  isolated (first visit: installs `sw.js`, reloads once), and only in one tab (Web Locks).
- `site/app/sw.js`: adds COOP `same-origin` + COEP `require-corp` to every response (GitHub Pages can't), fetches other sites'
  images (Supabase Storage) in CORS mode so they're allowed, and keeps every file of the app in a cache (current + previous version).
- `404.html` at the site root is the app, so addresses like `app/auth?code=…` and `app/u/<name>` work on a first visit.
- Icons and manifest: `site/app/` (`apple-touch-icon.png` from `assets/icon.png`).
- In the code, `Platform.OS === 'web'` covers: backup import (reads the picked file directly), exports (share sheet on phones, else a download),
  rest-timer beep (Web Audio, unlocked by tapping Start), reminders hidden, links in emails (`appLink` in `auth.ts`), `InstallCard`.

## Testing
- Playwright with Edge (`channel: 'msedge'`, iPhone 13 device) against `serve-web.py site-build --pages`: real OPFS database, service worker, offline.
- Playwright's **WebKit** (`npx playwright install webkit`) is Safari's engine, but its Windows build has no OPFS file handles and no Web Audio.
  To run the app in it, serve a copy whose `worker-*.js` starts with an in-memory stand-in for `createSyncAccessHandle` (data is lost on reload).
  It's also ~15× slower than Edge at messages to the database worker, so don't judge Safari's speed from it.
  Against the live site, wrap `window.Worker` in an init script instead: read the worker's code with a synchronous XHR right away (the app
  revokes its blob URL straight after) and start a new blob worker with the stand-in in front. Windows WebKit keeps site storage outside the
  Playwright profile: clear the origin's storage before each run, or leftovers fail with "bad digest" / "cannot create file".
- Needs a real iPhone: the keyboard over text boxes, safe areas (notch, home bar), Add to Home Screen, the share sheet, the beep (and the
  silent switch, which mutes it), speed.

## Known limits
- Safari may clear a site's data if it isn't opened for about a week; a Home Screen app keeps it. Signed in, the account has a copy.
- The Home Screen app and Safari keep separate data and logins. A password-reset link opens in Safari, so it only works when the reset was
  asked for in Safari. Fix later: a `token_hash` link in the email template (works anywhere), with `verifyOtp` in `auth.tsx`.
- Supabase must allow the web app as a redirect: Authentication → URL Configuration → Redirect URLs →
  `https://r-mauricio13.github.io/glubby-fitness/app/**` (for password resets and Google).
