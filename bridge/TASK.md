# Task 16 — Fix resume parsing garbage and links
Reasoning-Effort: high

Read AGENTS.md, EVIDENCE.md first. Stage: Debug/Test.
Bugs found by owner testing 29 Dec 2026:
1. Resume upload summary shows garbage/binary characters. Parser must
   extract clean text only; strip non-printable/binary junk; summary
   must be readable sentences or empty, never garbage.
2. Links field shows all links mixed in one line. Split into separate
   links list, each link its own entry, clickable.
Test with a real PDF resume fixture. Typecheck, tests, build, numbers.
Update EVIDENCE.md debug stage.
