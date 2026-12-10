# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2026-12-10, 11:05 (Toronto)

### This session (2026-12-09 → 12-10)
- Ran the grilling session that turned the RJ Program web tracker into this app; decisions in `docs/DECISIONS.md`,
  spec in `docs/PRD.md`, phases in `docs/PLAN.md`.
- Built phase 1a, the offline core app (see PLAN for the full list), checked in the browser build only.
- Renamed Chaddify → **Glubby Fitness** (package `app.glubbyfitness`).
- Set up the repo `R-Mauricio13/glubby-fitness`, the signed APK workflow and RJ's signing secrets.
- **Released v0.1.0** (RJ published the GitHub release; the workflow attached the APK):
  `https://github.com/R-Mauricio13/glubby-fitness/releases/tag/v0.1.0` →
  `glubby-fitness-1.0.0-44ce2cc.apk` (49 MB; "1.0.0" in the file name was the old app.json version).
- Added this handoff kit: `CLAUDE.md`, `docs/`, skills `grill-me` and `handoff`, `scripts/serve-web.py`.
- `expo.version` is now 0.1.0; docs-only pushes no longer build an APK.

### Latest build
- Commit `8c82952` (handoff kit + version bump) was building when this was written (started 10:52, ~18 min):
  https://github.com/R-Mauricio13/glubby-fitness/actions/runs/48585521279 . It's not attached to any release;
  it only checks that `main` still builds. Check it with
  `gh api repos/R-Mauricio13/glubby-fitness/commits/8c82952/check-runs`.

### What RJ is testing
- Installing v0.1.0 on his Android phone: the **first real-device run**. Nothing has been verified on Android yet.
  Ask him about: launch, Home cards, building a program, logging a workout (warm-ups, backdown, plates),
  Profile → Import a backup with his RJ Program backup (from the web app: Plan → Backup → Download), themes.

## Next session, start here
1. Confirm build `8c82952` passed (command above). If it failed, fix that first.
2. Ask RJ how v0.1.0 ran on his phone and fix whatever broke. Crashes and import problems come before new features.
3. Pick the next work with RJ from `docs/PLAN.md` → "Phase 1a · still to do":
   rest timer, reminders, Excel export and the plate calculator sheet finish the PRD's v1 feature list;
   or start phase 1b (accounts and sync) if he wants friends on it sooner.
4. Phase 1b needs RJ to create a free Supabase project first; walk him through it step by step.
5. When RJ wants a new APK for testers: push to `main`, then he publishes a release `v0.1.x` (bump `expo.version`).

## Open questions for RJ
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- See `CLAUDE.md` → Cloud-session constraints: Claude can't push tags, create releases or set secrets.
- A fresh clone has no `node_modules`: run `npm ci` before `tsc`/`eslint` (the tsconfig extends `expo/tsconfig.base`).
- The old Claude Doc spec is no longer updated; `docs/PRD.md` is the source of truth.
