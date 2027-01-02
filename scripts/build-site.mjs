#!/usr/bin/env node
/**
 * Builds the GitHub Pages site (site-build/) and, with --publish, puts it on the `gh-pages` branch, which GitHub Pages
 * serves at https://r-mauricio13.github.io/glubby-fitness/:
 *   - the profile link's page (site/index.html), at the root
 *   - the web app for iPhones (expo export + site/app/), at app/ — see docs/WEB-APP.md
 *
 *   node scripts/build-site.mjs             # build; try it with: python3 scripts/serve-web.py site-build --pages
 *   node scripts/build-site.mjs --no-app    # the profile page only (faster)
 *   node scripts/build-site.mjs --publish   # build and push to gh-pages (replaces what's there)
 *
 * Fills in the public Supabase address and key from .env (public by design, already in the app) and the names of
 * built-in exercises, which the server knows only by id.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => l.split(/=(.*)/s).slice(0, 2)));
const url = env.EXPO_PUBLIC_SUPABASE_URL, key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('.env has no EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

// Same ids as libraryId in src/data/exercises.ts.
const libraryId = name => `lib-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
const src = readFileSync(join(root, 'src/data/exercises.ts'), 'utf8');
const names = [...src.slice(src.indexOf('EXERCISE_LIBRARY'), src.indexOf('libraryId =')).matchAll(/\be\('([^']+)'/g)].map(m => m[1]);
if (names.length < 100) throw new Error(`Found only ${names.length} built-in exercises: has src/data/exercises.ts changed shape?`);
const library = Object.fromEntries(names.map(n => [libraryId(n), n]));

const html = readFileSync(join(root, 'site/index.html'), 'utf8')
  .replace('__SUPABASE_URL__', url).replace('__SUPABASE_KEY__', key).replace('__LIBRARY__', JSON.stringify(library));
const out = join(root, 'site-build');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, '.nojekyll'), '');
console.log(`Built site-build/ (${names.length} built-in exercises).`);

/* ---------- the web app, at app/ (for iPhones; see docs/WEB-APP.md) ---------- */
if (!process.argv.includes('--no-app')) {
  const BASE = '/glubby-fitness/app';
  const appOut = join(out, 'app');
  // --clear: with a warm cache, Metro has left a newly added screen out of the build (session/[id], 2027-01-01).
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear', '--output-dir', appOut], {
    cwd: root, stdio: 'inherit', shell: process.platform === 'win32',
    env: { ...process.env, GLUBBY_WEB_BASE: BASE, EXPO_OFFLINE: '1', CI: '1' },
  });
  // Every screen in src/app must be in the build, or its links open "Unmatched Route".
  const screens = [];
  const walkApp = d => { for (const e of readdirSync(join(root, 'src/app', d), { withFileTypes: true })) e.isDirectory() ? walkApp(join(d, e.name)) : /\.tsx?$/.test(e.name) && screens.push(join(d, e.name).replaceAll('\\', '/')); };
  walkApp('');
  const js = join(appOut, '_expo/static/js/web');
  const entry = readdirSync(js).find(f => /^entry-.*\.js$/.test(f));
  if (!entry) throw new Error('No entry-*.js in the web build: has expo export changed?');
  const routes = readFileSync(join(js, entry), 'utf8');
  const missing = screens.filter(s => !routes.includes(`"./${s}"`));
  if (missing.length) throw new Error(`Screens missing from the web build: ${missing.join(', ')}. Run it again.`);
  for (const f of readdirSync(join(root, 'site/app'))) if (f !== 'boot.js' && f !== 'sw.js') cpSync(join(root, 'site/app', f), join(appOut, f));

  // index.html: home-screen tags, and boot.js in place of the app's own script tags.
  let index = readFileSync(join(appOut, 'index.html'), 'utf8');
  const scripts = [...index.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map(m => m[1]);
  if (scripts.length < 2) throw new Error('Found no app scripts in index.html: has expo export changed?');
  index = index.replace(/<script src="[^"]+" defer><\/script>/g, '');
  const head = [
    '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '<meta name="apple-mobile-web-app-title" content="Glubby" />',
    '<meta name="theme-color" content="#0b0c0e" />',
    `<link rel="manifest" href="${BASE}/manifest.webmanifest" />`,
    `<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png" />`,
    // No flash of white, no rubber-band scrolling of the whole page, no grey box on tap.
    '<style>html,body{background:var(--bg,#0b0c0e);overscroll-behavior:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}</style>',
    // The theme's background from last time (the app saves it), so a light theme doesn't open on a dark page.
    '<script>try{var b=localStorage.getItem("glubby-bg");if(/^#[0-9a-f]{6}$/i.test(b))document.documentElement.style.setProperty("--bg",b)}catch(e){}</script>',
  ].join('\n    ');
  const viewport = /<meta name="viewport"[^>]*>/;
  if (!viewport.test(index)) throw new Error('No viewport tag in index.html: has expo export changed?');
  index = index.replace(viewport, head);
  const boot = readFileSync(join(root, 'site/app/boot.js'), 'utf8').replace('__BASE__', `${BASE}/`).replace('__SCRIPTS__', JSON.stringify(scripts));
  index = index.replace('</body>', `<script>\n${boot}</script>\n</body>`);
  writeFileSync(join(appOut, 'index.html'), index);
  // GitHub Pages answers any unknown address with the site's 404.html: make that the app, so links like app/auth work.
  writeFileSync(join(out, '404.html'), index);

  // sw.js: every file of the app, and a version that changes whenever one of them does.
  const files = [];
  const walk = d => { for (const e of readdirSync(join(appOut, d), { withFileTypes: true })) e.isDirectory() ? walk(join(d, e.name)) : files.push(join(d, e.name).replaceAll('\\', '/')); };
  walk('');
  const hash = createHash('sha256');
  for (const f of files.sort()) hash.update(f).update(readFileSync(join(appOut, f)));
  const sw = readFileSync(join(root, 'site/app/sw.js'), 'utf8')
    .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files.filter(f => f !== 'metadata.json')));
  writeFileSync(join(appOut, 'sw.js'), sw);
  console.log(`Built site-build/app/ (${files.length} files).`);
}

if (process.argv.includes('--publish')) {
  // Publishing replaces the whole site: without the app, iPhones would lose it.
  if (process.argv.includes('--no-app')) throw new Error('--publish replaces the whole site: run it without --no-app');
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();
  const tmp = mkdtempSync(join(tmpdir(), 'glubby-pages-'));
  const git = (...a) => execFileSync('git', a, { cwd: tmp, stdio: 'inherit' });
  cpSync(out, tmp, { recursive: true });
  git('init', '-q', '-b', 'gh-pages');
  git('add', '-A');
  git('commit', '-q', '-m', 'Profile link page and web app');
  git('push', '-q', '-f', remote, 'gh-pages');
  rmSync(tmp, { recursive: true, force: true });
  console.log('Published to gh-pages. GitHub Pages updates in a minute or two.');
}
