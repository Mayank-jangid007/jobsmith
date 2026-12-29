# Task 18 — Resume parser autofill and skills input fix
Reasoning-Effort: high
Read AGENTS.md EVIDENCE.md. Stage Debug/Test.
Owner split: Codex code fix only; Muse handles Neon/live test.
Bugs: resume upload summary garbage, links mixed one line, skills field
strips commas/spaces concatenating skills, parsed fields not autofilling
cleanly. Fix parser + skills input (comma/space preserved, split on save),
links separate entries, summary clean or empty. Tests typecheck build.
EVIDENCE update.
