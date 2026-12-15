#!/usr/bin/env node
/**
 * Builds the profile link's web page (site/ → site-build/) and, with --publish, puts it on the `gh-pages` branch,
 * which GitHub Pages serves at https://r-mauricio13.github.io/glubby-fitness/.
 *
 *   node scripts/build-site.mjs             # build only; open site-build/index.html?u=<username> to try it
 *   node scripts/build-site.mjs --publish   # build and push to gh-pages
 *
 * Fills in the public Supabase address and key from .env (public by design, already in the app) and the names of
 * built-in exercises, which the server knows only by id.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

if (process.argv.includes('--publish')) {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();
  const tmp = mkdtempSync(join(tmpdir(), 'glubby-pages-'));
  const git = (...a) => execFileSync('git', a, { cwd: tmp, stdio: 'inherit' });
  cpSync(out, tmp, { recursive: true });
  git('init', '-q', '-b', 'gh-pages');
  git('add', '-A');
  git('commit', '-q', '-m', 'Profile link page');
  git('push', '-q', '-f', remote, 'gh-pages');
  rmSync(tmp, { recursive: true, force: true });
  console.log('Published to gh-pages. GitHub Pages updates in a minute or two.');
}
