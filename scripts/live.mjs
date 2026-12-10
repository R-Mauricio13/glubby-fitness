#!/usr/bin/env node
// Live testing on a real phone with Expo Go: no APK build.
//
// Runs the Expo dev server on this computer and, every few seconds, pulls new commits from GitHub
// for the branch you're on. Metro sees the changed files and the phone reloads by itself (Fast Refresh).
// So when Claude pushes a fix to the branch, it shows up on the phone in about 10-20 seconds.
//
// Usage (from the repo folder):
//   node scripts/live.mjs                 # same Wi-Fi as the phone
//   node scripts/live.mjs --tunnel        # phone on mobile data / a different network
//   node scripts/live.mjs --branch live   # switch to a branch first, then follow it
//   node scripts/live.mjs --no-pull       # just the dev server, no auto-pull
// Any other flags are passed to `expo start` (e.g. --clear).
//
// Stop with Ctrl+C. See docs/LIVE-TESTING.md.

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const POLL_MS = 8000;
const isWin = process.platform === 'win32';
const root = join(import.meta.dirname, '..');

const args = process.argv.slice(2);
let branch = null;
let pull = true;
const expoArgs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--branch') branch = args[++i];
  else if (args[i] === '--no-pull') pull = false;
  else expoArgs.push(args[i]);
}

const log = (msg) => console.log(`\x1b[36m[live]\x1b[0m ${msg}`);
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (...a) => {
  try {
    return git(...a);
  } catch (e) {
    return { error: (e.stderr || e.message || '').toString().trim() };
  }
};

// ---------- dependencies ----------
const lockFile = join(root, 'package-lock.json');
const stampFile = join(root, 'node_modules', '.live-lock-hash');
const lockHash = () => createHash('sha1').update(readFileSync(lockFile)).digest('hex');
// Metro reads these only at startup (e.g. turning on React Compiler), so a change needs a restart.
const configHash = () => {
  const h = createHash('sha1');
  for (const f of ['app.json', 'babel.config.js', 'metro.config.js', '.env']) if (existsSync(join(root, f))) h.update(readFileSync(join(root, f)));
  return h.digest('hex');
};

function ensureDeps() {
  const want = lockHash();
  const have = existsSync(stampFile) ? readFileSync(stampFile, 'utf8') : '';
  if (existsSync(join(root, 'node_modules')) && have === want) return;
  log('Installing dependencies (npm ci). This takes a minute or two the first time...');
  execFileSync(isWin ? 'npm.cmd' : 'npm', ['ci'], { cwd: root, stdio: 'inherit', shell: isWin });
  writeFileSync(stampFile, want);
}

// ---------- git ----------
function currentBranch() {
  return git('rev-parse', '--abbrev-ref', 'HEAD');
}

function isClean() {
  return git('status', '--porcelain', '--untracked-files=no') === '';
}

let warnedDirty = false;
let warnedDiverged = false;

// Returns true when new commits were pulled.
function pullOnce(b) {
  const f = tryGit('fetch', '--quiet', 'origin', b);
  if (typeof f === 'object') {
    log(`Couldn't reach GitHub (${f.error.split('\n')[0]}). Will keep trying.`);
    return false;
  }
  const local = git('rev-parse', 'HEAD');
  const remote = git('rev-parse', `origin/${b}`);
  if (local === remote) return false;
  if (git('merge-base', local, remote) === remote) return false; // we're ahead: nothing to pull
  if (!isClean()) {
    if (!warnedDirty) log('New commits on GitHub, but you have local edits. Commit or stash them to keep auto-pulling.');
    warnedDirty = true;
    return false;
  }
  warnedDirty = false;
  const m = tryGit('merge', '--ff-only', '--quiet', `origin/${b}`);
  if (typeof m === 'object') {
    if (!warnedDiverged) log(`Can't fast-forward ${b}: your local branch and GitHub's have different commits. Fix with: git reset --hard origin/${b}`);
    warnedDiverged = true;
    return false;
  }
  warnedDiverged = false;
  const subjects = git('log', '--format=  • %s', `${local}..${remote}`);
  log(`Pulled new changes:\n${subjects}`);
  return true;
}

// ---------- expo ----------
let expo = null;
function startExpo(more = []) {
  const a = ['start', '--go', ...expoArgs, ...more.filter(x => !expoArgs.includes(x))];
  log(`Starting: expo ${a.join(' ')}`);
  log('On the phone: open Expo Go and scan the QR code below.');
  // Run Expo's CLI with Node directly (not through npx) so stop signals reach it on every OS.
  expo = spawn(process.execPath, [join(root, 'node_modules', 'expo', 'bin', 'cli'), ...a], { cwd: root, stdio: 'inherit' });
  expo.on('exit', (code, signal) => {
    if (restarting) return;
    log(`Dev server stopped (${signal ?? code}).`);
    process.exit(code ?? 0);
  });
}

let restarting = false;
async function restartExpo(more = []) {
  restarting = true;
  const old = expo;
  await new Promise((resolve) => {
    const force = setTimeout(() => old.kill('SIGKILL'), 8000);
    old.once('exit', () => { clearTimeout(force); resolve(); });
    old.kill('SIGTERM');
  });
  restarting = false;
  ensureDeps();
  startExpo(more);
}

// ---------- main ----------
if (pull) {
  if (branch && branch !== currentBranch()) {
    git('fetch', '--quiet', 'origin', branch);
    if (!isClean()) {
      log(`You have local edits; commit or stash them before switching to ${branch}.`);
      process.exit(1);
    }
    const exists = typeof tryGit('rev-parse', '--verify', '--quiet', `refs/heads/${branch}`) === 'string';
    if (exists) git('checkout', '--quiet', branch);
    else git('checkout', '--quiet', '-b', branch, '--track', `origin/${branch}`);
    log(`Switched to ${branch}.`);
  }
  branch = currentBranch();
  pullOnce(branch);
}

ensureDeps();
startExpo();

if (pull) {
  log(`Following origin/${branch}: new commits are pulled every ${POLL_MS / 1000}s.`);
  let busy = false;
  setInterval(async () => {
    if (busy || restarting) return;
    busy = true;
    try {
      const before = existsSync(stampFile) ? readFileSync(stampFile, 'utf8') : '';
      const configBefore = configHash();
      if (pullOnce(branch)) {
        if (lockHash() !== before) {
          log('Dependencies changed: reinstalling and restarting the dev server...');
          await restartExpo();
        } else if (configHash() !== configBefore) {
          log('App config changed: restarting the dev server with a clean cache...');
          await restartExpo(['--clear']);
        }
      }
    } catch (e) {
      log(`Auto-pull error: ${e.message}`);
    } finally {
      busy = false;
    }
  }, POLL_MS);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    expo?.kill(sig);
    process.exit(0);
  });
}
