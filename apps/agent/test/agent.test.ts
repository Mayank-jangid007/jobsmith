import assert from "node:assert/strict"
import { after, test, type TestContext } from "node:test"
import { DatabaseSync } from "node:sqlite"
import { chromium, type Browser } from "playwright"
import { ApplicationTracker } from "@jobsmith/core/tracker"
import { paidAnswerProvider } from "@jobsmith/answers"
import { paidResumeProvider } from "@jobsmith/resume"
import { apply, captchaSubmitError, cssId, geminiAnswer, geminiConfirmation, generateCoverLetter, isUploadService, normalizeFieldValue, registrableDomain, type Application, type Dependencies } from "../src/index.ts"
import { validationErrors } from "../src/form.ts"

const key = { userId: "candidate", jobId: "canonical" }
const request: Application = {
  profile: { userId: key.userId, skills: [], fullName: "Sam Example", email: "sam@example.test" },
  jobId: key.jobId,
  job: {
    source: "lever", company: "Fixture", slug: "fixture", externalId: "123",
    title: "Developer", location: "India", skills: [], description: "",
    applyUrl: "https://jobs.lever.co/fixture/123/apply",
  },
  saved: [{ userId: key.userId, question: "Can you relocate?", value: "Yes" }],
}

function setup(t: TestContext) {
  const db = new DatabaseSync(":memory:")
  t.after(() => db.close())
  const tracker = new ApplicationTracker(db)
  let starts = 0
  const deps: Dependencies = {
    tracker, entitlement: async () => ({ plan: "paid", active: true }),
    answer: paidAnswerProvider,
    resume: paidResumeProvider({
      userId: key.userId,
      file: { name: "resume.pdf", mediaType: "application/pdf", bytes: Buffer.from("fixture") },
    }),
    getBrowser: async () => { starts++; throw new Error("private details") },
  }
  return { deps, tracker, starts: () => starts }
}

test("Free and unknown entitlements record failures without starting a browser", async t => {
  const { deps, tracker, starts } = setup(t)
  for (const entitlement of [null, { plan: "free", active: true } as const]) {
    const proof = await apply(request, { ...deps, entitlement: async () => entitlement })
    assert.equal(proof.state, "failed")
    assert.deepEqual(tracker.history(key).at(-1), proof)
  }
  assert.equal(starts(), 0)
})

test("rejects credentials and insecure URLs before launch; company links are followed", async t => {
  const { deps, starts } = setup(t)
  for (const applyUrl of [
    "https://example.test@jobs.lever.co/fixture/123", "http://jobs.lever.co/fixture/123",
  ]) {
    const proof = await apply({ ...request, job: { ...request.job, applyUrl } }, deps)
    assert.equal(proof.state, "failed")
  }
  assert.equal(starts(), 0)
})

test("unapproved URL stop leaves screenshot proof and exact reason, link never opened", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  const events: { step: string; label: string; detail?: string; screenshot?: string }[] = []
  deps.onEvent = (step, label, detail, screenshot) => events.push({ step, label, detail, screenshot })
  const proof = await apply({ ...request, job: { ...request.job,
    applyUrl: "http://careers.example.test/jobs/123", linkType: "company-site" } }, deps)
  assert.equal(proof.state, "failed")
  assert.match(proof.reason, /Unapproved application URL — not submitted/)
  assert.match(proof.reason, /careers\.example\.test/)
  assert.match(proof.reason, /not a secure https link/)
  const shot = events.find(e => e.step === "screenshot")
  assert.ok(shot?.screenshot?.startsWith("data:image/jpeg;base64,"), "stop screenshot event")
  assert.match(shot!.label, /stopped before opening the link/)
})

test("duplicate attempts never open a context or replace the original record", async t => {
  const { deps, tracker, starts } = setup(t)
  const id = tracker.claim(key)!
  assert.equal((await apply(request, deps)).state, "failed")
  const first = tracker.finish(id, { state: "unconfirmed", reason: "Connection lost" })
  const duplicate = await apply(request, deps)
  assert.equal(duplicate.state, "failed")
  assert.deepEqual(tracker.history(key)[0], first)
  assert.deepEqual(tracker.history(key).at(-1), duplicate)
  assert.equal(starts(), 0)
})

test("browser startup failure leaves a safe reason and a retryable claim", async t => {
  const { deps, tracker, starts } = setup(t)
  const result = await apply(request, deps)
  assert.equal(result.state, "failed")
  assert.match(result.reason, /opening an isolated browser context/)
  assert.deepEqual(tracker.history(key), [result])
  assert.ok(tracker.claim(key))
  assert.equal(starts(), 1)
})

let browser: Browser
let unavailable: string | undefined
async function hasBrowser(t: TestContext) {
  if (!browser && !unavailable) {
    try {
      browser = await chromium.launch({ executablePath: process.env.TEST_CHROMIUM_EXECUTABLE || undefined })
    } catch (error) {
      if (process.env.GITHUB_ACTIONS === "true" || process.env.REQUIRE_PLAYWRIGHT === "true") throw error
      if (!(error instanceof Error) || !error.message.includes("Executable doesn't exist")) throw error
      unavailable = "Chromium is missing. Run npx playwright install chromium."
    }
  }
  if (unavailable) t.skip(unavailable)
  return !!browser
}
after(async () => { await browser?.close() })

const standard = `
  <label for="name">Full name *</label><input id="name" required>
  <label>Email<input id="email" type="email" required></label>
  <label>Can you relocate?<select id="move" required>
    <option value="">Choose</option><option value="n">No</option><option value="y">Yes</option>
  </select></label>
  <label>Resume<input id="cv" type="file" required></label>`

function fixture(t: TestContext, extra = "", message = "Application received!") {
  const { deps, tracker } = setup(t)
  const submissions: string[] = []
  let visits = 0
  const body = `<!doctype html><form method="post">${standard}${extra}
    <button type="submit">Submit application</button></form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        const file = document.querySelector("#cv").files[0]
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value, document.querySelector("#move").value,
          file.name, file.type, file.size]))
        document.body.textContent = ${JSON.stringify(message)}
      })
    </script>`
  deps.getBrowser = async () => browser
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    visits++
    await route.fulfill({ contentType: "text/html", body })
  }
  return { deps, tracker, submissions, visits: () => visits }
}

// Dry-run fixture with a board's real structure (submit control, label
// style, form ownership) instead of the standard in-form submit button.
function customFixture(t: TestContext, body: string) {
  const { deps, tracker } = setup(t)
  const submissions: string[] = []
  deps.getBrowser = async () => browser
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    await route.fulfill({ contentType: "text/html", body })
  }
  return { deps, tracker, submissions }
}

test("offline form fills, uploads, confirms, closes and blocks another run", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker, submissions, visits } = fixture(t)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(proof.confirmation, "Application received!")
  assert.deepEqual(tracker.history(key), [proof])
  assert.equal((await apply(request, deps)).state, "failed")
  assert.equal(visits(), 1)
  assert.deepEqual(submissions, [JSON.stringify(["Sam Example", "sam@example.test", "y", "resume.pdf", "application/pdf", 7])])
  assert.equal(browser.contexts().length, 0)
})

test("unknown optional fields are left blank and do not block submission", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t,
    "<label>How did you hear about us?<input></label><label>Cover letter<input type='file'></label>")
  deps.askUser = async questions => questions.map(q => ({ question: q.text, answer: "skip" }))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("react-select dummy requiredInput and Attach file label do not block", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t,
    '<style>.remix-css-x-container{position:relative}</style>' +
    '<input tabindex="-1" aria-hidden="true" class="remix-css-1a0ro4n-requiredInput">' +
    '<label for="cover_letter">Attach</label><input id="cover_letter" type="file">')
  deps.askUser = async questions => questions.map(q => ({ question: q.text, answer: "skip" }))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("sign-in nav link and invisible captcha do not pause an open form", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t,
    '<nav>Sign in</nav><div class="g-recaptcha" data-size="invisible"></div>' +
    '<label>Available from<input type="date"></label>')
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("Lever invisible hCaptcha does not pause: form fills and submits", async t => {
  if (!await hasBrowser(t)) return
  // Hevo Lever live (30 Dec 2026): screenshot showed an empty form, the
  // agent paused CAPTCHA one second after page check, nothing filled or
  // submitted, and no captcha was visible on the page. Lever embeds an
  // invisible hCaptcha: sitekey container with no data-size="invisible",
  // a 0x0 challenge iframe, a hidden response textarea and badge/footer
  // text. Only a visible challenge may pause; the board's own submit
  // response decides captcha after submit.
  const { deps, submissions } = fixture(t,
    '<div class="h-captcha" data-sitekey="lever-sitekey">' +
    '<iframe title="hCaptcha challenge" src="https://newassets.hcaptcha.com/captcha/v1/challenge" style="width:0;height:0;border:0"></iframe>' +
    '<textarea name="h-captcha-response" style="display:none"></textarea></div>' +
    '<div class="grecaptcha-badge"><iframe title="reCAPTCHA" style="width:256px;height:60px"></iframe></div>' +
    '<footer>This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply.</footer>' +
    '<div aria-hidden="true" style="position:absolute;left:-9999px">CAPTCHA</div>')
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("Lever-style radio question with div label fills from saved answer", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, `<li class="application-question">
    <div class="application-label">Can you relocate?<span class="required">✱</span></div>
    <div class="application-field">
      <label><input type="radio" name="cards[relocate]" value="yes" required>Yes</label>
      <label><input type="radio" name="cards[relocate]" value="no">No</label>
    </div></li>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("Zoho Recruit internal rec_form ids are not questions: table labels fill from profile", async t => {
  if (!await hasBrowser(t)) return
  // Zoho Recruit live (1 Jan 2027): fields named rec_form_696108...
  // with labels in table cells. The agent asked the internal ids as
  // questions and left First Name/Last Name/Email/Mobile/Current
  // Location empty. Real labels must win; ids never asked.
  const rows = [
    // Salutation select inside the First Name cell (live screenshot):
    // it stole the label and First Name stayed empty.
    ["First Name *", "rec_form_696108000000063541", "salutation"],
    ["First Name *", "rec_form_696108000000063542", "text"],
    ["Last Name *", "rec_form_696108000000063544", "text"],
    ["Email *", "rec_form_696108000000063548", "email"],
    ["Mobile *", "rec_form_696108000000528043", "tel"],
    ["Current Location *", "rec_form_696108000000063570", "text"],
  ].map(([label, name, type]) => type === "salutation"
    ? `<tr><td>${label}</td><td><select name="${name}"><option value="">-None-</option>` +
      `<option value="Mr">Mr</option><option value="Mrs">Mrs</option><option value="Ms">Ms</option></select></td></tr>`
    : `<tr><td>${label}</td><td><input name="${name}" type="${type}"></td></tr>`).join("")
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post"><table>${rows}
      <tr><td>Willing to Work Abroad *</td><td><select name="rec-form_696108000000063580">
        <option value="">-None-</option><option value="Yes">Yes</option><option value="No">No</option></select></td></tr>
      <tr><td>Passport Status *</td><td><select name="rec-form_696108000000063581">
        <option value="">-None-</option><option value="Have Passport">Have Passport</option>
        <option value="No Passport">No Passport</option></select></td></tr>
      <tr><td>Current Salary</td><td><span>₹</span><input name="rec_form_696108000000063582" type="text"></td></tr>
      <tr><td>Expected Salary</td><td><span>₹</span><input name="rec_form_696108000000063583" type="text"></td></tr>
      <tr><td>Terms &amp; Conditions *</td><td><label><input name="rec_form_696108000000063584" type="checkbox">
        By submitting this application, I confirm that the details and resume I have shared are true,
        and I agree to the Terms and Conditions.</label></td></tr>
      <tr><td>Resume *</td><td><input name="rec_form_696108000000063599" type="file"></td></tr>
      <tr><td style="opacity:0"><input name="rec_form_696108000000063600" type="text"></td></tr>
    </table><button type="submit">Submit Application</button></form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([...document.querySelectorAll("input, select")].map(
          el => el.type === "file" ? el.files[0].name
            : el.type === "checkbox" ? String(el.checked) : el.value)))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const proof = await apply({ ...request, profile: { ...request.profile,
    // +91 with spaces read "Please enter a valid Mobile" on Zoho,
    // whose country-code selector is separate from the number box.
    phone: "+91 8875705668", location: "Gurugram, Haryana",
    currentCtc: "₹25,000/month", expectedCtc: "5 LPA", willingToRelocate: "Yes" },
    // Willing to Work Abroad comes from profile willingToRelocate
    // (Mayank: profile me Yes hai), Passport from the saved answer.
    saved: [{ userId: key.userId, question: "Passport", value: "Yes" }] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  // No "₹" question, no salutation question: salary labels are the
  // full "Current Salary"/"Expected Salary", filled from profile.
  assert.deepEqual(asked, [])
  assert.deepEqual(submissions, [JSON.stringify(
    ["", "Sam", "Example", "sam@example.test", "8875705668", "Gurugram, Haryana",
     "Yes", "Have Passport", "25000", "500000", "true", "resume.pdf", ""])])
})

test("Zoho Sisco div layout: Loading is not a question, US flag mobile, terms tick", async t => {
  if (!await hasBrowser(t)) return
  // Sisco live (1 Jan 2027 screenshot): div labels above boxes,
  // salutation select + first-name box in one row with a Loading
  // spinner, US flag (+1) country selector beside the mobile box,
  // -None- dropdowns, ₹ salary prefix, custom Terms checkbox.
  // Tracker asked: Loading, Mobile, Willing to Work Abroad,
  // Passport Status, Current Salary, Terms & Conditions.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">
      <div class="field"><div class="label">First Name *</div>
        <div class="row"><select name="rec-form_696108000000063541">
          <option value="">-None-</option><option>Mr</option><option>Mrs</option><option>Ms</option></select>
          <span class="loading-label">Loading</span>
          <input name="rec-form_696108000000063542" type="text"></div></div>
      <div class="field"><div class="label">Last Name *</div>
        <input name="rec-form_696108000000063544" type="text"></div>
      <div class="field"><div class="label">Email *</div>
        <input name="rec-form_696108000000063548" type="email"></div>
      <div class="field"><div class="label">Mobile *</div>
        <div class="row"><select name="country" aria-label="Country code">
          <option value="US">United States (+1)</option>
          <option value="IN">India (+91)</option>
          <option value="GB">United Kingdom (+44)</option>
          <option value="AE">UAE (+971)</option>
          <option value="SG">Singapore (+65)</option>
          <option value="AU">Australia (+61)</option></select>
          <span>(+1) Loading</span>
          <input name="rec-form_696108000000528043" type="tel"></div></div>
      <div class="field"><div class="label">Willing to Work Abroad *</div>
        <select name="rec-form_696108000000063580"><option value="">-None-</option>
          <option>Yes</option><option>No</option></select></div>
      <div class="field"><div class="label">Passport Status *</div>
        <select name="rec-form_696108000000063581"><option value="">-None-</option>
          <option>Have Passport</option><option>No Passport</option></select></div>
      <div class="field" id="expiry-wrap" style="display:none"><div class="label">Passport Expiry Date *</div>
        <input name="rec-form_696108000000063583" type="date"></div>
      <script>document.querySelector('[name="rec-form_696108000000063581"]')
        .addEventListener("change", e => {
          document.getElementById("expiry-wrap").style.display =
            e.target.value === "Have Passport" ? "" : "none" })</script>
      <div class="field"><div class="label">Current Salary</div>
        <span>₹</span><input name="rec-form_696108000000063582" type="text"></div>
      <div class="field"><div class="label">Terms &amp; Conditions *</div>
        <label class="terms"><input name="rec-form_696108000000063584" type="checkbox">
          By submitting this application, I agree to the Terms and Conditions.</label></div>
      <div class="field"><div class="label">Resume *</div>
        <input name="rec-form_696108000000063599" type="file"></div>
      <button type="submit">Submit Application</button>
    </form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([...document.querySelectorAll("input, select")].map(
          el => el.type === "file" ? el.files[0].name
            : el.type === "checkbox" ? String(el.checked) : el.value)))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply({ ...request, profile: { ...request.profile,
    phone: "+91 8875705668", currentCtc: "₹25,000/month",
    willingToRelocate: "Yes", passportStatus: "Have Passport",
    passportExpiry: "2030-08-07" } }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [])
  // Version + Gemini status lead every run's tracker thread, and the
  // dropdown/phone landed values are evidence, not guesses: the live
  // Sisco run asked Mobile/Willing/Passport/Terms again on 2 Jan 2027
  // with no Gemini line, so a stale deploy was indistinguishable.
  assert.match(events[0] ?? "", /Agent version/)
  assert.ok(events.some(e => /Gemini API check/.test(e)), events.join(";"))
  assert.ok(events.some(e => /Dropdown check.*Willing to Work Abroad.*shown "Yes"/.test(e)), events.join(";"))
  assert.ok(events.some(e => /Phone country set/.test(e)), events.join(";"))
  assert.deepEqual(submissions, [JSON.stringify(
    ["", "Sam", "Example", "sam@example.test", "IN", "8875705668",
     "Yes", "Have Passport", "2030-08-07", "25000", "true", "resume.pdf"])])
})

test("Lever real structure: type=button btn-submit outside form fills and submits (Task 71)", async t => {
  if (!await hasBrowser(t)) return
  // Hevo Lever live (30 Dec 2026): blue SUBMIT APPLICATION visible in
  // the screenshot, every field blank, paused "Identify the
  // application submit button". Lever's button is JS-driven
  // (type=button, id btn-submit, template-btn-submit) and can sit
  // outside the <form>; only form-owned type=submit was searched.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">${standard}</form>
    <div class="application-submit">
      <button type="button" id="btn-submit" data-qa="btn-submit"
        class="template-btn-submit">Submit application</button>
    </div>
    <script>
      document.querySelector("#btn-submit").onclick = () => {
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value,
          document.querySelector("#cv").files[0].name]))
        document.body.textContent = "Application received!"
      }
    </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.deepEqual(submissions, [JSON.stringify(["Sam Example", "sam@example.test", "resume.pdf"])])
})

test("Lever resume parse status in label is not a question: fills and submits (Task 72)", async t => {
  if (!await hasBrowser(t)) return
  // Hevo Lever live (30 Dec 2026): resume uploaded with filename proof,
  // then the agent paused asking the file label itself as a text
  // question - "Resume/CV <filename> ATTACH Couldn't auto-read resume
  // Analyzing... Success!" - and every retry looped the same way.
  // Lever rewrites the upload block label after parsing; that status
  // text renames the field, so it read as a brand-new required field.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">
      <li class="application-question">
        <div class="application-label">Resume/CV<span class="required">✱</span></div>
        <div class="application-field">
          <input id="resume-upload-input" name="resume" type="file" required>
          <span class="filename"></span>
          <span class="parse-status"></span>
        </div>
      </li>
      <label>Full name *<input id="name" required></label>
      <label>Email<input id="email" type="email" required></label>
      <label>Can you relocate?<select id="move" required>
        <option value="">Choose</option><option value="n">No</option><option value="y">Yes</option>
      </select></label>
    </form>
    <button type="button" id="btn-submit" data-qa="btn-submit"
      class="template-btn-submit">Submit application</button>
    <script>
      const input = document.querySelector("#resume-upload-input")
      input.addEventListener("change", () => {
        const name = input.files[0].name
        document.querySelector(".filename").textContent = name
        document.querySelector(".application-label").textContent =
          "Resume/CV " + name + " ATTACH Couldn't auto-read resume. " +
          "Please fill in the fields below. Analyzing... Success!"
        document.querySelector(".parse-status").textContent =
          "Couldn't auto-read resume. Analyzing... Success!"
      })
      document.querySelector("#btn-submit").onclick = () => {
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value,
          document.querySelector("#move").value,
          input.files[0].name]))
        document.body.textContent = "Application received!"
      }
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(asked, [])
  assert.ok(events.some(e => /Resume uploaded .*filename shown in the board UI: resume\.pdf/.test(e)),
    events.join("\n"))
  assert.deepEqual(submissions,
    [JSON.stringify(["Sam Example", "sam@example.test", "y", "resume.pdf"])])
})

test("Lever btn-submit JS handler ignoring untrusted click submits via real click (Task 74)", async t => {
  if (!await hasBrowser(t)) return
  // Hevo Lever live 30 Dec 2026: resume + 9/11 filled, question
  // answered, pre-submit 10/10, synthetic submit.click() fired, no
  // submit request captured, form still open, Unconfirmed. Lever's
  // JS handler (invisible captcha execute, then submit) can ignore
  // an untrusted click; only a real Playwright click counts.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">${standard}</form>
    <button type="button" id="btn-submit" data-qa="btn-submit"
      class="template-btn-submit">Submit application</button>
    <div class="h-captcha" data-sitekey="lever-sitekey">
      <textarea name="h-captcha-response" style="display:none"></textarea></div>
    <script>
      document.querySelector("#btn-submit").addEventListener("click", event => {
        if (!event.isTrusted) return
        // Invisible captcha executes first, token lands, then submit.
        setTimeout(() => {
          document.querySelector("[name='h-captcha-response']").value = "token-1234567890"
          console.log("sent")
          document.body.textContent = "Application received!"
        }, 800)
      })
    </script>`)
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions, ["sent"])
  assert.ok(events.some(e => /Submit click real click/.test(e)), events.join("\n"))
})

test("dead btn-submit falls back to form.requestSubmit (Task 74)", async t => {
  if (!await hasBrowser(t)) return
  // Button click swallowed entirely; the board listens on the form
  // submit event. No request captured after the real click, so the
  // agent fires requestSubmit() once instead of Unconfirmed.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">${standard}</form>
    <button type="button" id="btn-submit" data-qa="btn-submit"
      class="template-btn-submit">Submit application</button>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); console.log("sent")
        document.body.textContent = "Application received!"
      })
    </script>`)
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions, ["sent"])
  assert.ok(events.some(e => /Submit fallback .*requestSubmit/.test(e)), events.join("\n"))
})

test("no request after click and fallback is exact Not submitted, never Unconfirmed (Task 74)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">${standard}</form>
    <button type="button" id="btn-submit" data-qa="btn-submit"
      class="template-btn-submit">Submit application</button>
    <script>
      document.forms[0].addEventListener("submit", event => event.preventDefault())
    </script>`)
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.match(JSON.stringify(proof), /board received no submit request/)
  assert.deepEqual(submissions, [])
})

test("expanded hCaptcha image grid after submit is exact captcha pause, never solved (Task 74)", async t => {
  if (!await hasBrowser(t)) return
  // Hevo Lever screenshot 30 Dec 2026: expanded hCaptcha grid
  // "Touch each animal swimming" + Next after submit; agent said
  // Unconfirmed because the grid is a cross-origin iframe with no
  // error text. Visible expanded challenge = Not submitted captcha,
  // apply yourself, screenshot. Captcha is never solved.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">${standard}</form>
    <button type="button" id="btn-submit" data-qa="btn-submit"
      class="template-btn-submit">Submit application</button>
    <div class="h-captcha" data-sitekey="lever-sitekey">
      <textarea name="h-captcha-response" style="display:none"></textarea>
      <iframe id="grid" title="hCaptcha challenge"
        src="https://newassets.hcaptcha.com/captcha/v1/challenge"
        style="display:none;width:400px;height:500px;border:0"></iframe>
    </div>
    <script>
      document.querySelector("#btn-submit").addEventListener("click", () => {
        document.querySelector("#grid").style.display = "block"
      })
    </script>`)
  const events: { step: string; label: string; detail?: string; screenshot?: string }[] = []
  deps.onEvent = (step, label, detail, screenshot) => events.push({ step, label, detail, screenshot })
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.match(JSON.stringify(proof), /CAPTCHA/)
  assert.match(JSON.stringify(proof), /not submitted|Apply yourself/i)
  assert.deepEqual(submissions, [])
  assert.ok(events.some(e => e.step === "check" && /NOT submitted, board blocked the submit with CAPTCHA/.test(e.label)),
    events.map(e => e.label).join("\n"))
  assert.ok(events.some(e => e.step === "screenshot" && e.screenshot?.startsWith("data:image/jpeg")))
})

test("submit button rendering after fill does not pause preflight (Task 71)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form method="post">${standard}
    <button type="submit" id="late" style="display:none">Submit application</button></form>
    <script>
      document.querySelector("#name").addEventListener("input", () =>
        document.querySelector("#late").style.display = "block")
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); console.log("sent")
        document.body.textContent = "Application received!"
      })
    </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.deepEqual(submissions, ["sent"])
})

test("no submit control ever: fields fill, then exact pause, nothing sent (Task 71)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t,
    `<!doctype html><form method="post">${standard}</form>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.equal(proof.pending.kind, "review")
  assert.match(proof.pending.text, /Identify the application submit button/)
  assert.deepEqual(submissions, [])
})

test("Workable/generic nearby-label fields and div role=button submit (Task 71)", async t => {
  if (!await hasBrowser(t)) return
  // No <label> elements: question text in plain divs, identity in
  // name/data-qa/placeholder, submit is a clickable div.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form method="post">
      <div class="field"><div>Full name *</div><input name="candidate_name" required></div>
      <div class="field"><div>Email address *</div><input data-qa="email" placeholder="you@example.com" required></div>
      <div class="field"><div>Can you relocate?</div>
        <select name="relocate" required><option value="">Choose</option>
        <option value="n">No</option><option value="y">Yes</option></select></div>
      <div class="field"><div>Resume *</div><input type="file" name="resume_file" required></div>
      <div role="button" class="btn-submit" tabindex="0">Submit application</div>
    </form>
    <script>
      document.querySelector(".btn-submit").onclick = () => {
        console.log(JSON.stringify([
          document.querySelector("[name=candidate_name]").value,
          document.querySelector("[data-qa=email]").value,
          document.querySelector("[name=relocate]").value,
          document.querySelector("[name=resume_file]").files[0].name]))
        document.body.textContent = "Application received!"
      }
    </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(submissions, [JSON.stringify(["Sam Example", "sam@example.test", "y", "resume.pdf"])])
})

test("Ashby no-form SPA: div fields and button submit (Task 71)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <div class="ashby-application-form">
      <div><label>Full name *</label><input name="name" required></div>
      <div><label>Email *</label><input name="email" type="email" required></div>
      <div><label>Can you relocate?</label>
        <select name="relocate" required><option value="">Choose</option>
        <option value="n">No</option><option value="y">Yes</option></select></div>
      <div><label>Resume *</label><input type="file" name="resume" required></div>
      <button type="button" class="ashby-submit">Submit application</button>
    </div>
    <script>
      document.querySelector(".ashby-submit").onclick = () => {
        console.log("sent"); document.body.textContent = "Application received!"
      }
    </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(submissions, ["sent"])
})

test("Gemini mapping is grounded: invented free text rejected, exact option kept (Task 71)", async () => {
  const profile = { userId: "candidate", skills: [], fullName: "Sam Example",
    email: "sam@example.test", location: "Gurugram" }
  const job = request.job
  const originalFetch = globalThis.fetch
  const originalKey = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = "fixture"
  const reply = (value: string) => async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ value }) }] } }],
  }), { status: 200, headers: { "content-type": "application/json" } })
  try {
    globalThis.fetch = reply("I have 10 years at Google") as typeof fetch
    assert.equal(await geminiAnswer(profile, [], job, { text: "Describe your background" }), null)
    globalThis.fetch = reply("Gurugram") as typeof fetch
    assert.equal(await geminiAnswer(profile, [], job, { text: "Current location" }), "Gurugram")
    globalThis.fetch = reply("Maybe") as typeof fetch
    assert.equal(await geminiAnswer(profile, [], job,
      { text: "Can you relocate?", options: ["Yes", "No"] }), null)
    globalThis.fetch = reply("yes") as typeof fetch
    assert.equal(await geminiAnswer(profile, [], job,
      { text: "Can you relocate?", options: ["Yes", "No"] }), "Yes")
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = originalKey
  }
})

for (const [description, kind, extra] of [
  ["an unknown question", "question", "<label>Preferred shift?<select required><option value=''>Choose</option><option>Day</option><option>Night</option></select></label>"],
  ["a CAPTCHA widget", "captcha", '<div class="g-recaptcha" data-sitekey="visible"><iframe title="reCAPTCHA" src="https://www.google.com/recaptcha/api2/anchor" style="width:302px;height:78px;border:0"></iframe></div>'],
  ["a login wall", "login", '<input type="password">'],
  ["an OTP input", "otp", '<input autocomplete="one-time-code">'],
  ["an accessible verification prompt", "otp", '<input aria-label="Verification code">'],
  ["an off-site action", "review", '<script>document.forms[0].action = "https://example.test/elsewhere"</script>'],
  ["a CAPTCHA revealed during fill", "captcha", '<script>document.querySelector("#email").oninput = () => document.body.append("CAPTCHA")</script>'],
] as const) {
  test("offline form pauses before submit for " + description, async t => {
    if (!await hasBrowser(t)) return
    const { deps, tracker, submissions } = fixture(t, extra)
    const events: { step: string; label: string; screenshot?: string }[] = []
    deps.onEvent = (step, label, _detail, screenshot) => events.push({ step, label, screenshot })
    const proof = await apply(request, deps)
    assert.equal(proof.state, "paused")
    assert.equal(proof.pending.kind, kind)
    // Every pause leaves screenshot proof (live AiPrise captcha pause
    // reached the tracker as text + apply link only, 30 Dec 2026).
    assert.ok(events.some(e => e.step === "screenshot" &&
      e.screenshot?.startsWith("data:image/jpeg;base64,") &&
      e.screenshot.length < 900_000), "screenshot proof for " + description)
    if (kind === "question") assert.deepEqual(proof.pending, {
      kind: "question", text: "Preferred shift?", options: ["Day", "Night"],
      type: "select-one",
      questions: [{ text: "Preferred shift?", options: ["Day", "Night"], type: "select-one" }],
    })
    assert.deepEqual(tracker.history(key), [proof])
    assert.deepEqual(submissions, [])
    assert.equal(browser.contexts().length, 0)
  })
}

for (const [description, extra, wall] of [
  ["login only", '<h1>Sign in</h1><label>Password<input type="password" autocomplete="current-password"></label><button>Log in</button>', /login \(an existing account is required\)/],
  ["signup only", '<h1>Create account</h1><label>Password<input type="password" autocomplete="new-password"></label><label>Confirm password<input type="password"></label><button>Sign up</button>', /signup \(a new account is required\)/],
  ["login or signup", '<h1>Sign in</h1><label>Password<input type="password"></label><a href="#">Create account</a>', /login or signup — both options are available/],
] as const) {
  test("login/signup wall pauses naming the wall: " + description, async t => {
    if (!await hasBrowser(t)) return
    const { deps, submissions } = fixture(t, extra)
    const proof = await apply(request, deps)
    assert.equal(proof.state, "paused")
    assert.equal(proof.pending.kind, "login")
    assert.match(proof.pending.text, wall)
    assert.match(proof.pending.text, /was not submitted/)
    assert.match(proof.pending.text, /agent will never ask for your password/)
    assert.deepEqual(submissions, [])
  })
}

test("ambiguous response locks out a second submission", async t => {
  if (!await hasBrowser(t)) return
  // Ambiguous = submit request WAS captured but board answer proves
  // neither submitted nor rejected. (No request at all is definite
  // Not submitted since Task 74, retry-safe.)
  const body = `<!doctype html><form method="post">${standard}
    <button type="submit">Submit application</button></form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); console.log("sent")
        fetch(location.href, { method: "POST", body: "x" })
          .then(() => { document.body.textContent = "Thanks." })
      })
    </script>`
  const { deps, tracker, submissions } = customFixture(t, body)
  let visits = 0
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl) return route.abort()
    if (req.method() === "POST")
      return route.fulfill({ contentType: "text/html", body: "Thanks." })
    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    visits++
    await route.fulfill({ contentType: "text/html", body })
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "unconfirmed", JSON.stringify(proof))
  assert.equal((await apply(request, deps)).state, "failed")
  assert.deepEqual(tracker.history(key)[0], proof)
  assert.equal(submissions.length, 1)
  assert.equal(visits, 1)
})

test("Greenhouse confirmation variants are receipts, not unconfirmed", async t => {
  if (!await hasBrowser(t)) return
  // Real Greenhouse /confirmation pages: heading plus company-written
  // body. The old whole-line anchored regex rejected every one of these,
  // so a submitted application reported "without a verified receipt".
  for (const message of [
    "Thank you for applying\nThank you for your application!",
    "Thank you for applying to NiCE!",
    "✅ Thank You for Applying!",
    "Your application has successfully been received. We appreciate your time.",
    "We've received your application—thank you for your interest in joining us.",
    "You have successfully submitted an application for one of our open roles.",
    "Thank you for your interest! Your application has been successfully submitted and will be reviewed.",
  ]) {
    const { deps, submissions } = fixture(t, "", message)
    const proof = await apply(request, deps)
    assert.equal(proof.state, "submitted", message)
    assert.equal(submissions.length, 1, message)
  }
})

test("confirmation redirect to another host in the same board family is a receipt", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker } = setup(t)
  deps.getBrowser = async () => browser
  deps.serveOffline = async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.hostname === "jobs.eu.lever.co")
      return route.fulfill({ contentType: "text/html",
        body: "<main><h1>Thank you for applying</h1><p>Our team will review your details.</p></main>" })
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form>${standard}
      <button type="submit">Submit application</button></form>
      <script>document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        location.href = "https://jobs.eu.lever.co/fixture/123/confirmation"
      })</script>` })
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.match(proof.confirmation, /Thank you for applying/)
  assert.deepEqual(tracker.history(key), [proof])
})

test("post-submit emailed security code pauses as OTP, not unconfirmed", async t => {
  if (!await hasBrowser(t)) return
  // Greenhouse spam protection: application is not submitted until the
  // emailed code is entered on the form and submitted again.
  const { deps, submissions } = fixture(t, "",
    "A verification code was sent to sam@example.test. To submit your application, enter the 8-character code to confirm you're a human.")
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.equal(proof.pending.kind, "otp")
  assert.match(proof.pending.text, /not submitted until that code is entered/)
  assert.equal(submissions.length, 1)
})

test("security code: tracker field code fills same page and submits, never CAPTCHA", async t => {
  // Greenhouse 1 Jan 2027: "enter the 8-character code to confirm
  // you're a human" was labelled CAPTCHA with no code field.
  assert.equal(captchaSubmitError(
    "A verification code was sent to sam@example.test. To submit your application, enter the 8-character code to confirm you're a human."), null)
  if (!await hasBrowser(t)) return
  const boxes = Array.from({ length: 8 }, () =>
    "<input maxlength='1' aria-label='Security code'>").join("")
  const { deps, submissions } = customFixture(t, `<!doctype html><form method="post">${standard}
    <button type="submit">Submit application</button></form>
    <script>
      let step = 0
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); step++
        if (step === 1) {
          document.body.innerHTML = "<p>A verification code was sent to sam@example.test. " +
            "To submit your application, enter the 8-character code to confirm you're a human.</p>" +
            "<label>Security code</label>${boxes}" +
            "<button type='button' id='code-submit'>Submit application</button>"
          document.querySelector("#code-submit").addEventListener("click", () => {
            const code = Array.from(document.querySelectorAll("input"))
              .map(el => el.value).join("")
            console.log(JSON.stringify(["code", code]))
            document.body.textContent = code === "ABCD1234"
              ? "Application received!" : "Wrong code"
          })
        }
      })
    </script>`)
  const asked: { text: string; type?: string }[] = []
  deps.askUser = async questions => {
    asked.push(...questions)
    return questions.map(q => ({ question: q.text, answer: "ABCD1234" }))
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [{ text: "Security code from your email", type: "security-code" }])
  assert.deepEqual(submissions, [JSON.stringify(["code", "ABCD1234"])])
})

test("edge stop-states pause with exact reason, nothing submitted", async t => {
  if (!await hasBrowser(t)) return
  for (const [body, pattern] of [
    ["<main><h1>Your session has expired</h1><p>Please refresh the page.</p></main>", /session timed out/],
    ["<main><h1>Too many requests</h1><p>Rate limit exceeded, try again in a few minutes.</p></main>", /rate-limited/],
    ["<main><h1>Account already exists</h1><p>An account with this email already exists.</p></main>", /already exists/],
    ["<main><h1>File too large</h1><p>The file exceeds the maximum size.</p></main>", /rejected the uploaded file/],
  ] as const) {
    const { deps, submissions } = customFixture(t, `<!doctype html>${body}`)
    const proof = await apply(request, deps)
    assert.equal(proof.state, "paused", body)
    assert.match(proof.pending.text, pattern)
    assert.match(proof.pending.text, /Nothing was submitted/)
    assert.equal(submissions.length, 0)
  }
})

test("post-submit CAPTCHA rejection pauses as captcha, not unconfirmed", async t => {
  // Ashby invisible captcha rejects the submit itself (Playpower/AiPrise,
  // 30 Dec 2026): definite not-submitted, tracker must show the
  // "Apply yourself" button, not generic unconfirmed with no button.
  assert.match(captchaSubmitError(
    "ERROR\nThere was a problem verifying this submission with CAPTCHA. Please try turning off your ad blocker or try again later.")!,
    /problem verifying this submission with CAPTCHA/)
  // The invisible-captcha footer on a normal form is not a block.
  assert.equal(captchaSubmitError("This site is protected by reCAPTCHA and the Google Privacy Policy applies."), null)
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, "",
    "There was a problem verifying this submission with CAPTCHA. Please try turning off your ad blocker or try again later.")
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.equal(proof.pending.kind, "captcha")
  assert.match(proof.pending.text, /not submitted/)
  assert.equal(submissions.length, 1)
})

test("pre-existing confirmation cannot become proof", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, "<p>Application received!</p>")
  assert.equal((await apply(request, deps)).state, "failed")
  assert.deepEqual(submissions, [])
})

test("a new question between fields stops filling before the next control", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, `<script>
    document.querySelector("#name").oninput = () => {
      const label = document.createElement("label")
      label.textContent = "Notice period?"
      const input = document.createElement("input")
      input.oninput = () => console.log("unexpected fill")
      label.append(input)
      document.querySelector("#name").after(label)
    }
  </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.deepEqual(proof.pending, { kind: "question", text: "Notice period?" })
  assert.deepEqual(submissions, [])
})

test("controlled local multipart form pauses, resumes and records the confirmation page", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker } = setup(t)
  deps.getBrowser = async () => browser
  const posts: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() === request.job.applyUrl && req.method() === "GET") {
      return route.fulfill({ contentType: "text/html", body: `
        <form action="/confirmation" method="post" enctype="multipart/form-data">
          <label>Full name<input name="name" required></label>
          <label>Email<input name="email" type="email" required></label>
          <label>Phone<input name="phone" type="tel" required></label>
          <label>Resume<input name="resume" type="file" required></label>
          <label>Preferred shift?<input name="shift" required></label>
          <button type="submit">Submit application</button>
        </form>` })
    }
    if (req.method() !== "POST" || new URL(req.url()).pathname !== "/confirmation") return route.abort()
    posts.push(req.postDataBuffer()!.toString())
    await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
  }
  const form = { ...request, profile: { ...request.profile, phone: "5550100" }, saved: [] }
  const paused = await apply(form, deps)
  assert.equal(paused.state, "paused")
  assert.deepEqual(paused.pending, { kind: "question", text: "Preferred shift?", type: "text",
    questions: [{ text: "Preferred shift?", type: "text" }] })
  assert.equal(posts.length, 0)
  const proof = await apply({ ...form, saved: [{ userId: key.userId, question: paused.pending.text, value: "Day" }] }, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(proof.confirmation, "Application received!")
  assert.deepEqual(tracker.history(key), [paused, proof])
  assert.equal(posts.length, 1)
  for (const value of ["Sam Example", "sam@example.test", "5550100", "resume.pdf", "fixture", "Day"])
    assert.ok(posts[0]!.includes(value))
})

test("controlled queue goes from matched resume through a question to one confirmed submission", async t => {
  const { poll } = await import("../src/queue-worker.ts")
  const { execute } = await import("../src/run.ts")
  const { parseResumeText, sanitizeProfile } = await import("../../web/lib/profile/profile.ts")
  const { matchedJobs } = await import("../../web/app/jobs/data.ts")
  const { approvedJobs, demoSubscription, isPaidActive, screeningAnswer, validateWorkerOutcome } =
    await import("../../web/lib/paid/logic.ts")
  const text = "Sam Example\nsam@example.test\nTypeScript Developer in Bengaluru"
  const profile = sanitizeProfile({ ...parseResumeText(text, "resume.txt"),
    resumeData: Buffer.from(text).toString("base64"), resumeMediaType: "text/plain" })
  const job = { ...request.job, source: "headcount" as const, slug: "india", linkType: "direct-ats" as const,
    id: key.jobId, remote: false, skills: ["TypeScript", "Python"] }
  const [match] = matchedJobs([job], profile.skills)
  assert.equal(match?.score, 50)
  const [approved] = approvedJobs([match!.job.id], [job])
  const run = { ...approved!, userId: key.userId }
  assert.equal(run.source, "lever")
  const grant = demoSubscription(run.userId)
  const entitlement = { plan: grant.plan, active: isPaidActive(grant, new Date(), true) }
  assert.equal(entitlement.active, true)
  if (!await hasBrowser(t)) return

  const savedAnswers: { userId: string; question: string; value: string }[] = []
  const history: unknown[] = []
  const posts: string[] = []
  const transport: typeof fetch = async (url, init) => {
    const data = JSON.parse(String(init?.body))
    if (String(url).endsWith("/claim")) return Response.json({ run, profile, entitlement, savedAnswers })
    if (String(url).endsWith("/event")) return Response.json({ ok: true })
    assert.equal(data.runId, run.id)
    history.push(validateWorkerOutcome(data.outcome))
    return Response.json({ ok: true })
  }
  const cycle = () => poll({ baseUrl: "https://queue.test", secret: "fixture" }, new AbortController().signal,
    claim => execute(claim, {
      getBrowser: async () => browser,
      serveOffline: async route => {
        const req = route.request()
        if (req.url() !== job.applyUrl) return route.abort()
        if (req.method() === "GET") return route.fulfill({ contentType: "text/html", body: `
          <form method="post" enctype="multipart/form-data">
            <label>Full name<input name="name" required></label>
            <label>Email<input type="email" name="email" required></label>
            <label>Resume<input type="file" name="resume" required></label>
            <label>Preferred shift?<select name="shift" required><option value="">Choose</option><option>Day</option><option>Night</option></select></label>
            <button type="submit">Submit application</button>
          </form>` })
        if (req.method() !== "POST") return route.abort()
        posts.push(req.postDataBuffer()!.toString())
        await route.fulfill({ contentType: "text/html", body: "<main>Application received!</main>" })
      },
    }), transport, () => {}, false)

  await cycle()
  assert.equal(posts.length, 0)
  const question = "Preferred shift?"
  const paused = { state: "paused", pending: { kind: "question", text: question, options: ["Day", "Night"],
    type: "select-one", questions: [{ text: question, options: ["Day", "Night"], type: "select-one" }] } }
  assert.deepEqual(history, [paused])
  const answer = screeningAnswer({ status: "paused", stopReason: "question", pendingQuestion: question, proof: history[0] }, question, "Night")
  assert.ok(answer)
  savedAnswers.push({ userId: run.userId, question, value: answer })
  await cycle()
  assert.deepEqual(history, [paused, { state: "submitted", confirmation: "Application received!" }])
  assert.equal(posts.length, 1)
  for (const field of ["Sam Example", "sam@example.test", "Mayank_Jangid_Resume.pdf", "Night"]) assert.ok(posts[0]!.includes(field))
  assert.equal(browser.contexts().length, 0)
})

test("closed Yes/No combobox does not inherit phone-country options", async t => {
  if (!await hasBrowser(t)) return
  // Greenhouse keeps the phone-country listbox rendered in the DOM while
  // other comboboxes are closed. Scanning the whole document for options
  // gave relatives/hybrid questions a dial-code dropdown in the tracker.
  const { deps, submissions } = fixture(t, `
    <div role="listbox" id="phone-country-list">
      <div role="option">India +91</div><div role="option">United States +1</div>
    </div>
    <label>Do you have relatives here?
      <input role="combobox" aria-haspopup="listbox" required></label>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.deepEqual(proof.pending, { kind: "question", text: "Do you have relatives here?",
    type: "combobox", questions: [{ text: "Do you have relatives here?", type: "combobox" }] })
  assert.deepEqual(submissions, [])
})

test("Select... placeholder combobox asks exact question with exact options (Task 86)", async t => {
  if (!await hasBrowser(t)) return
  // Robinhood retry, 30 Dec 2026: question in a plain div, react-select
  // placeholder "Select..." became the field name, and the run died
  // "Failed - Could not fill required field: Select..." with no exact
  // question or options in the tracker.
  const { deps, submissions } = customFixture(t, `<!doctype html><form method="post">${standard}
    <div class="question"><div>Are you legally authorized to work in the US?</div>
      <div class="select"><div class="select__control"><div class="select__value-container">
        <span class="select__placeholder">Select...</span>
        <span class="select__single-value" id="auth-value"></span>
        <div class="select__input-container">
          <input id="auth" role="combobox" aria-haspopup="listbox" aria-controls="auth-lb"
            aria-required="true" placeholder="Select...">
        </div></div></div></div>
      <div role="listbox" id="auth-lb"></div></div>
    <button type="submit">Submit application</button></form>
    <script>
      const input = document.getElementById("auth"), list = document.getElementById("auth-lb")
      const items = ["Yes, I am authorized", "No, I need sponsorship"]
      const render = () => {
        list.innerHTML = ""
        for (const item of items.filter(i => i.toLowerCase().includes(input.value.toLowerCase()))) {
          const option = document.createElement("div")
          option.setAttribute("role", "option"); option.textContent = item
          option.addEventListener("click", () => {
            document.getElementById("auth-value").textContent = item
            input.value = ""; list.innerHTML = ""
          })
          list.append(option)
        }
      }
      input.addEventListener("click", render)
      input.addEventListener("keydown", () => setTimeout(render, 30))
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(document.getElementById("auth-value").textContent)
        document.body.textContent = document.getElementById("auth-value").textContent
          ? "Application received!" : "Authorization required"
      })
    </script>`)
  const asked: { text: string; options?: readonly string[] }[] = []
  deps.askUser = async questions => {
    asked.push(...questions)
    return questions.map(q => ({ question: q.text, answer: "No, I need sponsorship" }))
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [{ text: "Are you legally authorized to work in the US?",
    type: "combobox",
    options: ["Yes, I am authorized", "No, I need sponsorship"] }])
  assert.deepEqual(submissions, ["No, I need sponsorship"])
})

test("transient page load failure retries instead of failing the run", async t => {
  if (!await hasBrowser(t)) return
  const { deps, tracker } = setup(t)
  deps.getBrowser = async () => browser
  let visits = 0
  const submissions: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    visits++
    if (visits === 1) return route.abort("failed")
    req.frame().page().on("console", event => { if (event.type() === "log") submissions.push(event.text()) })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <button type="submit">Submit application</button></form>
      <script>document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); document.body.textContent = "Application received!" })</script>` })
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(visits, 2)
  assert.deepEqual(tracker.history(key), [proof])
})

test("react-select Phone Country and skills comboboxes select by typing (Task 43)", async t => {
  if (!await hasBrowser(t)) return
  // Greenhouse react-select: fill() does not filter the controlled input,
  // typed text appends across searches, and "India +91" is not a substring
  // of the offered "India (+91)". The known answer failed to fill and the
  // run died with "Could not fill required field: Phone — Country".
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  const logs: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") logs.push(event.text()) })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <label for="pc">Phone — Country</label>
      <div class="select"><div class="select__control"><div class="select__value-container">
        <span class="select__single-value"></span>
        <div class="select__input-container">
          <input id="pc" role="combobox" aria-haspopup="listbox" aria-controls="pc-lb" aria-required="true">
        </div></div></div></div>
      <div role="listbox" id="pc-lb"></div>
      <label for="sk">Skills</label>
      <div class="select"><div class="select__control"><div class="select__value-container">
        <span class="sk-chips"></span>
        <div class="select__input-container">
          <input id="sk" role="combobox" aria-haspopup="listbox" aria-controls="sk-lb">
        </div></div></div></div>
      <div role="listbox" id="sk-lb"></div>
      <button type="submit">Submit application</button></form>
      <script>
        const wire = (inputId, listId, items, onPick) => {
          const input = document.getElementById(inputId), list = document.getElementById(listId)
          let typed = ""
          input.addEventListener("keydown", event => {
            if (event.key === "a" && (event.ctrlKey || event.metaKey)) typed = ""
            else if (event.key === "Backspace") typed = typed.slice(0, -1)
            else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) typed += event.key
            else return
            setTimeout(() => {
              list.innerHTML = ""
              for (const item of items.filter(i => i.toLowerCase().includes(typed.toLowerCase()))) {
                const option = document.createElement("div")
                option.setAttribute("role", "option"); option.textContent = item
                option.addEventListener("click", () => { onPick(item); typed = ""; input.value = ""; list.innerHTML = "" })
                list.append(option)
              }
            }, 50)
          })
        }
        // Real Greenhouse phone-country: menu shows "India (+91)" but the
        // selected single-value shows only the dial code "+91". Verifying
        // the full text back rejected the correct pick live (Task 45).
        wire("pc", "pc-lb", ["United States (+1)", "British Indian Ocean Territory (+246)",
          "India (+91)", "Indonesia (+62)"],
          item => document.querySelector(".select__single-value").textContent =
            item.match(/\\(\\+\\d+\\)/)?.[0].slice(1, -1) ?? item)
        wire("sk", "sk-lb", ["React", "Node.js", "Python"], item => {
          const chip = document.createElement("span")
          chip.className = "select__multi-value"; chip.textContent = item
          document.querySelector(".sk-chips").append(chip)
        })
        document.forms[0].addEventListener("submit", event => {
          event.preventDefault()
          const country = document.querySelector(".select__single-value").textContent
          const skills = Array.from(document.querySelectorAll(".select__multi-value"))
            .map(el => el.textContent).join("|")
          console.log(JSON.stringify([country, skills]))
          document.body.textContent = country ? "Application received!" : "Country required"
        })
      </script>` })
  }
  const proof = await apply({ ...request,
    profile: { ...request.profile, phone: "+91 8875705668", location: "Gurugram, Haryana",
      skills: ["React", "Node.js"] } }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + " logs=" + logs.join(";"))
  assert.deepEqual(JSON.parse(logs.at(-1)!), ["+91", "React|Node.js"])
})

test("combobox picks from unfiltered list and maps plain No to board wording (Task 60)", async t => {
  if (!await hasBrowser(t)) return
  // Tailscale Greenhouse, 30 Dec 2026: Phone — Country failed live with
  // wanted "India+91", no visible options, and "have you used Tailscale
  // before?" has no plain "No" option at all ("I haven't used it, but
  // I'm excited to learn more!") - typing "No" filtered the menu to
  // "No options". Pick from the unfiltered list first; a unique Yes/No
  // semantic option is the same answer, verified in pre-submit check.
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  const logs: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") logs.push(event.text()) })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <fieldset><legend>Phone</legend>
      <label for="country">Country</label>
      <div class="select"><div class="select__control"><div class="select__value-container">
        <span class="select__single-value" id="country-value"></span>
        <div class="select__input-container">
          <input id="country" role="combobox" aria-haspopup="listbox" aria-controls="country-lb" aria-required="true">
        </div></div></div></div>
      <div role="listbox" id="country-lb"></div></fieldset>
      <label for="used">We're always curious - have you used Tailscale before?</label>
      <div class="select"><div class="select__control"><div class="select__value-container">
        <span class="select__single-value" id="used-value"></span>
        <div class="select__input-container">
          <input id="used" role="combobox" aria-haspopup="listbox" aria-controls="used-lb" aria-required="true">
        </div></div></div></div>
      <div role="listbox" id="used-lb"></div>
      <button type="submit">Submit application</button></form>
      <script>
        const wire = (inputId, listId, valueId, items) => {
          const input = document.getElementById(inputId), list = document.getElementById(listId)
          const render = typed => {
            list.innerHTML = ""
            const shown = items.filter(i => i.toLowerCase().includes(typed.toLowerCase()))
            if (!shown.length) {
              const notice = document.createElement("div")
              notice.className = "select__menu-notice"; notice.textContent = "No options"
              list.append(notice); return
            }
            for (const item of shown) {
              const option = document.createElement("div")
              option.setAttribute("role", "option"); option.textContent = item
              option.addEventListener("click", () => {
                document.getElementById(valueId).textContent = item
                input.value = ""; list.innerHTML = ""
              })
              list.append(option)
            }
          }
          input.addEventListener("click", () => render(input.value))
          input.addEventListener("keydown", event => {
            if (event.key === "ArrowDown") { render(input.value); return }
            setTimeout(() => render(input.value), 30)
          })
        }
        wire("country", "country-lb", "country-value",
          ["British Indian Ocean Territory +246", "India +91", "Indonesia +62"])
        wire("used", "used-lb", "used-value",
          ["Yes, on my personal devices.", "Yes, at work.",
           "Yes, both personally and at work.",
           "I haven't used it, but I'm excited to learn more!"])
        document.forms[0].addEventListener("submit", event => {
          event.preventDefault()
          console.log(JSON.stringify([
            document.getElementById("country-value").textContent,
            document.getElementById("used-value").textContent]))
          document.body.textContent = "Application received!"
        })
      </script>` })
  }
  const proof = await apply({ ...request,
    profile: { ...request.profile, phone: "8875705668", location: "Gurugram, Haryana" },
    saved: [...request.saved,
      { userId: key.userId, question: "Phone — Country", value: "India+91" },
      { userId: key.userId, question: "We're always curious - have you used Tailscale before?", value: "No" },
    ] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + " logs=" + logs.join(";"))
  assert.deepEqual(JSON.parse(logs.at(-1)!),
    ["India +91", "I haven't used it, but I'm excited to learn more!"])
})

test("common dropdown radio checkbox fields fill without sticking (Task 43)", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  const logs: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") logs.push(event.text()) })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <fieldset><legend>Are you legally authorized to work in India?</legend>
        <label><input type="radio" name="auth" value="y" required>Yes</label>
        <label><input type="radio" name="auth" value="n">No</label></fieldset>
      <fieldset><legend>Skills</legend>
        <label><input type="checkbox" name="skills" value="React">React</label>
        <label><input type="checkbox" name="skills" value="Python">Python</label>
        <label><input type="checkbox" name="skills" value="Node.js">Node.js</label></fieldset>
      <label>How did you hear about this job?<select name="source" required>
        <option value="">Choose</option><option>LinkedIn</option><option>Job board</option><option>Other</option>
      </select></label>
      <label>Gender<select name="gender">
        <option value="">Choose</option><option>Male</option><option>Female</option>
        <option>Decline to self-identify</option></select></label>
      <label><input type="checkbox" name="consent" required style="display:none">
        I consent to data processing</label>
      <button type="submit">Submit application</button></form>
      <script>document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        const data = new FormData(document.forms[0])
        console.log(JSON.stringify([data.get("auth"), data.getAll("skills"),
          data.get("source"), data.get("gender"), data.get("consent")]))
        document.body.textContent = "Application received!" })</script>` })
  }
  const proof = await apply({ ...request,
    job: { ...request.job, location: "Pune, India" },
    profile: { ...request.profile, skills: ["React", "Node.js"],
      workAuthorization: "Authorized to work in India", location: "Gurugram, Haryana" } }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + " logs=" + logs.join(";"))
  assert.deepEqual(JSON.parse(logs.at(-1)!),
    ["y", ["React", "Node.js"], "Job board", "Decline to self-identify", "on"])
})

test("all unknown questions pause together, one restart not one per question (Task 47)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t, `
    <label>Relatives here?<select required><option value="">Choose</option><option>Yes</option><option>No</option></select></label>
    <label>Other offers?<select required><option value="">Choose</option><option>Yes</option><option>No</option></select></label>
    <label>Favourite colour?<input required></label>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.deepEqual(proof.pending, { kind: "question", text: "Relatives here?", options: ["Yes", "No"],
    type: "select-one",
    questions: [
      { text: "Relatives here?", options: ["Yes", "No"], type: "select-one" },
      { text: "Other offers?", options: ["Yes", "No"], type: "select-one" },
      { text: "Favourite colour?", type: "text" },
    ] })
  assert.deepEqual(submissions, [])
})

test("whole form analysed first: dropdown, radio, text and conditional questions asked together once (Task 87)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions, visits } = fixture(t, `
    <fieldset><legend>Preferred shift?</legend>
      <label><input type="radio" name="shift" value="Day" required>Day</label>
      <label><input type="radio" name="shift" value="Night">Night</label></fieldset>
    <label>Start month?<select required><option value="">Choose</option>
      <option>January</option><option>February</option></select></label>
    <label>Favourite colour?<input required></label>
    <div id="visa" style="display:none"><label>Visa type?
      <select id="visaType"><option value="">Choose</option>
      <option>Work visa</option><option>Student visa</option></select></label></div>
    <script>document.querySelector("#move").addEventListener("change", e => {
      const show = e.target.value === "y"
      document.querySelector("#visa").style.display = show ? "" : "none"
      document.querySelector("#visaType").required = show })</script>`)
  const asks: { text: string; options?: readonly string[]; type?: string }[][] = []
  deps.askUser = async questions => {
    asks.push([...questions])
    const answers: Record<string, string> = {
      "Preferred shift?": "Night", "Start month?": "January",
      "Favourite colour?": "Blue", "Visa type?": "Work visa",
    }
    return questions.map(q => ({ question: q.text, answer: answers[q.text] ?? "Yes" }))
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  // Exactly ONE ask, carrying every guess-required question with its
  // exact control type - conditional visa question included.
  assert.equal(asks.length, 1, JSON.stringify(asks))
  assert.deepEqual(asks[0]!.map(q => [q.text, q.type]), [
    ["Preferred shift?", "radio"],
    ["Start month?", "select-one"],
    ["Favourite colour?", "text"],
    ["Visa type?", "select-one"],
  ])
  assert.deepEqual(asks[0]![0]!.options, ["Day", "Night"])
  assert.equal(visits(), 1)
  assert.equal(submissions.length, 1)
})

test("true resume-from-question: same page waits, only answered field fills, no restart or resume re-upload (Task 61)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions, visits } = fixture(t,
    "<label>Preferred shift?<select required><option value=''>Choose</option><option>Day</option><option>Night</option></select></label>")
  const events: { step: string; label: string }[] = []
  deps.onEvent = (step, label) => events.push({ step, label })
  let asked: { text: string; options?: readonly string[] }[] = []
  deps.askUser = async questions => {
    asked = [...questions]
    return [{ question: "Preferred shift?", answer: "Night" }]
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [{ text: "Preferred shift?", options: ["Day", "Night"], type: "select-one" }])
  // One page visit, one resume upload: the form never restarted.
  assert.equal(visits(), 1)
  assert.equal(events.filter(e => e.step === "resume-uploaded").length, 1)
  assert.equal(events.filter(e => e.step === "form-opened").length, 1)
  assert.ok(events.some(e => e.step === "waiting"))
  assert.ok(events.some(e => e.step === "answered"))
  assert.equal(submissions.length, 1)
})

test("question wait timeout falls back to paused, nothing submitted (Task 61)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = fixture(t,
    "<label>Preferred shift?<select required><option value=''>Choose</option><option>Day</option><option>Night</option></select></label>")
  deps.askUser = async () => null
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  assert.equal(proof.pending.kind, "question")
  assert.deepEqual(submissions, [])
})

test("cover letter field asks same-page instead of submitting without it (Task 61)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions, visits } = fixture(t,
    "<label>Cover Letter<input id='cover_letter' type='file'></label>")
  let asked: string[] = []
  deps.askUser = async questions => {
    asked = questions.map(q => q.text)
    return questions.map(q => ({ question: q.text, answer: "Dear team, I build with React and Node." }))
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.ok(asked.some(q => /cover letter/i.test(q)), JSON.stringify(asked))
  assert.equal(visits(), 1)
  assert.equal(submissions.length, 1)
})

test("per-job cover letter is generated from profile and job, grounded (Task 64)", async t => {
  const letter = generateCoverLetter(
    { userId: "candidate", fullName: "Sam Example", email: "sam@example.test",
      headline: "Full Stack Developer", skills: ["React", "Node.js", "Python"],
      summary: "I build web apps with React and Node", education: "BCA, Example College",
      location: "Gurugram", availability: "Immediate" },
    { ...request.job, company: "Acme", title: "Frontend Developer",
      description: "We need React and TypeScript experience", skills: ["React"] })
  assert.ok(letter)
  assert.match(letter!, /Dear Acme team/)
  assert.match(letter!, /Frontend Developer role at Acme/)
  assert.match(letter!, /React/)
  assert.doesNotMatch(letter!, /TypeScript|Python/)
  assert.match(letter!, /Sam Example/)
  // Too little profile data: no generation, agent asks instead.
  assert.equal(generateCoverLetter(request.profile, request.job), null)
})

test("generated cover letter uploads itself without asking; instruction overrides (Task 64)", async t => {
  if (!await hasBrowser(t)) return
  const rich: Application = { ...request,
    profile: { ...request.profile, headline: "Full Stack Developer",
      skills: ["React", "Node.js"], summary: "I build web apps with React and Node" },
    job: { ...request.job, company: "Acme", title: "Frontend Developer",
      description: "React role", skills: ["React"] } }
  const first = fixture(t, "<label>Cover Letter<input id='cover_letter' type='file'></label>")
  let asked = false
  first.deps.askUser = async () => { asked = true; return null }
  const proof = await apply(rich, first.deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.equal(asked, false)
  assert.equal(first.submissions.length, 1)
})

test("upload service hosts bypass route.fetch so XHR progress fires (Task 65)", () => {
  assert.equal(isUploadService("grnhse-prod-jben-us-west-2.s3.us-west-2.amazonaws.com"), true)
  assert.equal(isUploadService("storage.googleapis.com"), true)
  assert.equal(isUploadService("job-boards.greenhouse.io"), false)
  assert.equal(isUploadService("amazonaws.com.example.test"), false)
})

test("Greenhouse chip: input removed, filename shown, still submits (Task 65)", async t => {
  if (!await hasBrowser(t)) return
  // Real Greenhouse (Tailscale live): choosing a file removes the input,
  // shows a progress bar, then a filename chip. The old verify only
  // looked at the input, read blank, and paused "did not register".
  const rich: Application = { ...request,
    profile: { ...request.profile, headline: "Full Stack Developer",
      skills: ["React", "Node.js"], summary: "I build web apps with React and Node" },
    job: { ...request.job, company: "Acme", title: "Frontend Developer",
      description: "React role", skills: ["React"] } }
  const { deps, submissions } = fixture(t,
    '<div class="file-upload"><div class="label upload-label">Cover Letter*</div>' +
    '<div class="file-upload__wrapper"><label for="cover_letter">Attach</label>' +
    '<input id="cover_letter" type="file"></div></div>' +
    "<script>document.querySelector('#cover_letter').addEventListener('change', e => {" +
    "const name = e.target.files[0].name; const box = e.target.closest('.file-upload');" +
    "box.innerHTML = '<div class=\"label upload-label\">Cover Letter*</div>' +" +
    "'<div role=\"progressbar\" aria-valuenow=\"0\"></div>';" +
    "setTimeout(() => { box.innerHTML = '<div class=\"label upload-label\">Cover Letter*</div>' +" +
    "'<div>' + name + '</div>' }, 700) })</script>")
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(rich, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.equal(submissions.length, 1)
  assert.ok(events.some(e => /Cover Letter Cover_Letter\.txt — filename shown/.test(e)), events.join("\n"))
})

test("validationErrors names Resume/CV and Cover Letter required (Task 61)", async t => {
  if (!await hasBrowser(t)) return
  const { validationErrors } = await import("../src/form.ts")
  const page = await browser.newPage()
  await page.setContent(`<form>
    <div><label>Resume/CV *</label><div><button>Attach</button><input id="resume" type="file"><textarea></textarea></div>
    <div class="error">Resume/CV is required</div></div>
    <div><label>Cover Letter *</label><div><button>Attach</button><input id="cover_letter" type="file"></div>
    <div class="error">Cover Letter is required</div></div></form>`)
  const errors = await page.evaluate(validationErrors)
  await page.close()
  assert.ok(errors.some(e => /resume/i.test(e.label) && /required/i.test(e.message)), JSON.stringify(errors))
  assert.ok(errors.some(e => /cover letter/i.test(e.label)), JSON.stringify(errors))
})

test("tracker checks prove what was filled and that submit confirmed", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = fixture(t)
  const events: { step: string; label: string; detail?: string; screenshot?: string }[] = []
  deps.onEvent = (step, label, detail, screenshot) => events.push({ step, label, detail, screenshot })
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted")
  const pre = events.find(e => e.step === "check" && /Pre-submit check/.test(e.label))
  assert.ok(pre, "pre-submit check event emitted")
  assert.match(pre!.label, /4\/4 filled fields verified/)
  assert.match(pre!.detail!, /✓ Full name = Sam Example \(your profile\)/)
  assert.match(pre!.detail!, /✓ Email = sam@example\.test/)
  assert.match(pre!.detail!, /✓ Can you relocate\? = Yes \(your saved answer\)/)
  assert.match(pre!.detail!, /✓ Resume = resume\.pdf \(your uploaded resume\)/)
  const post = events.find(e => e.step === "check" && /Submit check/.test(e.label))
  assert.match(post!.label, /confirmation found/)
  assert.match(post!.detail!, /Application received!/)
  assert.ok(events.some(e => e.step === "screenshot" && e.screenshot?.startsWith("data:image/jpeg")))
})

test("no-request submit is exact Not submitted with check proof and a screenshot (Task 74)", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = fixture(t, "", "Thanks. Application not submitted.")
  const events: { step: string; label: string; detail?: string; screenshot?: string }[] = []
  deps.onEvent = (step, label, detail, screenshot) => events.push({ step, label, detail, screenshot })
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused")
  const post = events.find(e => e.step === "check" && /Submit check/.test(e.label))
  assert.match(post!.label, /NOT submitted, board received no submit request/)
  assert.ok(events.some(e => e.step === "screenshot" && /not submitted/.test(e.label) &&
    e.screenshot?.startsWith("data:image/jpeg")))
})

test("digit-start UUID id field fills (Playpower Linkedin Profile Link)", async t => {
  if (!await hasBrowser(t)) return
  // Ashby custom-question ids are UUIDs; Playpower's Linkedin field id
  // starts with a digit, so "#1978e947-..." was an invalid selector and
  // the required fill failed. Attribute-selector cssId must fill it.
  const { deps, submissions } = fixture(t,
    '<label for="1978e947-1234-4abc-9def-0123456789ab">Linkedin Profile Link *</label>' +
    '<input id="1978e947-1234-4abc-9def-0123456789ab" type="url" required>')
  const proof = await apply({ ...request, profile: { ...request.profile,
    links: ["https://www.linkedin.com/in/sam-example/"] } }, deps)
  assert.equal(proof.state, "submitted")
  assert.equal(submissions.length, 1)
})

test("cssId matches board ids that are not CSS-safe", () => {
  // Attribute selector: verbatim id, no CSS identifier rules. The
  // Playpower Ashby "Linkedin Profile Link" id is a UUID starting with
  // a digit - "#1978e947-..." is invalid CSS and the fill failed live.
  assert.equal(cssId("name"), '[id="name"]')
  assert.equal(cssId("field:email.1"), '[id="field:email.1"]')
  assert.equal(cssId("a[b]"), '[id="a[b]"]')
  assert.equal(cssId("1978e947-1234-4abc-9def-0123456789ab"),
    '[id="1978e947-1234-4abc-9def-0123456789ab"]')
  assert.equal(cssId('-9x"y'), '[id="-9x\\"y"]')
})

test("Gemini reads any confirmation wording, evidence must be verbatim on page", async t => {
  const realFetch = globalThis.fetch
  const realKey = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = "test-key"
  t.after(() => {
    globalThis.fetch = realFetch
    if (realKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = realKey
  })
  let verdict = { verdict: "submitted", evidence: "You're in! Our hiring team will review your profile" }
  globalThis.fetch = (async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(verdict) }] } }],
  }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch
  const signals = { formFields: 0, submitButton: false }
  // Wording no fixed phrase knows: AI understands it, quote is on page.
  assert.deepEqual(await geminiConfirmation(request.job,
    "You're in! Our hiring team will review your profile and reach out soon.", "/done", signals),
    { verdict: "submitted", evidence: verdict.evidence })
  // Hallucinated evidence (not on the page) can never become proof.
  verdict = { verdict: "submitted", evidence: "Application successfully received, reference 42" }
  assert.equal((await geminiConfirmation(request.job,
    "You're in! Our hiring team will review your profile and reach out soon.", "/done", signals))?.verdict,
    "unclear")
  // A page that says not submitted overrides any AI submitted verdict.
  verdict = { verdict: "submitted", evidence: "You're all set" }
  assert.equal((await geminiConfirmation(request.job,
    "You're all set. Application not submitted.", "/apply", signals))?.verdict, "unclear")
  // No key: AI step skipped, deterministic result stands.
  delete process.env.GEMINI_API_KEY
  assert.equal(await geminiConfirmation(request.job, "You're in!", "/done", signals), null)
})

test("agent submits when only AI understands the confirmation page", async t => {
  if (!await hasBrowser(t)) return
  const realFetch = globalThis.fetch
  const realKey = process.env.GEMINI_API_KEY
  process.env.GEMINI_API_KEY = "test-key"
  t.after(() => {
    globalThis.fetch = realFetch
    if (realKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = realKey
  })
  globalThis.fetch = (async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      verdict: "submitted",
      evidence: "You're in! Our hiring team will review your profile",
    }) }] } }],
  }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch
  const { deps } = fixture(t, "",
    "You're in! Our hiring team will review your profile and reach out soon.")
  const events: { step: string; label: string; detail?: string }[] = []
  deps.onEvent = (step, label, detail) => events.push({ step, label, detail })
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.match(proof.confirmation, /You're in!/)
  const post = events.find(e => e.step === "check" && /Submit check/.test(e.label))
  assert.match(post!.detail!, /AI read the page text/)
  assert.ok(events.some(e => e.step === "diagnostic" && /Gemini read the page/.test(e.label)))
})

test("board field errors after submit are refilled and resubmitted, not unconfirmed", async t => {
  if (!await hasBrowser(t)) return
  // Edge case: submit clicked, board does not submit and points out the
  // wrong/missing fields. Agent must refill exactly those and resubmit.
  const { deps } = setup(t)
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  deps.getBrowser = async () => browser
  let submits = 0
  const finalValues: string[] = []
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => {
      if (event.type() === "log") finalValues.push(event.text())
    })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <label>Expected salary<input id="salary" required></label>
      <button type="submit">Submit application</button></form>
      <script>
        let attempts = 0
        document.forms[0].addEventListener("submit", event => {
          event.preventDefault(); attempts++
          console.log("submit " + attempts)
          document.querySelectorAll(".field-error").forEach(e => e.remove())
          document.querySelectorAll("[aria-invalid]").forEach(e => e.removeAttribute("aria-invalid"))
          if (attempts === 1) {
            const name = document.querySelector("#name")
            name.value = ""; name.setAttribute("aria-invalid", "true")
            const nameError = document.createElement("div")
            nameError.className = "field-error"; nameError.textContent = "Full name is required"
            name.after(nameError)
            const salary = document.querySelector("#salary")
            salary.setAttribute("aria-invalid", "true")
            const salaryError = document.createElement("div")
            salaryError.className = "field-error"
            salaryError.textContent = "Please enter a valid number"
            salary.parentElement.append(salaryError)
            return
          }
          console.log(JSON.stringify([document.querySelector("#name").value,
            document.querySelector("#salary").value]))
          document.body.textContent = "Application received!"
        })
      </script>` })
  }
  const proof = await apply({ ...request, saved: [...request.saved,
    { userId: key.userId, question: "Expected salary", value: "₹6-10 LPA" }] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + " events=" + events.join(";"))
  assert.ok(finalValues.includes(JSON.stringify(["Sam Example", "600000"])), finalValues.join(","))
  assert.ok(events.some(e => /Board pointed out field errors — refilling and resubmitting/.test(e)),
    events.join(";"))
})

test("unfixable board field error pauses as a question for that field, not unconfirmed", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  let submits = 0
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    req.frame().page().on("console", event => { if (event.type() === "log") submits++ })
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <button type="submit">Submit application</button></form>
      <script>
        document.forms[0].addEventListener("submit", event => {
          event.preventDefault(); console.log("submit")
          document.querySelectorAll(".field-error").forEach(e => e.remove())
          document.querySelectorAll("[aria-invalid]").forEach(e => e.removeAttribute("aria-invalid"))
          const email = document.querySelector("#email")
          email.setAttribute("aria-invalid", "true")
          if (!document.querySelector(".field-error")) {
            const error = document.createElement("div")
            error.className = "field-error"
            error.textContent = "This email domain is not allowed"
            email.parentElement.append(error)
          }
        })
      </script>` })
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.equal(proof.pending.kind, "question")
  assert.match(proof.pending.text, /email/i)
  // One refill + resubmit, then it asks instead of looping.
  assert.equal(submits, 2)
})

test("answered field flagged again: same question never asked twice", async t => {
  if (!await hasBrowser(t)) return
  // User answers Father name same-page, board keeps rejecting it.
  // Agent must not ask the same question again - exact review pause.
  const { deps } = setup(t)
  deps.getBrowser = async () => browser
  let fatherAsks = 0
  deps.askUser = async questions => questions.map(q => {
    if (/father/i.test(q.text)) fatherAsks++
    return { question: q.text, answer: "Ramesh Example" }
  })
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.url() !== request.job.applyUrl || req.method() !== "GET") return route.abort()
    await route.fulfill({ contentType: "text/html", body: `<!doctype html><form method="post">${standard}
      <label>Father name<input id="father" required></label>
      <button type="submit">Submit application</button></form>
      <script>
        document.forms[0].addEventListener("submit", event => {
          event.preventDefault()
          document.querySelectorAll(".field-error").forEach(e => e.remove())
          const father = document.querySelector("#father")
          father.setAttribute("aria-invalid", "true")
          const error = document.createElement("div")
          error.className = "field-error"
          error.textContent = "Father name is not accepted"
          father.parentElement.append(error)
        })
      </script>` })
  }
  const proof = await apply(request, deps)
  assert.equal(fatherAsks, 1, JSON.stringify(proof))
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.equal(proof.pending.kind, "review")
  assert.match(proof.pending.text, /same question will not be asked again/)
})

test("submit network classification proves accepted, rejected, captcha (Task 67)", async () => {
  const { classifySubmitResponse, isSubmitRequest } = await import("../src/index.ts")
  assert.equal(classifySubmitResponse(201, "application/json",
    JSON.stringify({ success: true, application_id: 42 })).verdict, "submitted")
  assert.equal(classifySubmitResponse(302, "text/html", "",
    "/tailscale/jobs/4766344005/confirmation").verdict, "submitted")
  const rejected = classifySubmitResponse(422, "application/json",
    JSON.stringify({ errors: [{ message: "Resume/CV is required for sam@example.test" }] }))
  assert.equal(rejected.verdict, "not_submitted")
  assert.match(rejected.reason, /HTTP 422/)
  assert.match(rejected.reason, /Resume\/CV is required/)
  assert.doesNotMatch(rejected.reason, /sam@example\.test/)
  assert.equal(classifySubmitResponse(200, "application/json",
    JSON.stringify({ message: "There was a problem verifying this submission with CAPTCHA." })).verdict,
    "not_submitted")
  assert.equal(classifySubmitResponse(200, "text/html", "<form>still here</form>").verdict, "unclear")
  assert.ok(isSubmitRequest("POST", "https://job-boards.greenhouse.io/tailscale/jobs/4766344005/applications"))
  assert.ok(!isSubmitRequest("GET", "https://job-boards.greenhouse.io/tailscale/jobs/4766344005"))
  assert.ok(!isSubmitRequest("POST", "https://bucket.s3.amazonaws.com/resume"))
})

test("validation banner anywhere on page is found (Task 67)", async t => {
  if (!await hasBrowser(t)) return
  const { validationErrors, pageAlerts } = await import("../src/form.ts")
  const page = await browser.newPage()
  await page.setContent(`<div class="banner error">Please correct the highlighted fields before submitting.</div>
    <form><label>Email<input id="email" type="email" value="sam@example.test"></label>
    <div style="height:2000px"></div><button type="submit">Submit application</button></form>`)
  const errors = await page.evaluate(validationErrors)
  const alerts = await page.evaluate(pageAlerts)
  await page.close()
  assert.ok(errors.some(e => /correct the highlighted/.test(e.message)), JSON.stringify(errors))
  assert.ok(alerts.some(a => /correct the highlighted/.test(a)), JSON.stringify(alerts))
})

test("multi-step wizard: Next step fills, final step submits (Task 73 audit)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form method="post">
      <div id="step1">
        <label>Full name *<input id="name" required></label>
        <label>Email<input id="email" type="email" required></label>
        <button type="button" id="next">Next</button>
      </div>
      <div id="step2" style="display:none">
        <label>Can you relocate?<select id="move" required>
          <option value="">Choose</option><option value="n">No</option><option value="y">Yes</option>
        </select></label>
        <label>Resume<input id="cv" type="file" required></label>
        <button type="submit">Submit application</button>
      </div>
    </form>
    <script>
      document.querySelector("#next").onclick = () => {
        if (!document.querySelector("#name").value || !document.querySelector("#email").value) return
        document.querySelector("#step1").style.display = "none"
        document.querySelector("#step2").style.display = "block"
      }
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value, document.querySelector("#move").value,
          document.querySelector("#cv").files[0].name]))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(submissions,
    [JSON.stringify(["Sam Example", "sam@example.test", "y", "resume.pdf"])])
})

test("every design: date/range/multi-select/rich-text/custom choices, honeypot + hidden login + cookie banner ignored (Task 73 audit)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <div class="cookie-consent" style="position:fixed;inset:0;background:#fff;z-index:9">
      <p>We use cookies.</p><button id="reject">Reject all</button>
    </div>
    <div style="opacity:0;position:absolute;left:-9999px">
      <label>Password<input type="password"></label>
    </div>
    <form method="post">
      <label>Full name *<input id="name" required></label>
      <label>Email<input id="email" type="email" required></label>
      <label>Date of birth *<input id="dob" type="date" required></label>
      <label>Frontend rating *<input id="rating" type="range" min="1" max="5" required></label>
      <label>Skills *<select id="skills" multiple required>
        <option>React</option><option>Node</option><option>Python</option>
      </select></label>
      <div role="radiogroup" aria-label="Can you relocate?">
        <div role="radio" aria-checked="false" tabindex="0">Yes</div>
        <div role="radio" aria-checked="false" tabindex="0">No</div>
      </div>
      <div role="checkbox" aria-checked="false" tabindex="0"
        aria-label="I agree to the privacy policy">I agree to the privacy policy</div>
      <label>Cover letter</label>
      <div id="cover" contenteditable="true" aria-label="Cover letter"></div>
      <label>Resume<input id="cv" type="file" required></label>
      <input name="website" style="position:absolute;left:-9999px;width:200px;height:30px">
      <button type="submit">Submit application</button>
    </form>
    <script>
      document.querySelector("#reject").onclick = () =>
        document.querySelector(".cookie-consent").remove()
      document.querySelectorAll("[role=radio]").forEach(el => el.onclick = () => {
        document.querySelectorAll("[role=radio]").forEach(o =>
          o.setAttribute("aria-checked", String(o === el)))
      })
      document.querySelector("[role=checkbox]").onclick = event =>
        event.currentTarget.setAttribute("aria-checked", "true")
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([
          document.querySelector("#dob").value,
          document.querySelector("#rating").value,
          [...document.querySelector("#skills").selectedOptions].map(o => o.label),
          document.querySelector("[role=radio][aria-checked=true]")?.textContent,
          document.querySelector("[role=checkbox]").getAttribute("aria-checked"),
          document.querySelector("#cover").textContent.trim(),
          document.querySelector("#cv").files[0].name]))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const req: Application = { ...request, saved: [
    { userId: key.userId, question: "Can you relocate?", value: "Yes" },
    { userId: key.userId, question: "Date of birth", value: "07/08/2005" },
    { userId: key.userId, question: "Frontend rating", value: "4" },
    { userId: key.userId, question: "Skills", value: "React, Node" },
    { userId: key.userId, question: "Instruction: cover letter",
      value: "Cover letter: I build full stack products." },
  ] }
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply(req, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions, [JSON.stringify(["2005-08-07", "4",
    ["React", "Node"], "Yes", "true",
    "I build full stack products.", "resume.pdf"])])
})

test("resume accept mismatch pauses exactly, nothing uploaded or submitted (Task 73 audit)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form method="post">${standard.replace('id="cv" type="file"',
      'id="cv" type="file" accept=".docx"')}
      <button type="submit">Submit application</button></form>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.equal(proof.pending.kind, "resume")
  assert.match(proof.pending.text, /\.docx/)
  assert.deepEqual(submissions, [])
})

test("field value normalization + accept matching (Task 73 audit)", async () => {
  const { normalizeFieldValue, acceptsFile } = await import("../src/index.ts")
  assert.equal(normalizeFieldValue("date", "7 Aug 2005"), "2005-08-07")
  assert.equal(normalizeFieldValue("date", "07/08/2005"), "2005-08-07")
  assert.equal(normalizeFieldValue("month", "Aug 2026"), "2026-08")
  assert.equal(normalizeFieldValue("time", "6:05 pm"), "18:05")
  assert.equal(normalizeFieldValue("range", "4 / 5"), "4")
  assert.equal(normalizeFieldValue("number", "5 LPA"), "5")
  assert.equal(acceptsFile(".pdf,.docx", "resume.pdf", "application/pdf"), true)
  assert.equal(acceptsFile(".docx", "resume.pdf", "application/pdf"), false)
  assert.equal(acceptsFile("application/pdf", "resume.pdf", "application/pdf"), true)
  assert.equal(acceptsFile(undefined, "resume.pdf", "application/pdf"), true)
})

test("embedded iframe form opens directly and submits (Task 73 audit)", async t => {
  if (!await hasBrowser(t)) return
  const { deps } = setup(t)
  const submissions: string[] = []
  let listening = false
  deps.getBrowser = async () => browser
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.method() !== "GET") return route.abort()
    if (!listening) { listening = true
      req.frame().page().on("console", event => {
        if (event.type() === "log") submissions.push(event.text()) }) }
    if (req.url().includes("embed=1"))
      return route.fulfill({ contentType: "text/html",
        body: `<!doctype html><form method="post">${standard}
          <button type="submit">Submit application</button></form>
          <script>document.forms[0].addEventListener("submit", event => {
            event.preventDefault()
            console.log(document.querySelector("#name").value)
            document.body.textContent = "Application received!" })</script>` })
    return route.fulfill({ contentType: "text/html",
      body: `<!doctype html><h1>Careers</h1>
        <iframe src="https://jobs.lever.co/fixture/123/apply?embed=1"></iframe>` })
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(submissions, ["Sam Example"])
})

test("closed job page pauses exactly, no retry loop (Task 73 audit)", async t => {
  if (!await hasBrowser(t)) return
  const { deps, submissions } = customFixture(t,
    `<!doctype html><h1>Developer</h1><p>This position has been filled.</p>`)
  const proof = await apply(request, deps)
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.match(proof.pending.text, /closed or the position is filled/)
  assert.deepEqual(submissions, [])
})

test("captcha appears: agent stops at once, screenshot proof, nothing submitted (Task 78)", async t => {
  if (!await hasBrowser(t)) return
  // Mayank 30 Dec 2026: live photo view removed. Captcha aate hi agent
  // band, captcha screenshot tracker me, Open official form se user khud
  // official form bharke captcha solve karke submit karega.
  const { deps, submissions } = fixture(t,
    '<div class="h-captcha"><iframe title="hCaptcha challenge" ' +
    'src="https://newassets.hcaptcha.com/captcha/v1/challenge" style="width:300px;height:70px;border:0"></iframe></div>')
  const events: string[] = []
  deps.onEvent = (step, label, detail, screenshot) => {
    events.push(step + " " + label + " " + (detail ?? "") + (screenshot ? " [shot]" : ""))
  }
  const started = Date.now()
  const proof = await apply(request, deps)
  assert.ok(Date.now() - started < 20_000, "agent must stop, not hold the page open")
  assert.equal(proof.state, "paused", JSON.stringify(proof))
  assert.equal(proof.state === "paused" && proof.pending.kind, "captcha")
  assert.match(proof.state === "paused" ? proof.pending.text : "", /Complete the CAPTCHA on the company board/)
  assert.equal(submissions.length, 0)
  assert.ok(events.some(e => e.startsWith("screenshot ") && e.includes("[shot]")), events.join(" | "))
  assert.ok(!events.some(e => e.startsWith("takeover ")), events.join(" | "))
})

test("newsletter email box ignored, Apply again followed to real form (Task 96)", async t => {
  if (!await hasBrowser(t)) return
  // 31 Dec 2026 screenshots: description page, "Apply again" button,
  // footer "LATEST JOBS / Receive an email every week" + Subscribe.
  // Agent filled the newsletter box ("Invalid email address") instead
  // of following Apply again to the real form above.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <h1>Software Engineer</h1><p>Build products with us.</p>
    <button id="again" type="button">Apply again</button>
    <form id="app" method="post" style="display:none">${standard}
      <button type="submit">Submit application</button></form>
    <footer><h2>LATEST JOBS</h2>
      <p>Receive an email every week with new jobs.</p>
      <form id="news"><input id="news-email" type="email">
      <button type="submit">Subscribe</button></form>
      <p>By subscribing, you agree to our privacy policy and Terms</p>
    </footer>
    <script>
      document.querySelector("#again").onclick = () => {
        document.querySelector("#app").style.display = "block"
        document.querySelector("#again").remove()
      }
      document.querySelector("#news").addEventListener("submit", event => {
        event.preventDefault(); console.log("NEWSLETTER-SUBMITTED") })
      document.querySelector("#app").addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#email").value,
          document.querySelector("#news-email").value,
          document.querySelector("#cv").files[0].name]))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const events: string[] = []
  deps.onEvent = (step, label, detail, screenshot) =>
    events.push(step + " " + label + " " + (detail ?? "") + (screenshot ? " [shot]" : ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions,
    [JSON.stringify(["Sam Example", "sam@example.test", "", "resume.pdf"])])
  assert.ok(events.some(e => e.includes("Apply button followed") && e.includes("Apply again")),
    events.join("\n"))
  assert.ok(events.some(e => e.startsWith("screenshot ") && e.includes("[shot]")), events.join("\n"))
})

test("Apply Now target=_blank followed in same tab to the form (Task 98)", async t => {
  if (!await hasBrowser(t)) return
  // 31 Dec 2026 Arbeitnow/Alassio screenshot: long description page,
  // only route to the form is an "Apply Now" external link
  // (target=_blank) above Job recommendations + footer newsletter.
  // Agent clicked it, the one-tab guard closed the new tab, agent
  // stayed on the description and paused "No application form was
  // found". The href must be followed in THIS tab.
  const { deps, submissions } = customFixture(t, "")
  const formUrl = "https://jobs.lever.co/fixture/123/application"
  let listening = false
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.method() !== "GET") return route.abort()
    if (!listening) { listening = true
      req.frame().page().on("console", event => {
        if (event.type() === "log") submissions.push(event.text()) }) }
    if (req.url() === request.job.applyUrl)
      return route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <h1>Software Engineer</h1><p>Alassio recherche son prochain Software Engineer.</p>
        <a href="${formUrl}" target="_blank" rel="noopener">Apply Now \u2197</a>
        <button type="button">Share</button>
        <footer><h2>LATEST JOBS</h2><p>Receive an email every week with new jobs.</p>
        <form><input type="email"><button type="submit">Subscribe</button></form></footer>` })
    if (req.url() === formUrl)
      return route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <form method="post">${standard}
        <button type="submit">Submit application</button></form>
        <script>document.forms[0].addEventListener("submit", event => {
          event.preventDefault()
          console.log(JSON.stringify([document.querySelector("#name").value,
            document.querySelector("#email").value,
            document.querySelector("#cv").files[0].name]))
          document.body.textContent = "Application received!" })</script>` })
    return route.abort()
  }
  const events: string[] = []
  deps.onEvent = (step, label, detail, screenshot) =>
    events.push(step + " " + label + " " + (detail ?? "") + (screenshot ? " [shot]" : ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions,
    [JSON.stringify(["Sam Example", "sam@example.test", "resume.pdf"])])
  assert.ok(events.some(e => e.includes("Apply button followed") && e.includes("Apply Now")),
    events.join("\n"))
  assert.ok(events.some(e => e.startsWith("screenshot ") && e.includes("[shot]")), events.join("\n"))
})

test("Apply button window.open captured and followed, no-form pause shots page (Task 98)", async t => {
  if (!await hasBrowser(t)) return
  // JS Apply button that window.open()s the form: the one-tab guard
  // nulls window.open, so the click did nothing and the agent paused
  // no-form. Capture the URL and follow it in this tab.
  const { deps, submissions } = customFixture(t, "")
  const formUrl = "https://jobs.lever.co/fixture/123/application"
  let listening = false
  deps.serveOffline = async route => {
    const req = route.request()
    if (req.method() !== "GET") return route.abort()
    if (!listening) { listening = true
      req.frame().page().on("console", event => {
        if (event.type() === "log") submissions.push(event.text()) }) }
    if (req.url() === request.job.applyUrl)
      return route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <h1>Software Engineer</h1><p>Description only, form behind the button.</p>
        <button type="button" onclick="window.open('${formUrl}', '_blank')">Apply now</button>` })
    if (req.url() === formUrl)
      return route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <form method="post">${standard}
        <button type="submit">Submit application</button></form>
        <script>document.forms[0].addEventListener("submit", event => {
          event.preventDefault()
          console.log(JSON.stringify([document.querySelector("#name").value]))
          document.body.textContent = "Application received!" })</script>` })
    return route.abort()
  }
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(submissions, [JSON.stringify(["Sam Example"])])

  // And where the agent truly stops with no form and no Apply route,
  // the pause still leaves screenshot proof of that exact page.
  const stuck = customFixture(t, `<!doctype html>
    <h1>Software Engineer</h1><p>Applications by post only.</p>
    <iframe src="https://example.test/widget"></iframe>`)
  const events: string[] = []
  stuck.deps.onEvent = (step, label, detail, screenshot) =>
    events.push(step + " " + label + " " + (detail ?? "") + (screenshot ? " [shot]" : ""))
  const paused = await apply(request, stuck.deps)
  assert.equal(paused.state, "paused", JSON.stringify(paused))
  assert.match(paused.state === "paused" ? paused.pending.text : "",
    /No application form was found/)
  assert.ok(events.some(e => e.startsWith("screenshot ") && e.includes("[shot]") &&
    e.includes("No application form was found")), events.join("\n"))
})

test("cookie popup over email+terms gate dismissed, multi-step continues (Task 96)", async t => {
  if (!await hasBrowser(t)) return
  // 31 Dec 2026 screenshot: "You don't need to have an account" email
  // gate + "I agree with the terms and conditions" checkbox, covered
  // by a "Your Cookie Choices" ACCEPT/DECLINE popup whose container
  // has no cookie class/id. Agent stalled behind it. Continue is
  // type=submit (multi-step), not the final submit.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <div id="gate">
      <h1>You don't need to have an account</h1>
      <form method="post">
        <label>Email Address *<input id="email" type="email" required></label>
        <label><input id="terms" type="checkbox" required>
          I agree with the terms and conditions *</label>
        <button type="submit" id="cont">Continue</button>
      </form>
    </div>
    <form id="app" method="post" style="display:none">
      <label>Full name *<input id="name" required></label>
      <label>Resume<input id="cv" type="file" required></label>
      <button type="submit">Submit application</button>
    </form>
    <div id="popup" style="position:fixed;inset:0;background:#fff;z-index:9">
      <p>Your Cookie Choices. We use cookies to ensure the fast, reliable
      and secure operation of this website. Click "Accept" to agree to
      the related personal data processing activities.</p>
      <button id="accept">ACCEPT</button><button id="decline">DECLINE</button>
    </div>
    <script>
      const close = choice => () => {
        console.log("COOKIE-" + choice)
        document.querySelector("#popup").remove() }
      document.querySelector("#accept").onclick = close("ACCEPT")
      document.querySelector("#decline").onclick = close("DECLINE")
      document.querySelector("#gate form").addEventListener("submit", event => {
        event.preventDefault()
        if (!document.querySelector("#email").value ||
            !document.querySelector("#terms").checked) return
        document.querySelector("#gate").style.display = "none"
        document.querySelector("#app").style.display = "block"
      })
      document.querySelector("#app").addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([document.querySelector("#name").value,
          document.querySelector("#cv").files[0].name]))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const events: string[] = []
  deps.onEvent = (step, label, detail, screenshot) =>
    events.push(step + " " + label + " " + (detail ?? "") + (screenshot ? " [shot]" : ""))
  const proof = await apply(request, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(submissions,
    ["COOKIE-DECLINE", JSON.stringify(["Sam Example", "resume.pdf"])])
  assert.ok(events.some(e => e.includes("Overlay dismissed")), events.join("\n"))
  assert.ok(events.some(e => e.startsWith("screenshot ") && e.includes("[shot]")), events.join("\n"))
})

test("registrable domain: same-site API writes, no co.in collisions (Task 99)", () => {
  assert.equal(registrableDomain("careers.example.com"), "example.com")
  assert.equal(registrableDomain("api.careers.example.com"), "example.com")
  assert.equal(registrableDomain("jobs.example.co.in"), "example.co.in")
  assert.notEqual(registrableDomain("jobs.other.co.in"),
    registrableDomain("jobs.example.co.in"))
  assert.equal(registrableDomain("jobs.lever.co"), "lever.co")
})

test("Zoho validation errors: rec-form ids and Board message are never questions", async t => {
  if (!await hasBrowser(t)) return
  // 1 Jan 2027 4 PM screenshot: tracker asked
  // "rec-form_696108000000063542", "Board message", "Board message".
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(`<!doctype html><form><table>
    <tr><td>First Name *</td><td><input name="rec-form_696108000000063542" type="text">
      <div class="error">First Name cannot be empty</div></td></tr>
    <tr><td>Mobile *</td><td><input name="rec-form_696108000000528043" type="tel" value="123">
      <div class="error">Please enter a valid Mobile</div></td></tr>
    <tr><td>Willing to Work Abroad *</td><td>
      <select name="rec-form_696108000000063580"><option value="">-None-</option>
      <option value="Yes">Yes</option></select>
      <div class="error">Willing to Work Abroad cannot be empty</div></td></tr>
    </table>
    <div class="error">Please accept Terms &amp; Conditions</div>
    <div class="banner error">Something went wrong, please try again</div>
    </form>`)
  const errors = await page.evaluate(validationErrors)
  const labels = errors.map(e => e.label)
  assert.ok(labels.includes("First Name"), JSON.stringify(errors))
  assert.ok(labels.includes("Mobile"), JSON.stringify(errors))
  assert.ok(labels.includes("Willing to Work Abroad"), JSON.stringify(errors))
  assert.ok(!labels.some(l => /rec[-_]form|\d{6,}|board message/i.test(l)),
    JSON.stringify(errors))
})


test("normalize: Zoho salary and mobile formats become plain numbers", () => {
  assert.equal(normalizeFieldValue("text", "₹25,000/month", "Current Salary"), "25000")
  assert.equal(normalizeFieldValue("text", "25000/month", "Current Salary"), "25000")
  assert.equal(normalizeFieldValue("text", "5 LPA", "Expected Salary"), "500000")
  assert.equal(normalizeFieldValue("tel", "+91 8875705668", "Mobile"), "8875705668")
})

test("Sisco screenshot 2 Jan: shifted values, No Passport expiry, instruction to Gemini", async t => {
  if (!await hasBrowser(t)) return
  delete process.env.GEMINI_API_KEY
  // Live screenshot: Current Location held the phone number,
  // Passport Expiry + Current Salary held "No Passport", mobile
  // stayed +1, Willing/Passport dropdowns -None-, Terms unticked,
  // and the user's instruction never reached Gemini.
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">
      <div class="field"><div class="label">First Name *</div>
        <input name="rec-form_1" type="text"></div>
      <div class="field"><div class="label">Email *</div>
        <input name="rec-form_2" type="email"></div>
      <div class="field"><div class="label">Mobile *</div>
        <div class="row"><select name="country" aria-label="Country code">
          <option value="US">United States (+1)</option>
          <option value="IN">India (+91)</option>
          <option value="GB">United Kingdom (+44)</option>
          <option value="AE">UAE (+971)</option>
          <option value="SG">Singapore (+65)</option>
          <option value="AU">Australia (+61)</option></select>
          <input name="rec-form_3" type="tel"></div></div>
      <div class="field"><div class="label">Current Location *</div>
        <input name="rec-form_4" type="text"></div>
      <div class="field"><div class="label">Willing to Work Abroad *</div>
        <select name="rec-form_5"><option value="">-None-</option>
          <option>Yes</option><option>No</option></select></div>
      <div class="field"><div class="label">Passport Status *</div>
        <select name="rec-form_6"><option value="">-None-</option>
          <option>Have Passport</option><option>No Passport</option></select></div>
      <div class="field"><div class="label">Passport Expiry Date</div>
        <input name="rec-form_7" type="text"></div>
      <div class="field"><div class="label">Current Salary</div>
        <span>₹</span><input name="rec-form_8" type="text"></div>
      <div class="field"><div class="label">Terms &amp; Conditions *</div>
        <label><input name="rec-form_9" type="checkbox">
          By submitting this application, I agree to the Terms and Conditions.</label></div>
      <div class="field"><div class="label">Resume *</div>
        <input name="rec-form_10" type="file"></div>
      <button type="submit">Submit Application</button>
    </form>
    <script>
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        console.log(JSON.stringify([...document.querySelectorAll("input, select")].map(
          el => el.type === "file" ? el.files[0].name
            : el.type === "checkbox" ? String(el.checked) : el.value)))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const events: string[] = []
  deps.onEvent = (step, label, detail) => events.push(step + " " + label + " " + (detail ?? ""))
  const proof = await apply({ ...request, profile: { ...request.profile,
    firstName: "Sam", phone: "+91 8875705668", location: "Gurugram, Haryana",
    currentCtc: "25000", willingToRelocate: "Yes",
    passportStatus: "No Passport" },
    saved: [
      { userId: key.userId, question: "Current Location", value: "8875705668" },
      { userId: key.userId, question: "Current Salary", value: "No Passport" },
      { userId: key.userId,
        question: "Instruction: Fixture — Developer",
        value: "agent ko fields samajh nahi aa raha profile dekh kar batao kidhar kya jawab dena hai" },
    ] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof) + "\n" + events.join("\n"))
  assert.deepEqual(asked, [])
  // Instruction reached the Gemini path with screenshot; no key in
  // this test env, so tracker must say exactly that, never silence.
  assert.ok(events.some(e => /Tumhari instruction Gemini ko gayi/.test(e)), events.join("\n"))
  assert.ok(events.some(e => /Gemini API check.*GEMINI_API_KEY is not set/.test(e)), events.join("\n"))
  assert.ok(events.some(e => /Gemini ka jawab nahi aaya/.test(e)), events.join("\n"))
  assert.deepEqual(submissions, [JSON.stringify(
    ["Sam", "sam@example.test", "IN", "8875705668", "Gurugram, Haryana",
     "Yes", "No Passport", "", "25000", "true", "resume.pdf"])])
})

test("Zoho board overwrite: phone in Current Location refilled planned, not asked", async t => {
  if (!await hasBrowser(t)) return
  delete process.env.GEMINI_API_KEY
  // Board autofill overwrites Current Location with the phone after
  // filling, and first submit flags Mobile while inserting a search
  // input that shifts control indexes (Zoho live 2 Jan 2027).
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">
      <div class="field"><div class="label">First Name *</div>
        <input name="f1" type="text"></div>
      <div class="field"><div class="label">Email *</div>
        <input name="f2" type="email"></div>
      <div class="field"><div class="label">Mobile *</div>
        <input name="f3" type="tel"></div>
      <div class="field"><div class="label">Current Location *</div>
        <input name="f4" type="text"></div>
      <div class="field"><div class="label">Resume *</div>
        <input name="f5" type="file"></div>
      <div class="error" id="mobile-error" hidden>Please enter a valid Mobile</div>
      <button type="submit">Submit Application</button>
    </form>
    <script>
      let submits = 0
      document.querySelector("input[name=f5]").addEventListener("change", () => {
        // Resume-parse autofill clobbers location with the phone.
        document.querySelector("input[name=f4]").value = "8875705668"
      })
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault()
        submits++
        if (submits === 1) {
          const search = document.createElement("input")
          search.type = "text"; search.placeholder = "Search country"
          document.forms[0].prepend(search)
          document.getElementById("mobile-error").hidden = false
          return
        }
        console.log(JSON.stringify([...document.querySelectorAll("input")]
          .map(el => el.type === "file" ? el.files[0].name : el.value)))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const proof = await apply({ ...request, profile: { ...request.profile,
    firstName: "Sam", phone: "+91 8875705668",
    location: "Gurugram, Haryana" }, saved: [] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [])
  const last = JSON.parse(submissions.at(-1)!) as string[]
  assert.ok(last.includes("8875705668"), JSON.stringify(last))
  assert.ok(last.includes("Gurugram, Haryana"), JSON.stringify(last))
  assert.equal(last.filter(v => v === "8875705668").length, 1,
    JSON.stringify(last))
})

test("Zoho validation: Mobile/Willing/Passport/Terms refilled from profile, not asked", async t => {
  if (!await hasBrowser(t)) return
  delete process.env.GEMINI_API_KEY
  const { deps, submissions } = customFixture(t, `<!doctype html>
    <form id="application-form" method="post">
      <div class="field"><div class="label">First Name *</div><input name="f1" type="text"></div>
      <div class="field"><div class="label">Email *</div><input name="f2" type="email"></div>
      <div class="field"><div class="label">Mobile *</div>
        <select name="country" aria-label="Country code">
          <option value="US">United States (+1)</option>
          <option value="IN">India (+91)</option></select>
        <input name="f3" type="tel"></div>
      <div class="field"><div class="label">Willing to Work Abroad *</div>
        <select name="f5"><option value="">-None-</option><option>Yes</option><option>No</option></select></div>
      <div class="field"><div class="label">Passport Status *</div>
        <select name="f6"><option value="">-None-</option><option>Have Passport</option><option>No Passport</option></select></div>
      <div class="field"><div class="label">Terms &amp; Conditions *</div>
        <label><input name="f9" type="checkbox"> I agree to the Terms and Conditions.</label></div>
      <div class="field"><div class="label">Resume *</div><input name="f10" type="file"></div>
      <div class="error" hidden>Please enter a valid Mobile</div>
      <div class="error" hidden>Willing to Work Abroad cannot be empty</div>
      <div class="error" hidden>Passport Status cannot be empty</div>
      <div class="error" hidden>Terms &amp; Conditions cannot be empty</div>
      <button type="submit">Submit Application</button>
    </form>
    <script>
      let submits = 0
      document.forms[0].addEventListener("submit", event => {
        event.preventDefault(); submits++
        if (submits === 1) {
          document.querySelector("[name=country]").value = "US"
          document.querySelector("[name=f5]").value = ""
          document.querySelector("[name=f6]").value = ""
          document.querySelector("[name=f9]").checked = false
          document.querySelectorAll(".error").forEach(e => e.hidden = false)
          return
        }
        console.log(JSON.stringify([...document.querySelectorAll("input, select")].map(
          el => el.type === "file" ? el.files[0].name
            : el.type === "checkbox" ? String(el.checked) : el.value)))
        document.body.textContent = "Application received!"
      })
    </script>`)
  const asked: string[] = []
  deps.askUser = async questions => {
    asked.push(...questions.map(q => q.text))
    return questions.map(q => ({ question: q.text, answer: "Yes" }))
  }
  const proof = await apply({ ...request, profile: { ...request.profile,
    firstName: "Sam", phone: "8875705668", preferredCities: ["Chennai"],
    passportStatus: "No Passport" }, saved: [] }, deps)
  assert.equal(proof.state, "submitted", JSON.stringify(proof))
  assert.deepEqual(asked, [])
  const last = JSON.parse(submissions.at(-1)!) as string[]
  assert.ok(last.includes("IN") && last.includes("8875705668"), JSON.stringify(last))
  assert.ok(last.includes("Yes") && last.includes("No Passport"), JSON.stringify(last))
  assert.ok(last.includes("true"), JSON.stringify(last))
})
