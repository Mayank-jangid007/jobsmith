# Task 1 — Planning and scaffolding (high reasoning)
Reasoning-Effort: high

You are working in the Jobsmith repository. Read README.md, AGENTS.md and
EVIDENCE.md first and follow AGENTS.md exactly.

Stage: Plan + Build (scaffolding).
Model/reasoning for this task: high reasoning, because architecture decisions
here affect every later stage.

Do only this task:

1. Validate the plan in README.md against AGENTS.md. If they conflict,
   list the conflict in docs/PLAN.md and follow AGENTS.md.
2. Write docs/PLAN.md with:
   - the eight lifecycle stages (Understand, Plan, Build, Test, Debug,
     Refactor, Deploy, Automate) and what will be done in each;
   - the build order: worker, website, agent, load test, deploy;
   - the module contracts: ResumeProvider, AnswerProvider, SourceConnector,
     PlanGate, ApplyEngine — inputs, outputs, and what each must never do;
   - the data model: jobs, users, profiles, applications, company slugs;
   - risks and how each is handled (unknown screening question, CAPTCHA/OTP,
     duplicate applications, source terms, free-tier limits).
3. Scaffold the folder structure from AGENTS.md with a short README.md in
   each app/package folder saying what belongs there. No application code yet.
4. Add a root package.json with workspaces for apps/* and packages/* and
   scripts: typecheck, test, lint (placeholders that exit 0 are not allowed;
   wire them to real tools only if you also add the config, otherwise leave
   the script out and note it in docs/PLAN.md).
5. Update EVIDENCE.md Stage 2 (Plan) with this task, the model/reasoning
   level, what you produced, and how it was verified.

Rules:
- Small, focused changes only. Do not write application code in this task.
- No secrets, no API keys, no personal data in the repo.
- Do not push. Leave changes in the working tree for review.
- When done, print a short summary: files created, decisions made, anything
  unclear.

Retry note: previous run was read-only and created no files. Write access is now enabled; do the full task.

Retry 2: approval policy fixed in bridge script. Create the files now.

Retry 3: sandbox_mode config override added. Create the files now.

Retry 4: root cause found - codex exec is read-only by default and user config/trust can force it back. Bridge now uses --ignore-user-config --sandbox workspace-write.
