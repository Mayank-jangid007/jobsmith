# Task — Internshala and Cutshort job sources
Reasoning-Effort: medium
Read AGENTS.md EVIDENCE.md. Easy task only.
Add Internshala and Cutshort as job sources in packages/sources:
fetch public listing pages, parse job title/company/location/link,
dedupe, label source. No login, no captcha bypass; if blocked,
return empty with reason. Wire into refresh worker.
Tests with fixtures, typecheck, build. EVIDENCE entry.
