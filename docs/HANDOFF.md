# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2026-12-10
- **v0.1.0 released** on GitHub (offline core app). APK: Releases page → `glubby-fitness-1.0.0-44ce2cc.apk`
  (file says 1.0.0 because app.json still said 1.0.0; now set to 0.1.0).
- RJ is installing it on his phone for the **first real-device test**. Nothing has been verified on Android yet;
  everything was checked in the browser build (screens, SQLite, warm-up/backdown/plate maths).
- Signing secrets are set in the repo; every push to `main` builds a signed APK that updates in place.
- Spec, plan and decisions live in `docs/`. The original Claude Doc spec is now mirrored in `docs/PRD.md`.

## Next session, start here
1. Ask RJ how v0.1.0 ran on his phone (launch, a workout, Profile → Import a backup with his RJ Program backup).
   Fix anything broken first.
2. Then pick from `docs/PLAN.md` → "Phase 1a · still to do" (rest timer, reminders, Excel export, plate calculator
   sheet are the PRD's remaining v1 features), or start phase 1b if RJ prefers accounts first.
3. Phase 1b needs RJ to create a free Supabase project; walk him through it.

## Open questions for RJ
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- See `CLAUDE.md` → Cloud-session constraints (no tags/releases/secrets from Claude, `EXPO_OFFLINE=1`).
- First CI build takes ~18 min; check with `gh api repos/R-Mauricio13/glubby-fitness/commits/<sha>/check-runs`.
