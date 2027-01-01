// Official-form autofill (Mayank, 30 Dec 2026). Task 76 put the
// agent's fields in URL parameters and called it "Open filled form" —
// live on Lever the form opened EMPTY: boards ignore those parameters.
// Real fix: a one-click autofill bookmarklet (drag to the bookmarks
// bar once, click it on the official form) plus a copy-script
// fallback. The script runs in the user's own browser on the official
// form, fills fields from the signed-in owner's profile + saved
// answers by label/name matching, shows exactly what it filled, and
// never submits, never touches CAPTCHA/OTP/password/file fields.
// The resume file still cannot travel in a link or script — the user
// downloads it from the tracker and uploads it on that form.
import { protectedQuestion } from "@jobsmith/core"

export interface PrefillProfile {
  name?: string | null; email?: string | null; phone?: string | null
  location?: string | null; links?: string[] | null
  resumeFileName?: string | null
  expectedCtc?: string | null; availability?: string | null
  workAuthorization?: string | null; sponsorshipRequired?: string | null
  willingToRelocate?: string | null; noticePeriod?: string | null
  currentCtc?: string | null; gender?: string | null
  disabilityStatus?: string | null; veteranStatus?: string | null
  yearsExperience?: number | null; skills?: string[] | null; workMode?: string | null
}
export interface PrefilledLink {
  // Plain official apply URL. It opens EMPTY — fields are filled by
  // running the `bookmarklet` on that page, not by the link.
  url: string; board: string; fields: string[]
  resumeFileName: string | null
  bookmarklet: string
  // True only for known boards whose form Jobsmith can open filled
  // inside the tracker iframe. Extension + bookmarklet work on ANY
  // https official form (company sites included, 31 Dec 2026: they
  // vanished on non-board jobs because prefilled was null there).
  filledFormHere: boolean
}

const BOARDS: { host: RegExp; board: string }[] = [
  { host: /(^|\.)lever\.co$/i, board: "Lever" },
  { host: /(^|\.)greenhouse\.io$/i, board: "Greenhouse" },
  { host: /(^|\.)ashbyhq\.com$/i, board: "Ashby" },
  { host: /(^|\.)workable\.com$/i, board: "Workable" },
  { host: /(^|\.)smartrecruiters\.com$/i, board: "SmartRecruiters" },
  { host: /(^|\.)recruitee\.com$/i, board: "Recruitee" },
  { host: /(^|\.)headcountlabs\.com$/i, board: "Headcount" },
]

export function boardForUrl(url: URL): string | null {
  return BOARDS.find(b => b.host.test(url.hostname))?.board ?? null
}

function savedValue(saved: { question: string; value: string }[],
  pattern: RegExp): string {
  return saved.find(item => pattern.test(item.question))?.value.trim() ?? ""
}

interface AutofillRule { label: string; value: string; match: string; not?: string }

// The script body. Written as a plain string so the exact same code
// is the bookmarklet, the copy-script, and what the fixture test runs.
// DOM surface is deliberately small: querySelectorAll inputs, label
// lookup, native value setter + input/change events (React boards),
// select/radio/checkbox option matching, and a summary banner.
const AUTOFILL_BODY = `
var DATA = __DATA__;
function norm(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function labelOf(el,optionOnly){
  var parts=[];
  if(optionOnly){
    var w=el.closest?el.closest("label"):null;
    if(w)parts.push(w.textContent);
    parts.push(el.getAttribute&&el.getAttribute("aria-label"));
    parts.push(el.value);
    return parts.filter(Boolean).join(" ");
  }
  if(el.id){var l=document.querySelector('label[for="'+el.id+'"]');if(l)parts.push(l.textContent)}
  var labelledBy=el.getAttribute&&el.getAttribute("aria-labelledby");
  if(labelledBy)labelledBy.split(/\s+/).forEach(function(id){
    var n=document.getElementById&&document.getElementById(id);
    if(n)parts.push(n.textContent)});
  var wrap=el.closest?el.closest("label"):null;
  if(wrap)parts.push(wrap.textContent);
  // Lever custom cards (Current CTC / Notice Period / 5-day office)
  // carry the question in an ancestor block, not a label[for]. Walk
  // up a few ancestors and take the first short block text so the
  // exact question is visible to matching (Task 88).
  var node=el.parentElement||null;
  for(var depth=0;node&&depth<6;depth++,node=node.parentElement){
    var text=(node.textContent||"").trim();
    if(text&&text.length<300){parts.push(text);break}
  }
  var q=el.closest?el.closest(".application-question,.custom-question,li,[class*=question]"):null;
  if(q&&q.textContent&&q.textContent.length<300)parts.push(q.textContent);
  parts.push(el.getAttribute&&el.getAttribute("aria-label"));
  parts.push(el.getAttribute&&el.getAttribute("placeholder"));
  parts.push(el.name);parts.push(el.id);
  return parts.filter(Boolean).join(" ");
}
function setValue(el,value){
  try{
    var proto=el.tagName==="TEXTAREA"?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
    var setter=Object.getOwnPropertyDescriptor(proto,"value").set;
    setter.call(el,value);
  }catch(e){el.value=value}
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
}
function fillSelect(el,value){
  var want=norm(value),opts=el.options||[];
  for(var i=0;i<opts.length;i++){
    if(norm(opts[i].text)===want||norm(opts[i].value)===want){
      el.selectedIndex=i;el.value=opts[i].value;
      el.dispatchEvent(new Event("input",{bubbles:true}));
      el.dispatchEvent(new Event("change",{bubbles:true}));
      return true;
    }
  }
  for(var j=0;j<opts.length;j++){
    if(want&&norm(opts[j].text).indexOf(want)>-1){
      el.selectedIndex=j;el.value=opts[j].value;
      el.dispatchEvent(new Event("change",{bubbles:true}));
      return true;
    }
  }
  return false;
}
var filled=[],skipped=[];
var els=Array.prototype.slice.call(document.querySelectorAll("input,textarea,select"));
var used={};
function claim(el,label,value){
  var type=(el.type||"").toLowerCase();
  if(type==="radio"||type==="checkbox"){
    var want=norm(value),hay=norm(labelOf(el,true));
    var yes=/^(yes|y|true|agree|i agree|comfortable)/.test(want);
    var match=hay.indexOf(want)>-1||(yes&&/\\byes\\b/.test(hay))||(!yes&&want==="no"&&/\\bno\\b/.test(hay));
    if(!match)return false;
    if(!el.checked){if(el.click)el.click();else el.checked=true}
    el.dispatchEvent(new Event("change",{bubbles:true}));
    filled.push(label);return true;
  }
  if(el.tagName==="SELECT"){
    if(el.value&&String(el.value).trim()){skipped.push(label+" (already filled)");return true}
    if(fillSelect(el,value)){filled.push(label);return true}
    return false;
  }
  if(el.value&&String(el.value).trim()){skipped.push(label+" (already filled)");return true}
  setValue(el,value);filled.push(label);return true;
}
els.forEach(function(el,i){
  var type=(el.type||"text").toLowerCase();
  if(["hidden","password","file","submit","button","image","reset"].indexOf(type)>-1)return;
  if(el.getAttribute&&el.getAttribute("tabindex")==="-1")return;
  var hay=labelOf(el)+" | "+(el.name||"")+" "+(el.id||""),nhay=norm(hay);
  if(/captcha|otp|one time|password|passcode|honeypot|verification code|security code|authentication code/.test(nhay))return;
  for(var r=0;r<DATA.rules.length;r++){
    var rule=DATA.rules[r];
    if(new RegExp(rule.match,"i").test(hay)&&!(rule.not&&new RegExp(rule.not,"i").test(hay))){
      if(claim(el,rule.label,rule.value)){used[i]=1;return}
    }
  }
  // Saved screening answers: strong question/label token overlap only.
  var best=null,bestScore=0;
  DATA.saved.forEach(function(item){
    var qTokens=norm(item.question).split(" ").filter(function(t){return t.length>2});
    if(!qTokens.length)return;
    var hit=qTokens.filter(function(t){return nhay.indexOf(t)>-1}).length;
    var score=hit/qTokens.length;
    if(score>bestScore){bestScore=score;best=item}
  });
  if(best&&bestScore>=0.6&&claim(el,best.question,best.value))used[i]=1;
});
var summary={filled:filled,skipped:skipped};
window.__jobsmithAutofill=summary;
if(document.body&&document.createElement){
  var old=document.getElementById&&document.getElementById("jobsmith-autofill");
  if(old&&old.remove)old.remove();
  var box=document.createElement("div");
  box.id="jobsmith-autofill";
  box.setAttribute("style","position:fixed;top:12px;right:12px;z-index:2147483647;max-width:340px;background:#111;color:#fff;padding:14px 16px;border-radius:12px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)");
  box.textContent="Jobsmith autofill: filled "+filled.length+" field(s)"+(filled.length?": "+filled.join(", "):"")+". Check every field. Upload your resume yourself, solve the CAPTCHA, then submit. Nothing was submitted.";
  var close=document.createElement("button");
  close.textContent="Close";
  close.setAttribute("style","display:block;margin-top:10px;padding:6px 12px;border-radius:8px;border:0;cursor:pointer");
  close.onclick=function(){box.remove()};
  box.appendChild(close);
  document.body.appendChild(box);
}
return summary;
`

export interface AutofillData {
  rules: AutofillRule[]
  saved: { question: string; value: string }[]
  fields: string[]
}

// Data only (no code): the Chrome extension bundles its own fill logic
// and syncs this from the signed-in tracker, so no remote code runs.
export function autofillData(profile: PrefillProfile,
  saved: { question: string; value: string }[] = []): AutofillData | null {
  saved = saved.filter(item => !protectedQuestion(item.question))
  const links = (profile.links ?? []).map(link =>
    /^https?:\/\//i.test(link) ? link : "https://" + link)
  const name = (profile.name ?? "").trim()
  const [firstName, ...rest] = name.split(/\s+/)
  const values = {
    name, firstName: firstName ?? "", lastName: rest.join(" "),
    email: (profile.email ?? "").trim(),
    phone: (profile.phone ?? "").trim(),
    location: (profile.location ?? "").trim() ||
      savedValue(saved, /current location|where (?:are you|do you) (?:based|live)/i),
    company: savedValue(saved, /current (?:company|employer|organization|organisation)/i),
    linkedin: links.find(l => /linkedin\.com/i.test(l)) ?? savedValue(saved, /linkedin/i),
    github: links.find(l => /github\.com/i.test(l)) ?? savedValue(saved, /github/i),
    portfolio: links.find(l => !/linkedin\.com|github\.com/i.test(l)) ??
      savedValue(saved, /portfolio|personal (?:website|site)/i),
    // Custom-card screening fields (Hevo Lever, Task 88): these were
    // left empty in the filled form because autofill had no explicit
    // rules for them and token-overlap saved matching missed. Values
    // come from the profile + saved answers the agent itself used.
    currentCtc: (profile.currentCtc ?? "").trim() || savedValue(saved,
      /current (?:ctc|salary|compensation)|present (?:ctc|salary)/i),
    expectedCtc: (profile.expectedCtc ?? "").trim() ||
      savedValue(saved, /expected (?:ctc|salary|compensation)/i),
    noticePeriod: (() => {
      const raw = (profile.noticePeriod ?? "").trim() ||
        savedValue(saved, /^notice period/i) || (profile.availability ?? "").trim()
      return /^(?:immediate|immediately|no notice)/i.test(raw) ? "0" : raw
    })(),
    workAuthorization: (profile.workAuthorization ?? "").trim(),
    sponsorship: (profile.sponsorshipRequired ?? "").trim(),
    relocate: (profile.willingToRelocate ?? "").trim(),
    gender: (profile.gender ?? "").trim(),
    disability: (profile.disabilityStatus ?? "").trim(),
    veteran: (profile.veteranStatus ?? "").trim(),
    experience: profile.yearsExperience == null ? "" : String(profile.yearsExperience),
    skills: (profile.skills ?? []).join(", "),
    workMode: (profile.workMode ?? "").trim(),
    officeDays: savedValue(saved,
      /comfortable working \d+ days|days (?:a week )?from (?:the )?office|work from office/i),
  }
  // Order matters: first/last before full name, LinkedIn/GitHub before
  // a generic website field. Match runs on label+aria+placeholder+
  // name+id, so Lever's name="urls[LinkedIn]" / name="org" hit too.
  const allRules: AutofillRule[] = [
    { label: "First name", value: values.firstName, match: "first[ _-]?name|given name" },
    { label: "Last name", value: values.lastName, match: "last[ _-]?name|surname|family name" },
    { label: "Full name", value: values.name, match: "full[ _-]?name|your name|candidate name|\\| name( |\\||$)|_systemfield_name", not: "company|employer|school|university|referr" },
    { label: "Email", value: values.email, match: "e-?mail", not: "reference|manager|referr" },
    { label: "Phone", value: values.phone, match: "phone|mobile|contact number|whatsapp", not: "emergency|reference" },
    { label: "LinkedIn URL", value: values.linkedin, match: "linkedin" },
    { label: "GitHub URL", value: values.github, match: "github" },
    { label: "Portfolio URL", value: values.portfolio, match: "portfolio|personal (website|site)|website|blog" },
    { label: "Current company", value: values.company, match: "current (company|employer|organi[sz]ation)|\\borg\\b|company name" },
    { label: "Current location", value: values.location, match: "current location|where are you (based|located)|\\blocation\\b|\\bcity\\b", not: "preferred|job location|work location" },
    { label: "Expected CTC", value: values.expectedCtc, match: "expected (ctc|salary|compensation)|salary expectation" },
    { label: "Current CTC", value: values.currentCtc, match: "current (ctc|salary|compensation)|present (ctc|salary)", not: "expected" },
    { label: "Notice Period", value: values.noticePeriod, match: "notice period" },
    { label: "Work authorization", value: values.workAuthorization, match: "authori[sz]ed to work|work authori[sz]ation|eligible to work" },
    { label: "Sponsorship required", value: values.sponsorship, match: "sponsor|visa support|work permit" },
    { label: "Willing to relocate", value: values.relocate, match: "relocat" },
    { label: "Gender", value: values.gender, match: "gender" },
    { label: "Disability status", value: values.disability, match: "disability" },
    { label: "Veteran status", value: values.veteran, match: "veteran" },
    { label: "Years of experience", value: values.experience, match: "years of experience|total experience|experience in years" },
    { label: "Skills", value: values.skills, match: "technical skills|key skills|primary skills|skill set|tech stack" },
    { label: "Work mode", value: values.workMode, match: "work mode|mode of work|preferred work" },
    { label: "Work from office", value: values.officeDays, match: "comfortable working \\d+ days|days (a week )?from (the )?office|work from office" },
  ]
  const rules = allRules.filter(rule => rule.value)
  if (!rules.length) return null
  const seen = new Set<string>()
  const savedAnswers = saved
    .filter(item => item.question.trim() && item.value.trim())
    .filter(item => !/^instruction:/i.test(item.question.trim()))
    .filter(item => {
      const key = item.question.trim().toLowerCase()
      if (seen.has(key)) return false
      seen.add(key); return true
    })
    .slice(0, 60)
    .map(item => ({ question: item.question.trim().slice(0, 200),
      value: item.value.trim().slice(0, 500) }))
  return { rules, saved: savedAnswers, fields: rules.map(rule => rule.label) }
}

export function autofillScript(profile: PrefillProfile,
  saved: { question: string; value: string }[] = []):
  { script: string; bookmarklet: string; fields: string[] } | null {
  const autofill = autofillData(profile, saved)
  if (!autofill) return null
  const data = JSON.stringify({ rules: autofill.rules, saved: autofill.saved })
    .replace(/</g, "\\u003c")
  const script = `(function(){${AUTOFILL_BODY.replace("__DATA__", data)}})()`
  return { script, fields: autofill.fields,
    bookmarklet: "javascript:" + encodeURIComponent(script) }
}

export function prefilledApplyUrl(applyUrl: string, profile: PrefillProfile,
  saved: { question: string; value: string }[] = []): PrefilledLink | null {
  let url: URL
  try { url = new URL(applyUrl) } catch { return null }
  if (url.protocol !== "https:") return null
  const board = BOARDS.find(b => b.host.test(url.hostname))
  const autofill = autofillScript(profile, saved)
  if (!autofill) return null
  return { url: url.href, board: board?.board ?? url.hostname,
    fields: autofill.fields,
    resumeFileName: profile.resumeFileName?.trim() || null,
    bookmarklet: autofill.bookmarklet, filledFormHere: !!board }
}

// Owner-only resume download so the user can upload the exact file the
// agent used on the official form. Filename is sanitized for the
// Content-Disposition header; bytes come from the saved base64.
export function resumeDownload(profile: {
  resumeFileName?: string | null; resumeData?: string | null
  resumeMediaType?: string | null
}): { fileName: string; mediaType: string; bytes: Buffer } | null {
  if (!profile.resumeData) return null
  let bytes: Buffer
  try { bytes = Buffer.from(profile.resumeData, "base64") } catch { return null }
  if (!bytes.length) return null
  const fileName = (profile.resumeFileName ?? "resume.pdf")
    .replace(/[^\w .()-]+/g, "_").trim() || "resume.pdf"
  return { fileName, bytes,
    mediaType: profile.resumeMediaType?.trim() || "application/pdf" }
}
