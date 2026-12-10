---
name: handoff
description: Save where the session got to so the next session can continue. Use at the end of a work session, before a long break, or when RJ says he'll continue later or in a new chat.
---

# Handoff

1. Update `docs/HANDOFF.md`: today's date, what shipped or changed this session, the state of the latest build or
   release, what RJ is testing, and a numbered "Next session, start here" list.
2. Tick finished items in `docs/PLAN.md` and add any new work found, in the right phase.
3. Append new decisions to `docs/DECISIONS.md` (date, choice, reason). Update `docs/PRD.md` if the product changed.
4. If you learned something a future session must know (a constraint, a gotcha, a command), add it to `CLAUDE.md`.
5. Run `npx tsc --noEmit` and `npx eslint src`, commit with a clear message, and ask RJ before pushing to `main`
   (a push to main builds an APK).
6. Tell RJ in two or three lines what was saved and the first thing the next session will do.
