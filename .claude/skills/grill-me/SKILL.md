---
name: grill-me
description: Interview RJ about a feature or design until every decision is made, before building it. Use when he asks to be grilled, asks for a design session, or wants something the PRD doesn't already decide.
---

# Grill me

Goal: reach a shared, written understanding of the feature before any code is written.

1. Read `docs/PRD.md`, `docs/DECISIONS.md` and `docs/PLAN.md` first. Never ask something they already answer,
   and never ask what the code can tell you — look it up instead.
2. Map the decision tree: list the open decisions and which ones depend on others. Ask the foundational ones first
   (data model, where data lives, who can see it), then the ones that hang off them.
3. Ask in rounds of up to four questions with the AskUserQuestion tool. Each question:
   - stands on its own (RJ may only see the question card),
   - offers 2–4 concrete options, your recommendation first and marked "(Recommended)" with one line on why,
   - uses a preview (ASCII mock-up) when the choice is about how something looks.
4. Read answers carefully: a typed answer can change the question. When an answer conflicts with an earlier
   decision or the PRD, say so plainly and ask which wins.
5. Keep going until nothing that affects the build is undecided. Add your own ideas as questions, never as
   assumptions. Park anything that can wait on the PRD's later list.
6. Write it down: update `docs/PRD.md` (the spec), append to `docs/DECISIONS.md` (date, choice, why) and add the
   work to `docs/PLAN.md` as shippable items. Then summarise the decisions in a few lines and ask whether to start.
