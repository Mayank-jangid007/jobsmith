# Task 17 — Fix Approve & queue button doing nothing
Reasoning-Effort: high
Read AGENTS.md, EVIDENCE.md. Stage Debug/Test.
Live bug 29 Dec: demo Paid active, 1 job selected, click Approve & queue
does nothing visible, no tracker entry. Also queue API must return clear
error shown in UI (missing profile/resume etc), never silent.
Fix root cause, show success/error message, tracker entry appears.
Test queue API + UI state. Typecheck tests build numbers. EVIDENCE.
