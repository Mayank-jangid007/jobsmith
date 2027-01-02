# Jobsmith apply-agent rules

These are the operating rules for the Paid auto-apply agent
(`apps/agent`, `packages/answers`, `packages/core/src/official.ts`).
Code and this file must agree. When a rule changes, change both in the
same commit and add a regression test for the failure that caused it.

## 1. What the agent is

- Playwright + headless Chromium fills the official company form.
  One isolated browser context per run; the context closes after the run.
- Deterministic rules run first. Gemini is a field-mapping fallback
  when the rules cannot answer a required field, and a confirmation
  reader when fixed receipt phrases cannot understand the page after
  submit (sections 8-9).
- No screenshot/vision AI for answering fields or reading
  confirmations. Two exceptions (Mayank, 1 Jan 2027): stuck for a
  non-question reason (cookie card, popup, unknown button) sends
  screenshot + page text to Gemini with the stuck prompt (section 8);
  and a field the agent cannot understand sends screenshot + label +
  minimized profile/resume facts to Gemini (field understanding,
  section 8) - Gemini says what the field asks and which fact fills
  it, the value is grounded-checked against the facts in code, and
  a detail missing from profile/resume still asks the user.
  CAPTCHA/login/submit clicks stay forbidden. The emailed security
  code is typed by the user in the tracker field, filled once on the
  same page and submitted; it is never stored or saved as an answer.
- The agent never guesses. Unknown, ambiguous or sensitive input pauses
  the application and asks the user in the tracker.

## 2. Where it may apply

- Only approved official ATS boards: Lever, Greenhouse, Ashby, Workable,
  SmartRecruiters, Recruitee (and direct-ATS links resolved from
  Headcount). HTTPS only, no credentials in the URL, tenant/slug must
  match the stored job.
- Never Naukri/LinkedIn/Internshala/Indeed/Glassdoor, never a login wall,
  never a company-site form that is not a recognized board.
- Posting URLs are normalized to the form URL before opening:
  Lever `/{slug}/{id}` -> `/apply`, Ashby -> `/application`,
  Recruitee -> `/c/new`, Workable -> `/apply`. SmartRecruiters posting
  pages are opened and the agent clicks "I'm interested"/Apply to reach
  the oneclick form; the final form URL is then used for filling,
  submitting and receipt checks.
- Paid entitlement is checked before any browser starts. A duplicate
  (user, job) claim never opens a second run.

## 3. Network rules

- Writes (non-GET) go only to the same board family as the official
  form (an Ashby form may POST to Ashby APIs; it may not POST to Lever
  or any third party), plus captcha-service token fetches.
- Redirects are followed only inside the same board family.
- WebSockets are closed, service workers blocked, extra tabs closed,
  `window.open` disabled.
- Form action must stay on the board origin; off-site actions pause
  for review. Submit never targets another frame/tab.

## 4. Finding the form

- SPA boards render late: poll the real inspection for up to 30s.
  Transient states (no form yet, still loading, submit button not yet
  rendered) keep waiting; a ready form or a real pause stops the poll.
- Pages carry extra forms (search, LinkedIn apply, EEO). Score forms by
  email/resume controls and pick the application form; controls in other
  forms are ignored.
- Ashby-style pages have no `<form>` element: the page itself is the
  form only when it clearly holds an application (email control plus a
  file control or Ashby markers). Email + random controls is not enough.
- Submit button: every visible clickable is a candidate (button,
  input, link, div/span role=button or submit-identity), ranked by
  wording + id/class/data-qa identity + type + form ownership;
  social/search/save/draft excluded. Lever's JS button
  (type=button, btn-submit, outside the form) counts. No candidate
  at preflight does not pause: fields fill first (the button may
  render/enable late) and only a still-missing button after filling
  pauses with the exact reason. (Hevo Lever, 30 Dec 2026: visible
  SUBMIT APPLICATION, blank fields, submit-button pause.)
- Field identity is a semantic scan, not one board's markup: label,
  aria-label/labelledby/describedby, placeholder, name, id, type,
  role, title, data-testid/data-qa, autocomplete and nearby
  heading/question text. A placeholder example value is never the
  question. Gemini is a mapping fallback only: exact option or a
  value grounded in profile/saved facts; invented answers are
  rejected and the field pauses for the user.
- Every run emits a diagnostic "Page check" thread event (title and
  control counts only, never field values) so a pause shows what the
  agent actually saw.

## 5. Pause rules (stop and ask, never push through)

Pause kinds: `question`, `captcha`, `otp`, `login`, `resume`, `review`.

- Visible CAPTCHA challenge only. Invisible reCAPTCHA/hCaptcha/Turnstile
  (sitekey element, 0x0 iframe, hidden response/token field, floating
  badge, "protected by reCAPTCHA" footer, visually hidden captcha text)
  never pauses; it resolves on submit. A widget container/sitekey by
  itself is never a challenge, however sized - only a rendered on-page
  challenge pauses (sized captcha iframe, visible robot
  checkbox/control, visible captcha input, visible challenge text).
  If the board rejects the submit with a CAPTCHA error, that response -
  not the invisible embed - is the captcha pause. (Lever Hevo live,
  30 Dec 2026: empty-form screenshot, CAPTCHA pause before any fill.)
- Hidden captcha response fields (`g-recaptcha-response` etc.) are
  never form questions.
- Login pauses only on a visible password control. A "Sign in" nav
  link, footer text or hidden honeypot on an open form does not pause.
  The pause names the wall - login, signup, or both options - and asks
  the user which one they want. The agent NEVER asks for, receives or
  stores an id/password (AGENTS.md rule 8): credentials go only on the
  official form. A login/signup in the user's browser does not transfer
  to the agent session, so login/captcha pauses are not resumable and
  show no Done-resume/Retry loop; the tracker and the one pause email
  tell the user to login/signup and apply themselves with the official
  link, then remove the entry.
- OTP pauses only on a visible one-time-code control or an explicit
  "enter the code" prompt.
- Unknown required question pauses with the exact question text and
  options. The user's tracker answer is saved and reused; the same
  question is not asked again.
- Whole form first, one ask (Mayank, 30 Dec 2026): analyse/fill the
  entire form before asking anything. Planning unknowns, conditional
  fields that appear after earlier answers, and fill failures are
  collected and asked together in ONE pause - never one by one. Each
  question carries its exact control type: dropdown stays dropdown,
  radio stays radio, checkbox stays checkbox, text stays text.
- Unknown optional fields are left blank and never block submission.
  Unsupported optional controls (date picker, readonly prefill) are
  skipped; unsupported required controls pause for review.
- A field that appears mid-fill shifts control indexes: stop, ask, and
  re-plan the whole form on the next run. Never fill by stale index.
- Embedded/shadow-DOM controls pause only when the shadow root actually
  contains form controls; chat widgets and decorative shadow roots do
  not pause.
- Missing/empty resume pauses as `resume`. A second resume-labelled
  file field reuses the saved resume; an optional cover-letter/extra
  file field is skipped, a required non-resume file pauses.

## 6. Answer rules (profile + saved answers)

- Answers come only from the candidate profile or the user's saved
  answers for the same question. Conflicting values pause; another
  user's answers are never used.
- Label matching is anchored, not substring. Broad matches answer the
  wrong question and are forbidden, for example:
  - "Manager email" / "Emergency contact phone" is not the candidate's
    email/phone.
  - "Years of experience with React" and "Years of relevant
    experience" are not total years of experience.
  - "Are you based in India?" is yes/no, not a location field.
  - "Can you join immediately?" is not the notice-period text.
- Phone-country/country derive from phone/location only when the field
  clearly asks for country/dial code.
- Option matching order: exact, normalized exact, unique token-phrase
  (word boundaries, so "Male" never matches "Female"), then unique
  numeric range for years ("1" -> "0-1 years" only when unambiguous).
  Ambiguous or duplicate options pause.
- Comboboxes (Greenhouse phone-country/location) are click-type-select.
  The picked option must match the answer exactly (normalized) or start
  with it as a phrase. Never fall back to the first option: a wrong
  country/city is worse than a pause.
- Combobox pick order (Task 60, Tailscale Greenhouse): open the menu and
  pick from the UNFILTERED list first - typing first is fragile (a
  search that matches nothing filters the menu to "No options", and a
  click/typing landing before hydration or resume-parse re-render
  leaves no visible options; Phone — Country failed live exactly like
  that, wanted "India+91"). Typed searches are the fallback, then clear
  the search text and re-read the full list once more before failing.
- A plain saved/profile Yes/No is often not the board's option wording
  ("have you used Tailscale before?" offers "Yes, on my personal
  devices." / "I haven't used it, but I'm excited to learn more!" - no
  plain "No"). A UNIQUE semantic option (No -> haven't/never/not-yet
  wording, Yes -> "Yes...") is the same answer and counts as verified
  in pick verification, pre-submit check and read-back. Several
  different "Yes, ..." options is ambiguous - never pick the first;
  the pre-submit question pause asks the user for the exact option.
- Password and captcha fields are never answered by rules or Gemini.
  The emailed security/verification code is answered only by the user
  in the tracker code field (same page, once, never stored).

## 7. Filling rules

- Fields are identified by label, aria-label/labelledby, table-row
  label cell, placeholder, autocomplete, name/id hints, then ancestor
  label. Internal board ids (Zoho Recruit `rec_form_696108...`,
  long digit/uuid names) are never a label or a question: the real
  label wins, unlabelled internal/optional controls are skipped, and
  ancestor-hidden (opacity-0/display-none wrapper) fields are not
  fields. A currency symbol alone (Zoho "₹" salary prefix) and the
  "-None-" placeholder option are never a label/question; the full
  label ("Current Salary") is shown and filled from profile CTC as a
  plain number (5 LPA = 500000). A salutation select (Mr/Mrs/Ms)
  inside the First Name cell is a Title picker, not First Name.
  Board status text ("Loading", please wait, processing) and phone
  dial codes ("(+1)") are never a field label or tracker question,
  alone or combined ("(+1) Loading", Sisco 2 Jan 2027). Conditional
  fields revealed by an earlier answer (Have Passport -> Passport
  Expiry Date) are re-scanned, understood (Gemini mode 2 when
  unclear) and filled from profile facts (passportExpiry) or asked
  clearly by their real name in the same one batch. Gemini has two
  named modes: mode 1 understand-the-form (where to click so the
  form opens/moves on), mode 2 answer-the-question (which profile/
  resume fact fills this field). Tracker screenshots open in an
  in-page overlay - data: URLs do not open in a new tab.
  Board status text ("Loading", please wait, processing) is never
  a field label or tracker question; the text box beside a
  salutation select is First Name. Indian mobile sets the country
  selector to India (+91) before filling (US-flag default made the
  correct number invalid, Zoho Sisco live). Salary boxes always get
  a plain number. Passport status lives in the profile. Gemini API
  status (missing key, 429 quota, model error) is shown in the
  tracker, never swallowed; 429/503 retries the fallback model once.
  Mobile with a separate country-code selector fills the 10-digit
  Indian number, not "+91 ...". Saved dropdown answers match board
  wording (Passport -> "Have Passport") and label variants
  (Passport Status). Unlabelled core
  fields on SPA boards infer from type (file=Resume, email=Email,
  tel=Phone) and only then by position (first text field = Name).
- Radio/checkbox groups are one question with the choice labels as
  options; the group question is the legend/block label.
- Required means `required`, `aria-required`, a trailing `*`/`✱`, a
  required marker in the field block, a `*` in the single-control
  container, or a terms/consent/privacy checkbox statement.
- Before submit, filled values are read back and compared (normalized).
  File fields are exempt (boards clear them after upload); combobox
  values must match the answer, not merely be non-empty. A mismatch on a
  required field pauses as a question for that exact field (saved answer
  reused on retry) instead of submitting bad data; a disabled submit
  pauses for review. A bare review pause never shows an answer box.
- The tracker thread records each step: agent started, form opened,
  page check, resume uploaded, questions filled (n of m), pre-submit
  check (every field + value + source), submitting, submit check
  (final page + confirmation text or no-confirmation), screenshot,
  then submitted/paused/failed/unconfirmed with the exact reason.
  Real errors are shown (emails/URLs redacted), never a generic
  "error loading form".

## 8. Gemini fallback rules

- Only when deterministic rules cannot answer a required field, and
  never for password/OTP/captcha/verification fields.
- Only the facts that field could need are sent (links only for link
  fields, summary only for about/why fields, education only for
  education fields). The whole profile never leaves for one dropdown.
- With options, the returned value must be exactly one option
  (normalized match allowed). Free-text values must be grounded:
  copied from a profile fact or saved answer. Invented text is
  rejected and the field pauses for the user.
- The tracker thread shows "Gemini mapped field" with the field name.
- Stuck recovery (1 Jan 2027): question/captcha/OTP/login ke alawa
  kisi bhi reason se agent atke to screenshot + page text (email/
  phone redacted, profile/resume kabhi nahi) Gemini ko jata hai is
  prompt ke saath: job apply kar raha hai, ye aa raha hai, kaha
  click karu ki hat jaye / solve ho jaye, form khul jaye, submit ho
  jaye. Gemini ek instruction deta hai (click exact visible label /
  scroll / wait / give_up), agent wahi follow karke dobara check
  karta hai, max 2 koshish. Gemini sirf page par sach me visible
  clickable labels me se chun sakta hai; CAPTCHA/verify/OTP/
  password/login/payment/submit click code me forbidden hai -
  submit hamesha deterministic pre-submit check ke baad hi hota hai.
  Tracker me "Stuck check (Gemini)" diagnostic dikhta hai. Wahi
  stuck screenshot tracker me user ko bhi aata hai, neeche likha
  "Gemini solve kar raha hai, agent ko batayega kaha click karna
  hai"; solve ho jaye to uske baad ka screenshot bhi aata hai,
  Gemini ne kya bataya uske saath.
- Field understanding (1 Jan 2027): agent ko field samajh na aaye
  (label garbage/internal ho ya profile answer match na ho) to
  screenshot + label + options + visible label candidates +
  minimized profile/resume facts Gemini ko jate hain. Gemini batata
  hai field kya mang raha hai (name, city, relocate, passport...) aur
  konsi fact value bharegi; agent wahi fill karta hai. Guardrails:
  value kisi fact se exact copy ho (resume/summary line se copied
  naam bhi grounded), options hon to exact option fact se backed
  ho, label original ya visible exact candidate ho - warna reject
  aur sirf wahi detail user se puchte hain jo profile/resume me
  nahi hai. Privacy: email/phone sirf contact field par,
  gender/disability/veteran sirf jab label wahi puche, resume lines
  se email/phone redact, protected field (captcha/OTP/password/
  login) kabhi nahi, per run max 6 calls. Tracker me wahi
  screenshot + "Gemini ne field samjha" diagnostic aata hai.
- Requires `GEMINI_API_KEY` on the Railway worker. Without it the
  fallback is skipped and the field pauses; rules still run.
- Unit questions derive from provided data: a start/notice question
  asked "(in days)"/"in months" converts availability (Immediate = 0,
  "15 days" = 15, "1 month" = 30); experience in months converts
  profile years. The unit suffix is not part of a question's identity
  for saved-answer matching, and a saved "0 days"/"Immediately" fills
  a days box as "0" (Playpower loop, Task 50).
- Board element ids are not CSS-safe (":" / "." in Ashby/Greenhouse
  ids, and Ashby custom-question ids are UUIDs that can start with a
  digit - Playpower Linkedin Profile Link, Task 52): every id locator
  goes through the cssId helper, which builds an attribute selector
  `[id="..."]` matching the id verbatim. Never build a raw "#"+id
  selector - "#1978..." is invalid CSS even with punctuation escaped.
  Applies to fill, file refill and text refill alike.

## 9. Submit and proof rules

- Submit is clicked once, after read-back validation, in the same DOM
  inspection that re-checks captcha/login/OTP and field values.
- "Submitted" requires a visible confirmation line within 30s of the
  click (the submit navigation goes through the route guard's 15s
  fetch, so 10s could expire while a slow confirmation page loads).
  Receipt phrases match inside a line, not only as a whole line:
  Greenhouse `/<company>/jobs/<id>/confirmation` pages carry
  company-written body text ("Thank you for your application!",
  "Your application has successfully been received. We appreciate...",
  "We've received your application—thank you...", emoji-prefixed
  headings, "Thank you for applying to <Company>!"). Landing on a
  `/confirmation` (or thank-you/success) path in the same board family
  after the click is also proof; redirects within the board family
  (e.g. another greenhouse.io host) keep the receipt valid, other
  hosts never do. Generic thank-you text alone is not proof, and
  explicit negation ("Application not submitted.") never matches.
- A receipt already visible before submit fails the run; it is never
  counted as this run's proof.
- Every board words its confirmation differently, so when fixed
  receipt phrases find nothing after the click, Gemini reads the page
  TEXT (never a screenshot) and classifies submitted / not submitted /
  unclear, once early (~6s) and once on the final page. A "submitted"
  verdict counts only with an evidence quote verbatim present in the
  page text; negated evidence, an explicit failure line, or a
  security-code prompt rejects it. Only the board's own page text
  (emails/phones redacted), final path and job title/company are sent
  - never profile, resume or saved answers. No key/error = the
  deterministic result stands. The tracker submit check says when AI
  understood the wording and quotes the board verbatim; a no-proof
  outcome records the AI verdict too (Task 50).
- A post-submit emailed security/verification code prompt (Greenhouse
  spam protection) is an `otp` pause, not a receipt and not generic
  `unconfirmed`: the application is not submitted until the code is
  entered on the board form, each new submit sends a new code, and
  the agent never reads mail or codes. The pause text says exactly
  that so the user can finish verification on the official form.
- Board field validation after the submit click (Task 58): if the
  board does not submit and instead points out a missing/wrong field
  (aria-invalid, native :invalid, or a visible error message tied to
  the control), that is NOT unconfirmed. The agent refills exactly
  those fields - format-fixed from the planned answer only ("₹6-10
  LPA" -> 6 in a numeric box, bare domain -> https:// in a URL box,
  board minimum/maximum, a value the board cleared, resume re-upload)
  - and submits again, at most twice, with a tracker check event
  naming the board's error and the refill. Nothing was submitted, so
  resubmitting cannot duplicate. A field it cannot fix from provided
  data (unknown/new field, blank planned answer, same error after a
  refill) pauses as a question for that exact field with the board's
  wording in the thread; the saved answer drives the retry. Captcha
  errors never refill/resubmit. Error text inside a label must not
  rename the field. When the board says not-submitted but points at no
  readable field (react-select dropdowns), the agent rescans the open
  form for required fields showing empty and asks those exact
  questions - a dropdown question shows as a dropdown with the
  board's own options in the tracker, never a free-text "give the
  agent an instruction" box beside it (Robinhood live, 30 Dec 2026).
  Answers already in profile/resume/saved answers auto-fill and are
  never asked.
- Clicked but no verified receipt = `unconfirmed`, with a diagnostic
  thread event carrying the final path and error/code lines seen.
  Unconfirmed and
  submitted entries are never auto-retried (duplicate-application risk);
  they need manual review. Paused and pre-submit failures may retry.
- A screenshot proof is captured on EVERY outcome: submitted, not
  submitted (captcha/login/otp/question pause), failed and
  unconfirmed, plus while waiting for a tracker answer on the open
  form. Pre-browser stops too (unapproved URL, plan gate, duplicate):
  the link is never visited, so the proof is a locally rendered stop
  card with job, link host and exact reason, labelled as stopping
  before opening anything - never a fake board page, and the tracker
  asks for no answer/instruction on an unapproved link (31 Dec 2026). Full-page, shrunk under the server size cap; a shot that
  cannot be captured is reported as a diagnostic, never silent.
  (Live AiPrise captcha pause, 30 Dec 2026, reached the tracker as
  text + apply link only because shots existed only post-submit.)
  A page that rendered blank (white screen) is reloaded once before
  pausing, and its screenshot proof carries the exact stop reason
  stamped on the blank page - never a plain white image. Same-site
  (registrable domain) writes are allowed so company-site SPAs can
  render their form; third-party writes stay blocked (Task 99).
  The server keeps only the latest screenshot in the thread.
  Delivery is part of proof: the child sends events as stderr lines and
  a screenshot line is ~800k, so the supervisor must buffer pipe chunks
  until a full line arrives - parsing per chunk silently dropped the
  screenshot event itself (AiPrise captcha run again, 30 Dec 2026,
  after the capture fix; the shot existed, the tracker never got it).
- Checks (Task 49): before submit, every field is read back from the
  live form and a "Pre-submit check" tracker event lists each field
  with the value on the form and its source (your profile / your
  saved answer / mapped from your profile / your uploaded resume),
  ✓ verified, ✗ mismatch, ○ optional blank. A required mismatch
  pauses BEFORE submit, nothing is submitted. After the click, a
  "Submit check" event records the final page path and the board's
  confirmation text, or plainly that no confirmation was found.
  Check/diagnostic events must be in the server's ACTIVITY_STEPS
  allowlist - an emitted step the server rejects is invisible proof.
- Every application leaves a tracker entry with its final state and
  reason. Captcha/questionnaire/failure pauses notify the user by
  email with the exact question or reason and the tracker link.

## 10. Tracker rules

- Live states: queued, applying, submitting, applied, paused,
  unconfirmed, failed, with start time, elapsed time and activity
  thread. The tracker auto-refreshes while the agent works.
- Paused/unconfirmed/failed entries can be stopped and removed from
  the tracker (two-step inline confirm, no browser popup) and failed
  or paused entries can retry the agent.
- Captcha stop + monitor (Task 78, 30 Dec 2026; monitor 1 Jan 2027,
  `apps/agent/src/captcha-monitor.ts`, removable module): a visible
  captcha on the filled form is detected and monitored on the SAME
  open session first - one informational screenshot update (not an
  approval request, no reply waited on), then a configurable poll
  window (`CAPTCHA_MONITOR_WAIT_MS`, default 10s;
  `CAPTCHA_MONITOR_ENABLED=0` disables) watching for the challenge to
  self-clear or its token to fill. Cleared = auto-resume and submit
  from the same filled form, no restart/re-upload. Still visible =
  the agent stops: no live stream, no user clicks into the agent
  session. The tracker shows the captcha screenshot big in the notice
  box, says agent stopped / nothing submitted, and offers Open filled
  form (official form + extension/bookmarklet fills the fields there;
  resume download + upload, captcha solve and submit are the user's).
  No Remove this job button in the captcha box (Task 81, Mayank's
  order; fallback stays). Gemini may classify workflow state from
  page TEXT only (never the screenshot, never solving instructions).
  Monitor metrics (waited ms, polls, verification status, Gemini
  state) go to the activity thread. The agent never solves, clicks
  or bypasses a captcha itself; autonomous interaction exists only
  in the sandbox evaluator on Jobsmith's own simulated page
  (`jobsmith-sim-*` ids, about:blank only, real URLs refused).
- Post-submit captcha rejection (Task 57, 30 Dec 2026): an invisible
  captcha can reject the submit itself (Ashby: "There was a problem
  verifying this submission with CAPTCHA..."). That is a definite
  not-submitted: the agent pauses as `captcha` with the board's exact
  error, submit-check proof and screenshot, so the tracker shows the
  Open filled form box - never generic unconfirmed with no button.
  The "protected by reCAPTCHA" footer alone never matches. Old
  unconfirmed entries whose activity thread carries that error also
  show the apply-yourself box (`captchaBlocked` in approval.ts).
- Daily approval cap applies to real Paid users; demo/test accounts
  are exempt so a successful test is never blocked by the cap.

## 11. Regression rule

Every live failure becomes a test before the fix is called done:
offline fixture forms in `apps/agent/test/agent.test.ts` for form
behaviour, `packages/answers/test/answers.test.ts` for answer rules.
No automated test ever targets a real employer. A fix is "verified"
only after tests pass and, for board behaviour, one live run shows the
expected tracker outcome.

## Provided-data rule (Task 40)
- Same answer in different spellings (India+91 / India +91 / India (+91)) is ONE answer: normalization ignores punctuation/plus/spacing everywhere (answers, combobox, mismatch, Gemini).
- Agent must use provided profile/saved data first (name, email, phone+country from +91/location, city/state/country from location, skills, links, education, CTC, availability, work auth, years); Gemini only maps a field to those facts, never invents.
- React-select combobox chosen value is read from single-value element, not cleared input.
- A required field that fails to fill pauses as that exact question, never a generic error; optional failures are skipped.

## Provided-data-first rule (Task 41)
- Claim sends the FULL saved profile; run.ts must pass ALL of it to the agent (resumeText, targetRoles, preferredCities, workMode included). Dropping a provided field and then asking the user for it is a bug.
- Answer order: saved answer / profile field -> derived from location/phone -> extracted from resumeText (current employer, degree, college/university, graduation year, CGPA, projects, current pay only if written) -> Gemini mapping over profile+resumeText -> ask user.
- Ask ONLY what is genuinely not in provided data (e.g. relatives at company, other offers, familiarity). Never invent; no resume match = pause and ask.

## No-stuck rule (Task 42)
- Automate from provided data first: saved answer (user's explicit word,
  wins over profile/resume extraction) -> profile -> derived -> resumeText
  extraction -> Gemini mapping. Ask ONLY a genuinely unknown question.
- Question identity is canonical (employer=company, compensation=salary,
  legend prefixes and required markers ignored): a reworded field must
  reuse the saved answer, never re-ask it. Newest saved value wins.
- Combobox options come only from that control's own listbox
  (aria-controls/aria-owns/container listbox). Scanning the document for
  [role=option] gave Yes/No questions the phone-country dial-code list.
  Closed combobox = no options = free-text question. Tracker/server also
  reject a stale dial-code option list on a non-country question.
- page.goto transient failures (ERR_FAILED/network/timeout) retry up to
  3 times pre-submit; a same-board document GET whose route fetch fails
  loads directly instead of aborting into ERR_FAILED.
- A known answer that fails to fill retries by typing once, then fails
  with the exact field name. It never pauses to re-ask the same question:
  re-asking a known answer is a stuck loop, not a question.

## Task 43 — combobox selection and common fields (29 Dec 2026)
- React-select comboboxes (Phone — Country, skills) are filled by typing
  real keys, never fill(): the controlled input reverts fill() and the
  list never filters. Clear between search terms, search the plain name
  first ("India" matches "India (+91)"), click only a normalized-exact
  visible option, and verify the single/multi-value element holds it.
  Typed-but-unselected text is not a selection and must fail the
  read-back check, never submit.
- Skills multi-select/checkbox groups: pick/check every provided skill
  the board offers; partial picks are fine, zero picks fail exactly.
- Common ATS fields automate from provided data: preferred name,
  candidate location, phone type, field of study, source/how-heard
  (job board), work-authorization and sponsorship yes/no derived from
  the profile authorization country vs the job country, based-in city
  yes/no, on-site willingness, notice Immediate = 0 days option,
  experience in months, CTC expectation variants.
- Voluntary self-ID (gender/race/veteran/disability) picks the decline
  option when offered; a saved answer always wins over decline.
- Consent/privacy/terms checkboxes are agreed; hidden custom
  radio/checkbox inputs are still fields (label-click fallback), or
  required consent silently blocks submit forever.
- Genuinely personal unknowns (relatives, other offers, familiarity)
  still pause and ask once; the saved answer is reused after that.

## Task 44 — combobox value read-back climbs ancestors (30 Dec 2026)
- Real Greenhouse nesting puts the combobox input inside
  .select__input-container and the chosen value in a sibling
  .select__single-value. closest("[class*='select']") stops at the input
  container and reads empty after a correct pick, failing the run with
  "Could not fill required field: Phone — Country" even on the fixed
  build. Selection verification and read-back climb ancestors (max 8)
  until the value element appears, stopping before any ancestor that
  holds a second combobox. Test fixtures must use realistic board
  nesting, not a flattened approximation.
- The worker logs its deployed commit at startup
  (RAILWAY_GIT_COMMIT_SHA) so "pushed but live still fails" can be
  checked against the actual running build.

## Task 45 — dial-code selected value + Railway Gemini env (30 Dec 2026)
- Greenhouse phone-country menu offers "India (+91)" but the selected
  single-value shows only "+91" (or only the name). Selection
  verification and submit read-back accept a non-empty token subset of
  the wanted answer (dial code alone / name alone); exact matches rank
  before subset matches, and typed search text alone never verifies.
- Combobox pick tries click, force click, then mousedown+click on the
  exact option, then Enter only when the highlighted option matches.
  Failure emits a "Combobox check" diagnostic (wanted, visible options,
  selected text) to the tracker thread.
- Railway worker child process must receive GEMINI_API_KEY/GEMINI_MODEL
  (queue secret stays in the supervisor); without it the Gemini
  fallback silently never ran on the server.

## Task 46 — small local agent vs real Greenhouse NICE form (30 Dec 2026)
- Run the agent alone locally (sandbox Chromium + proxy) against one
  real board form, dry-run blocking the final submit POST. It found
  bugs no fixture had: react-select aria-hidden dummy requiredInput
  treated as a field (the real "Phone — Country" failure), emotion
  <style> text as a field label, "Attach" file label skipping the
  resume upload, DOM index shifts filling the previous field, resume
  parsing clearing name/email after fill, positional read-back
  comparing wrong fields, S3 resume-upload POST aborted by the
  network guard, and fills discarded pre-hydration.
- Fixes: skip aria-hidden/requiredInput dummies; label text excludes
  style/script subtrees (including a style element itself); Attach
  file fields resolve to Resume/Cover Letter by id/ancestor; fill by
  fresh inspect + element id, never stale index; resume first +
  verification refill pass; read-back matches by field identity with
  named mismatches; object-storage upload hosts allowed; wait for
  network idle before filling and after upload.
- Answers: "(days)" unit suffix, "Open to hybrid...", and "Relevant
  Skill related to the Job?" resolve from provided profile/saved data.

## Task 47 — ask all unknown questions at once (30 Dec 2026)
- One pause collects EVERY unknown required question on the form.
  Pausing on the first made answering re-queue and restart the whole
  form (resume re-upload included) once per question. Tracker shows
  all questions together; one Save saves every answer and re-queues
  once. Partial batch answers are rejected server-side.
- "Total relevant experience (in Months)" derives from profile years
  (1 year = 12). The unit lives in the original question text because
  label normalization strips the "(in Months)" suffix.
- Polluted saved answers (dial codes saved for Yes/No questions by the
  old buggy dropdown) are ignored on non-country fields.

## Task 53 — worker lease heartbeat, no false "disconnected" (30 Dec 2026)
- A claimed run is disconnected only when its worker stops proving it
  is alive, never because it has run a long time. The supervisor
  reports active run ids on every claim poll and on a 30s lease
  heartbeat (also while draining after SIGTERM); the server renews
  claimedAt/updatedAt for runs that worker claimed. The stale sweep
  needs BOTH lease and last activity older than 2 minutes.
- The old sweep (claimedAt + 300s = the child runtime cap) marked live
  full-length runs "Worker disconnected" and then rejected their real
  outcome as no longer claimed. A stale-marked run now keeps claimedBy
  so the same worker can still post its outcome; user retry/remove
  clears it and closes that window. Never auto-resubmit a stale run.
- Railway: overlapSeconds 0, drainingSeconds 360 (child cap 300s +
  completion retries), restart ON_FAILURE x10, so a redeploy lets the
  old worker finish its in-flight run instead of SIGKILLing it.

## Task 56 — login/signup wall + edge-case catalogue (30 Dec 2026)

User: "koi koi form me pehle wo login ya signup mangle to wo puche
dono me se kya krna hai, fhir id password wala puche; ye sare edge
cases dhayan rakho, ab tak jitni bhi apply ki hai wo sare cases
dhayan me rakhe, ye agent ko sikhado means jha bhi likhte ho."
Implemented: agent classifies the wall (login / signup / both) from
password autocomplete (current- vs new-password), confirm-password
fields and sign-in/create-account text; tracker box (loginNotice) and
the single pause email ask login-or-signup and send the user to the
official form. Id/password is entered only there - never in tracker,
chat or saved answers. Login/captcha pauses lost Done-resume and
Retry (session does not transfer; resume only loops).

Edge cases seen in real runs so far - the agent must keep handling
every one of these, and every new live failure joins this list with a
regression test:
- CAPTCHA visible in agent session but not user's browser (BlueOptima,
  AiPrise, Hevo): pause, apply-yourself link, no resume loop. Invisible
  captcha never pauses; hidden g-recaptcha-response is not a question.
- Login/signup wall before the form (this task): name the wall, ask
  which, credentials only on official form, no resume loop.
- OTP / emailed security code after submit (Greenhouse): otp pause,
  application NOT submitted until code entered on the form; agent
  never reads mail or codes.
- Unknown required questions: collect ALL, ask once in tracker, one
  Save-all & re-queue; never one restart per question. Saved answers
  reused, never re-asked; unit suffixes (in days/months/years) must
  not break saved-answer matching (Playpower start-days, NICE months).
- Provided data first: profile/resume/saved answers answer everything
  they can (notice 0/Immediate, experience years<->months, CTC range
  vs numeric LPA field, skills, links, employer, education); ask only
  genuinely missing/personal (relatives, other offers). Never invent.
- Polluted saved answers (old dropdown bug saved dial codes for Yes/No)
  are ignored on non-country fields; newest saved answer wins;
  reworded questions match canonically (employer=company).
- Comboboxes (react-select): real-key typing, clear before search,
  exact-option click only, never first option; selected value may show
  only dial code (+91); dummy requiredInput is not a field; read-back
  climbs ancestors. Closed combobox options come from its own listbox.
  Pick from the unfiltered menu first, type only as fallback, clear +
  re-read full list before failing (Task 60: Tailscale Phone — Country
  "India+91" no visible options live; plain "No" is not an option on
  used-before questions - unique semantic option counts, ambiguous
  "Yes, ..." options pause as a question, never first-pick).
- Field ids starting with a digit or containing :/. (Ashby UUIDs):
  always [id="..."] attribute selector, never raw #id.
- Resume upload: labels vary (Attach, Resume/CV); second resume field
  reuses saved resume; optional cover-letter file skipped; resume-first
  then verify refill (parsing can clear name/email); object-storage
  upload POSTs allowed by network guard.
- SPA boards with no <form> (Ashby), cross-origin assets/API, hydration
  delay: wait for real controls; network guard allows board-family
  traffic, blocks other writes.
- Closed/removed posting (Lever 404, Playpower removed): no form found
  is a clean pause/fail, never a submit. SmartRecruiters posting page
  needs the I'm-interested click to reach the oneclick form.
- Pre-submit check: every filled field read back from live form with
  source; required mismatch pauses as a question for that exact field
  (dead-button bug: bare review pause must show no answer box).
- Confirmation wording differs per board/company: deterministic
  phrases, /confirmation path, then Gemini reads page TEXT (verbatim
  evidence quote required, negations rejected); 30s receipt wait;
  submit check + screenshot in tracker even when unconfirmed.
- Worker/deploy: lease heartbeat so long live runs are never marked
  disconnected; Railway drain on redeploy; late outcome recovery;
  stale run never auto-resubmits (duplicate risk).
- Tracker: Running now on top, Needs attention, Submitted separate;
  "submitting" is a real run status (step 3 of 4 shows during submit +
  receipt wait, lease/stale/complete all accept it), submitted shows
  step 4 Applied with the confirmation-page screenshot big on the card.
  Worker posts activity events in order and awaits them before
  complete - fire-and-forget let complete overtake the screenshot,
  claimedBy cleared, and the proof shot silently matched no row.
  Oversized screenshots shrink instead of hitting the server size cap.
  checks/diagnostics actually reach tracker (allowlist); max two
  emails per application (first question/captcha/login pause +
  submitted); failed/unconfirmed never email.
- Gemini: only when rules fail, grounded in provided data, never
  password/OTP/captcha, never invents; key must reach worker child.
- Post-submit field validation (Task 58): board points out a
  missing/wrong field after the submit click instead of submitting -
  refill exactly those fields (format-fix from provided data only)
  and resubmit, max twice; unfixable field pauses as a question for
  that exact field, never generic unconfirmed; captcha never
  resubmits.
- True resume-from-question (Task 61, Mayank 30 Dec 2026): agent form
  shuru se NAHI bharta jawab ke baad. Unknown required questions par
  known fields + resume pehle bharte hain, phir agent SAME page/session
  khula rakh ke wait karta hai (tracker par live run par sawal, "Save
  answers" button, re-queue nahi); jawab aate hi sirf wahi field(s)
  bharte hain, resume dobara upload nahi, baki fields dobara nahi.
  Wait bounded 10 minute; lease heartbeat wait ke dauran chalta hai.
  Timeout/session-death par hi purana paused + re-queue fallback.
  Combobox question ke exact board options menu khol ke bheje jate
  hain (plain Yes se exact option nahi chunta).
- Cover letter + missing-data check (Task 61): cover letter file/text
  field present ho (required ya optional) aur saved cover letter na ho
  to submit se pehle same-page poochho (text likho ya skip; required
  par skip nahi). Pre-submit check har required field/file/question
  jo provided nahi ya board UI par verified nahi, exact missing list
  tracker me dikha ke sab ek saath poochhta hai; missing required ke
  saath kabhi submit nahi. File field board UI filename se verify
  hota hai, planned upload ko verified nahi mante; upload register na
  ho to wahi file clear karke dobara upload + re-check, phir bhi na ho
  to pause, submit nahi.
- Not-submitted wording (Task 61): post-submit validation/missing
  fields dikhe to tracker "Not submitted — <field> required" exact
  board wajah ke saath, kabhi generic "submission attempted without
  verified receipt" nahi. Gemini post-submit page text padh ke
  submitted/not_submitted/unclear classify karta hai, evidence quote
  verbatim page par hona chahiye. Sirf true submitted hi Submitted
  section me jata hai screenshot + quote ke saath. Unconfirmed/failed/
  not-submitted entry par instruction box: user instruction deta hai
  (cover letter text samet), save hoti hai, agent usi ke saath retry
  karta hai - CV/cover letter agent khud upload karta hai.
- Website language (Task 63, Mayank 30 Dec 2026): English only.
  Every user-facing string on the website, tracker, dashboard,
  landing page, agent activity/status messages and emails is English.
  No Hindi/Hinglish UI text anywhere; new strings follow this rule.
- Per-job cover letter (Task 64, Mayank 30 Dec 2026): every job gets
  its own cover letter generated from profile + resume + job
  title/company/description, grounded in provided facts only (matched
  skills, summary, headline, education, location, availability),
  nothing invented. Agent uploads generated Cover_Letter.txt itself
  (file field) or fills it (text field). User instruction text
  overrides generation; a previous job's saved cover letter is never
  reused. Too little profile data = generation unavailable, ask the
  user on the same page.
- File upload registration (Task 65, Tailscale live 30 Dec 2026):
  object-storage upload POSTs (S3/GCS/Azure blob) go through the
  browser with route.continue(), never route.fetch - fetch replays
  from Node, the page XHR sees no upload progress, and Greenhouse
  stays on a 0% progress bar with the file input removed even though
  S3 returned 201 ("The file upload did not register in the board UI:
  Resume; Cover Letter"). Greenhouse removes the file input while
  uploading and then shows a filename chip: inspect() reports those
  chips (uploads map) and still-uploading labels; pre-submit verifies
  the chip filename, waits while a progress bar shows, and never
  submits unverified. After setInputFiles the agent polls up to 30s
  for the filename to appear in the board UI.
- Post-submit proof (Task 67, Tailscale live 30 Dec 2026): submit was
  clicked with resume + cover letter filenames verified and 19/19
  fields verified, then 30s of silence - the screenshot showed only
  the form bottom, no error/captcha/security/confirmation, submit
  button below the shot. Proof is now: full-page screenshot (scroll
  top, then bottom, then fullPage, quality shrunk to fit the server
  cap), submit network capture (method, path without query, status,
  sanitized classification only - never request data, tokens, cookies
  or raw bodies; 2xx success body or confirmation redirect = board
  accepted, 4xx = board rejected with its reason, request failure or
  no captured request = click never reached the board), validation /
  captcha / security / alert scan across the whole page and every
  frame (top banners and toasts included), and Gemini analysis with
  page text + alerts + network classification giving an exact reason.
  A definite board rejection is "Not submitted" with the board reason,
  never generic unconfirmed. No screenshot/vision AI: text, DOM and
  network classification only.
- File-field label status (Task 72, Hevo Lever live 30 Dec 2026):
  resume uploaded with filename proof, then the agent paused asking
  the file label itself as a text question ("Resume/CV <filename>
  ATTACH Couldn't auto-read resume ... Analyzing... Success!") and
  every retry looped. Board parse status is not a question: file
  labels strip filename + attach/parse status to a stable field name
  (Resume / Resume/CV / Cover Letter), a file field never becomes a
  text question once a filename is present, and a renamed field with
  the same id+type is the same field. Fill and submit continue.
- Full improvement audit (Task 73, 30 Dec 2026): multi-step wizards
  fill each step and click Next/Continue (stage cap 6, only the final
  submit submits); date/month/week/time/datetime/range, native
  datalist, select-multiple, contenteditable rich text and div
  role=radio/checkbox/switch cards are fillable fields, with provided
  answers normalized to the control format; honeypot/off-page trap
  fields and hidden login/OTP modals never pause or get filled;
  cookie banners are dismissed (Reject first) before filling;
  embedded same-board iframe forms open directly; closed/already-
  applied pages pause with that exact reason; a resume/cover file
  the field's accept list would reject pauses exactly before upload;
  confirmation is also read inside embedded frames.
- Real submit click (Task 74, Hevo Lever live 30 Dec 2026): resume +
  9/11 filled, question answered, pre-submit 10/10, synthetic
  el.click() fired, no submit request captured, form still open,
  Unconfirmed. Synthetic click is untrusted; Lever's JS btn-submit
  handler (invisible captcha execute, then submit) can ignore it.
  The final check tags the submit control and Playwright scrolls to
  it and clicks for real (mouse-centre, then synthetic, only if the
  real click fails). Network capture records the submit REQUEST
  itself (every method: writes to a board application path, GET only
  to a confirmation path), not only its response. If no request, no
  validation and no captcha error arrive, wait for the invisible
  captcha token (up to 15s), then fire form.requestSubmit() once -
  only while nothing was captured, so it cannot duplicate. Still no
  request after that = definite "Not submitted — board received no
  submit request" with exact reason, never generic Unconfirmed.
- Expanded captcha grid (Task 74, Hevo Lever screenshot 30 Dec 2026):
  invisible captcha expands after submit into a visible image grid
  ("Touch each animal swimming", Next). Post-submit checks read the
  expanded challenge itself (visible captcha iframe far taller than
  the checkbox widget, or grid instruction text), not only error
  text: exact "Not submitted — board blocked the submit with
  CAPTCHA", apply yourself, screenshot proof. Never solve a captcha.
- Prefilled official link (Task 76, Mayank 30 Dec 2026): besides the
  live takeover, tracker offers "Open filled form" — official board
  URL with the agent-filled fields in URL parameters where the board
  family is known. Never claim every field is filled: list the fields
  put in the link, warn boards honour different parameters, state the
  resume file cannot travel in a URL and the user uploads it there
  (exact saved resume downloadable owner-only). Live takeover stays
  the fallback.
- Decoy boxes + Apply again + overlays (Task 96, Mayank screenshots
  31 Dec 2026): newsletter/job-alert/search forms ("LATEST JOBS -
  Receive an email every week" + Subscribe) are never the application
  and their email box is never filled, even when it is the only email
  input on the page; footer/header/nav subscribe controls are decoys
  in synthetic body-wide forms too. A hidden (display:none) form is
  not the form on screen. When no application form is visible, follow
  Apply / Apply again / I'm interested / Start application (up to 3
  hops: description -> Apply again -> email+terms gate -> form).
  Apply Now external links (target=_blank, Arbeitnow 31 Dec 2026)
  are followed by navigating the agent's own tab to the href, and
  a JS button's window.open(url) is captured and followed the same
  way - clicking them opened a new tab the one-tab guard closed,
  leaving the agent on the description page pausing "No application
  form was found". Screenshot proof is taken at every stop
  (paused/failed/unconfirmed), of the page the agent stopped on,
  not only the first outcome shot of the run.
  Cookie/consent/newsletter overlays are dismissed at every stage
  (open, SPA poll, after Apply hop, before filling, before Next),
  matching by surrounding cookie/privacy text, not only container
  class/id; Decline/Reject first, then Close, then Accept. Multi-step
  Next/Continue (even type=submit) is never the final submit.
  Every outcome still leaves screenshot proof.

## 12. Rule retrieval and user instructions (1 Jan 2027)

- The Markdown in this file, RULES-upgrade.md, docs/tailored-resume-rules.md
  and the Rules section of AGENTS.md is authoritative. Re-run
  `npm run seed:agent-rules` from the same revision after rule or embedding
  model changes. Only matches present in the deployed files may be used.
- Retrieve up to three sections by cosine similarity for an unanswered
  required field, the current job's user instruction or a post-submit
  confirmation check. Log the file and section in the tracker. Use only
  field metadata, instruction keywords or page-state indicators for search.
  Never embed candidate facts, saved answers, screenshots or credentials.
- Rules are reference material. Examples cannot supply answers, change
  actions or serve as evidence. Use provided data first. If a mapping is
  unsupported, ask the exact unknown questions together on the same page.
  A Gemini receipt needs a real quote from the board and no contrary signal.
- Only the user's own instruction can request Verify, retry or a fresh
  screenshot. A refusal wins. Interpretation can explain a request in the
  tracker but cannot click, retry or suppress required proof. Never solve,
  request, save or fill a CAPTCHA answer, OTP or password. Reject
  challenge answers and grid selections in saved instructions. Direct the
  user to the official form even if a code gate appears after submit.
- No key, no database, missing extension, no matching rows, timeout or
  retrieval failure leaves the existing code rules and prompts in charge.
  The rules database is optional for every application.
