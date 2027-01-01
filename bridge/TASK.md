# Task — Agent rules RAG (pgvector on Neon), code-rules fallback
Reasoning-Effort: high
Read AGENTS.md, EVIDENCE.md, apps/agent/RULES.md,
apps/agent/RULES-upgrade.md, docs/tailored-resume-rules.md first.

Mayank order (1 Jan 2027): sare rules RAG me karo. Shift ALL agent
rules to RAG so the agent retrieves the right rule for the situation
on the form, instead of only fixed code paths.

Build:
1. Neon pgvector: migration SQL (CREATE EXTENSION IF NOT EXISTS
   vector; agent_rule table: id, source file, section, text,
   embedding vector, updated_at) following existing migration
   pattern + self-heal where routes already do that. No secret in
   repo; DATABASE_URL / GEMINI_API_KEY env names only.
2. Seed: idempotent script/module that chunks every rule from
   apps/agent/RULES.md, apps/agent/RULES-upgrade.md,
   docs/tailored-resume-rules.md and AGENTS.md agent rules into
   agent_rule with embeddings (Gemini embedding API, free tier;
   model name from env with a sane default). Re-running updates
   changed chunks only, never duplicates.
3. Retrieve: query embedding + pgvector cosine search, top-k rules
   for a situation string (field label/type/options, page state,
   user instruction). Wire retrieved rules into the existing Gemini
   decision points only: unknown-field mapping prompt, user
   instruction interpretation, post-submit confirmation reading.
   Tracker thread shows which rule sections were retrieved.
4. Fallback is mandatory: no DATABASE_URL, no GEMINI_API_KEY,
   pgvector missing, empty table, or any RAG error = today's code
   rules run exactly as now, run never fails because of RAG.
   Hard guardrails stay in code and retrieved rules can never
   override them: captcha/OTP/password never solved/asked/stored,
   never invent answers, verify clicked only on user word,
   screenshot/retry exactly as user instructs, provided-data-first,
   unknown question = ask user same page, submit proof required.
5. Rules stay in the .md files as source of truth; code + rules +
   seed stay in sync in the same commit (AGENTS.md rule 7).

Tests: chunking covers all rule files, retrieval ranking with a
mock store, fallback paths (no env / error / empty) keep current
behaviour, guardrail rules cannot be overridden by retrieved text.
Typecheck, full tests, build. EVIDENCE.md entry (date, prompt,
model, reasoning, result, what was wrong/fixed). One commit,
product-named message. Report in bridge/RESULT.md: what was built,
test counts, and exactly which env/migration/seed steps remain for
the live Neon/Railway setup - never claim live until verified.
