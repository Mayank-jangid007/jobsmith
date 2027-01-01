# Tailored resume rules (Mayank, 1 Jan 2027)

His numbering kept exactly; rule 11 was missing in his list.

1. First analyse the JD: role, level, must-have skills, good-to-have skills, responsibilities, eligibility.
2. Headline under my name must be the exact applied role, for example Frontend Developer, Backend Developer, Full Stack Developer Intern, AI Engineer Intern.
3. Professional summary: 2–3 lines, role-focused. Include BCA 2026, top 4–6 JD-matching skills, and strongest project proof. No Total Experience line.
4. Technical Skills ordered JD-first. JD skills come first, in JD wording, naturally, no forced repetition.
5. JD skills must also replace the skills shown in my project sections, so project skill lines match the JD.
6. Only add a skill if it is supported by my project or experience bullets. Never add unsupported or false skills, tools, numbers, dates or facts. List missing JD skills separately instead of inventing them.
7. Project bullets stay verbatim except the skill replacements above and swaps I explicitly name. Example: if JD demands MongoDB, replace PostgreSQL with MongoDB in Skills and in project bullets for that copy only.
8. Change only headline, summary, skills order, and project skill lines. Every other word, date, link, heading and section order stays exactly as the base resume.
9. Section order: Name, Title, Contact, Professional Summary, Technical Skills, Experience, Projects, Certifications & Courses, Education.
10. One column, one A4 page, selectable text, clickable links, real bullets, no tables, columns, icons, images, headers or footers.
12. Before giving the file: extract the PDF text and confirm order matches the page, do a word-by-word diff against the base resume and list every difference, confirm only the allowed lines changed.
13. Final output: tailored resume PDF, list of changes with reason, missing JD requirements, and keyword match estimate.

Implemented in `apps/agent/src/tailor.ts` (agent server) and
`apps/web/lib/paid/tailored-resume.ts` (tracker download):
`analyseJd`, `tailoredSummary`, `orderSkills`, `tailorLines`,
`tailorReport`/`formatTailorReport` (shown in tracker activity on
the "Resume tailored" step). Stored tailored PDFs are
version-gated (v4) so older generations regenerate.
