// Filled official form inside Jobsmith (Mayank, 30 Dec 2026): the
// middle path between the live-photo takeover (removed, Task 78) and
// the bookmarklet paste (Task 77, normal users will not do it).
// On CAPTCHA the agent stops; the tracker then opens the OFFICIAL
// board form inside Jobsmith: our server fetches the official page
// (allowlisted board hosts only), injects the same autofill that the
// bookmarklet runs plus the owner's saved resume as a file, and the
// user only checks fields, solves the CAPTCHA and presses the
// board's own submit. The form posts straight to the official board.
//
// Security: the page is third-party HTML, so the tracker embeds it in
// a sandboxed iframe WITHOUT allow-same-origin (opaque origin: board
// scripts cannot read Jobsmith cookies, DOM or APIs), and this route
// serves it with a CSP that only allows the board + CAPTCHA hosts.
// Resume bytes are embedded for the file input because an opaque
// origin cannot fetch /api/paid/resume; the data in the page is the
// owner's own profile/resume being submitted to that board anyway.
// Honest limit: some boards/CAPTCHAs may refuse to run proxied
// (domain checks) - the tracker keeps the bookmarklet and the
// plain official link as fallback and never claims submitted.
import { boardForUrl } from "./prefill.ts"

export interface FilledFormResume {
  fileName: string; mediaType: string; base64: string
}

export function officialFormUrl(applyUrl: string): URL | null {
  let url: URL
  try { url = new URL(applyUrl) } catch { return null }
  if (url.protocol !== "https:" || url.username || url.password) return null
  return boardForUrl(url) ? url : null
}

// Direct official embed (Task 91): the ONLY way the board CAPTCHA
// can run "inside Jobsmith" without bypassing it is an iframe whose
// src is the official board URL itself - the frame origin stays the
// board's (jobs.lever.co), so hCaptcha's hostname check passes and
// the challenge opens in the user's real browser. The proxied
// filled form above cannot do that: its origin is Jobsmith, so the
// board domain check kills execute() silently (Task 90). Trade-off,
// stated in the UI: a cross-origin official frame cannot be
// autofilled by Jobsmith, so fields open empty there.
// Framing is the board's choice: X-Frame-Options / CSP
// frame-ancestors decide. We read those headers server-side and
// only offer the embed when the board allows our origin; stripping
// them through the proxy to force framing would defeat the board's
// clickjacking protection, so we never do that.
export function framingAllowed(
  headers: { get(name: string): string | null },
  parentOrigin: string, boardOrigin: string): boolean {
  const csp = headers.get("content-security-policy") ?? ""
  const ancestors = /(?:^|;)\s*frame-ancestors\s+([^;]+)/i.exec(csp)?.[1]
  if (ancestors) {
    const sources = ancestors.trim().split(/\s+/)
    return sources.some(source =>
      source === "*" || source === "https:" ||
      (source === "'self'" && parentOrigin === boardOrigin) ||
      source === parentOrigin ||
      // Wildcard host source, e.g. https://*.vercel.app
      (source.startsWith("https://*.") &&
        parentOrigin.endsWith(source.slice("https://*".length))))
  }
  const xfo = (headers.get("x-frame-options") ?? "").trim().toUpperCase()
  if (!xfo) return true
  if (xfo === "DENY") return false
  if (xfo === "SAMEORIGIN") return parentOrigin === boardOrigin
  return false
}

// Injected FIRST in <head>, before board scripts: the sandboxed
// iframe has an opaque origin, where localStorage/sessionStorage
// access throws. Board JS that touches storage unguarded dies before
// wiring its submit handler - the form then does nothing on submit
// even when filled by hand (Hevo, Task 88). An in-memory shim keeps
// board JS alive without giving it Jobsmith storage.
const STORAGE_GUARD = `<script>(function(){
function shim(){var data={};return{
  getItem:function(k){return k in data?data[k]:null},
  setItem:function(k,v){data[k]=String(v)},
  removeItem:function(k){delete data[k]},
  clear:function(){data={}},
  key:function(i){return Object.keys(data)[i]||null},
  get length(){return Object.keys(data).length}}}
["localStorage","sessionStorage"].forEach(function(name){
  try{var s=window[name];s.setItem("__js_probe","1");
    s.removeItem("__js_probe")}
  catch(e){try{Object.defineProperty(window,name,
    {value:shim(),configurable:true})}catch(_){}}
});
})();</script>`

// Injected after the board's own scripts: run autofill, then attach
// the saved resume to the first empty resume/CV file input via
// DataTransfer (the only way to set a file input from script).
// Never submits, never touches CAPTCHA/OTP/password.
function injectScript(autofillScript: string,
  resume: FilledFormResume | null, officialUrl: URL): string {
  const resumeJson = resume
    ? JSON.stringify(resume).replace(/</g, "\\u003c") : "null"
  return `<script>(function(){
var resume=${resumeJson};
var official=${JSON.stringify(officialUrl.href)};
function attachResume(){
  if(!resume)return "none";
  var inputs=document.querySelectorAll('input[type="file"]');
  for(var i=0;i<inputs.length;i++){
    var el=inputs[i];
    var hay=((el.name||"")+" "+(el.id||"")+" "+
      (el.getAttribute("aria-label")||"")).toLowerCase();
    var label=el.id?document.querySelector('label[for="'+el.id+'"]'):null;
    if(label)hay+=" "+label.textContent.toLowerCase();
    if(!/resume|cv/.test(hay)||/cover/.test(hay))continue;
    if(el.files&&el.files.length)return "already";
    try{
      var bin=atob(resume.base64),bytes=new Uint8Array(bin.length);
      for(var j=0;j<bin.length;j++)bytes[j]=bin.charCodeAt(j);
      var file=new File([bytes],resume.fileName,{type:resume.mediaType});
      var dt=new DataTransfer();dt.items.add(file);el.files=dt.files;
      el.dispatchEvent(new Event("input",{bubbles:true}));
      el.dispatchEvent(new Event("change",{bubbles:true}));
      return el.files&&el.files.length?"attached":"failed";
    }catch(e){return "failed"}
  }
  return "no-input";
}
function run(){
  try{${autofillScript}}catch(e){}
  var state=attachResume();
  var box=document.getElementById("jobsmith-autofill");
  if(box){
    var note=document.createElement("div");
    note.textContent=state==="attached"
      ?"Resume attached: "+resume.fileName+". Check every field, solve the CAPTCHA, then submit here."
      :state==="already"
      ?"A resume file is already on this form. Check every field, solve the CAPTCHA, then submit here."
      :"Resume could not be attached automatically - upload it on this form yourself, solve the CAPTCHA, then submit here.";
    box.appendChild(note);
  }
  window.__jobsmithFilledForm={resume:state};
}
// Board JS renders custom-card questions (CTC / notice / office
// days) after first paint; a single early run missed them and the
// form failed submit with required fields empty (Hevo, Task 88).
// Re-run autofill as the page settles and on DOM changes for the
// first seconds. Re-runs are safe: filled fields are skipped,
// checked radios stay checked, resume attach reports "already".
var runs=0;
function runAgain(){
  if(runs>=12)return;
  runs++;run();
}
// Submit watchdog (Task 90): Lever loads hCaptcha with
// secure-api.js?host=jobs.lever.co - hCaptcha checks the real
// hostname, so inside Jobsmith execute() never opens a challenge
// and the board submit handler never fires: no CAPTCHA, no submit,
// no error (Hevo live, 30 Dec). That cannot be fixed from inside
// the iframe without bypassing CAPTCHA. So 5s after a submit click
// with the page still here, show a sticky exact reason: required
// fields still empty, or CAPTCHA token empty (board domain check),
// with the official form link. A real submit navigates away and
// the timer dies with the page.
document.addEventListener("click",function(event){
  var el=event.target&&event.target.closest
    ?event.target.closest("button,input[type=submit]"):null;
  if(!el)return;
  var text=((el.textContent||"")+" "+(el.value||"")+" "+
    (el.className||"")).toLowerCase();
  if(!/submit|apply/.test(text))return;
  setTimeout(function(){
    if(document.getElementById("jobsmith-submit-note"))return;
    var missing=[];
    document.querySelectorAll("[required]").forEach(function(f){
      var empty=f.type==="checkbox"||f.type==="radio"?!f.checked
        :f.type==="file"?!f.files||!f.files.length
        :!String(f.value||"").trim();
      if(!empty)return;
      var label=f.id?document.querySelector('label[for="'+f.id+'"]'):null;
      var name=(label?label.textContent:f.name||f.id||"field")
        .replace(/\s+/g," ").trim().slice(0,60);
      if(name&&missing.indexOf(name)<0)missing.push(name);
    });
    var token=document.querySelector(
      '[name="h-captcha-response"],[name="g-recaptcha-response"]');
    var captchaBlocked=!!document.querySelector(
      ".h-captcha,[data-sitekey],iframe[src*=hcaptcha]")&&
      (!token||!String(token.value||"").trim());
    var note=document.createElement("div");
    note.id="jobsmith-submit-note";
    note.setAttribute("style","position:fixed;left:12px;right:12px;"+
      "bottom:12px;z-index:2147483647;background:#111827;color:#fff;"+
      "padding:14px;border-radius:10px;font:14px system-ui;"+
      "box-shadow:0 8px 30px rgba(0,0,0,.4)");
    note.textContent=missing.length
      ?"Not submitted - required fields are empty: "+
        missing.slice(0,6).join(", ")+". Fill them, then submit again. "
      :captchaBlocked
      ?"Not submitted - the CAPTCHA cannot run inside Jobsmith "+
        "(the board checks its own domain), so submit never fires. "+
        "Open the official form, click the Jobsmith autofill "+
        "bookmark to fill it, solve the CAPTCHA there and submit: "
      :"Submit did not go through inside Jobsmith. "+
        "Nothing was submitted. Open the official form and submit there: ";
    var link=document.createElement("a");
    link.href=official;link.target="_blank";link.rel="noopener noreferrer";
    link.textContent="Open official form";
    link.setAttribute("style","color:#93c5fd;font-weight:700");
    note.appendChild(link);document.body.appendChild(note);
  },5000);
},true);
function start(){
  [300,1000,2000,3500,5500].forEach(function(ms){
    setTimeout(runAgain,ms)});
  if(window.MutationObserver&&document.body){
    var timer=null;
    var observer=new MutationObserver(function(records){
      var own=records.every(function(r){
        var t=r.target;
        return t&&t.closest&&t.closest("#jobsmith-autofill")});
      if(own)return;
      if(runs>=12){observer.disconnect();return}
      clearTimeout(timer);
      timer=setTimeout(runAgain,400);
    });
    observer.observe(document.body,{childList:true,subtree:true});
    setTimeout(function(){observer.disconnect()},12000);
  }
}
if(document.readyState==="loading")
  document.addEventListener("DOMContentLoaded",start);
else start();
})();</script>`
}

// Rewrite the official page so it works inside Jobsmith: <base> sends
// relative assets/AJAX to the board, every form posts to the official
// URL (never to Jobsmith), frame-blocking meta CSP is dropped (our
// response CSP replaces it), then autofill+resume injection is added.
export function rewriteOfficialHtml(html: string, officialUrl: URL,
  autofillScript: string, resume: FilledFormResume | null): string {
  let out = html.replace(
    /<meta[^>]+http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, "")
  const base = `<base href="${officialUrl.origin}/">` + STORAGE_GUARD
  out = /<head[^>]*>/i.test(out)
    ? out.replace(/<head[^>]*>/i, match => match + base)
    : base + out
  out = out.replace(/<form\b([^>]*)>/gi, (match, attrs: string) => {
    const action = /\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
      .exec(attrs)
    const raw = action?.[1] ?? action?.[2] ?? action?.[3] ?? ""
    let target = officialUrl.href
    if (raw) {
      try {
        const resolved = new URL(raw, officialUrl)
        // Only same-board form targets survive; anything else is
        // pinned back to the official apply URL.
        if (resolved.protocol === "https:" &&
          resolved.hostname === officialUrl.hostname)
          target = resolved.href
      } catch { /* keep official URL */ }
    }
    // Pin target to this iframe: a board form with target="_top"
    // is silently blocked by the sandbox (no allow-top-navigation),
    // so submit appears to do nothing.
    const cleaned = attrs
      .replace(/\s*\baction\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
      .replace(/\s*\btarget\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
    return `<form${cleaned} action="${target}" target="_self">`
  })
  const injection = injectScript(autofillScript, resume, officialUrl)
  return /<\/body>/i.test(out)
    ? out.replace(/<\/body>/i, injection + "</body>")
    : out + injection
}

// Response CSP for the proxied page: board + CAPTCHA hosts only, no
// Jobsmith API access, form posts only to the board, framing only by
// Jobsmith itself.
export function filledFormCsp(officialUrl: URL): string {
  const board = officialUrl.origin
  const captcha = "https://*.hcaptcha.com https://hcaptcha.com " +
    "https://www.google.com https://www.gstatic.com " +
    "https://www.recaptcha.net"
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' ${board} ${captcha} https://*.lever.co https://*.greenhouse.io https://*.ashbyhq.com https://*.workable.com https://*.smartrecruiters.com https://*.recruitee.com https://platform.linkedin.com https://www.googletagmanager.com`,
    `style-src 'unsafe-inline' ${board} https:`,
    "img-src https: data: blob:",
    "font-src https: data:",
    `connect-src ${board} ${captcha} https://*.lever.co https://*.greenhouse.io https://*.ashbyhq.com https://*.workable.com https://*.smartrecruiters.com https://*.recruitee.com https://*.amazonaws.com`,
    `frame-src ${captcha} ${board}`,
    // hCaptcha spawns blob: workers; default-src 'none' blocked
    // them, so execute() could hang and submit never fired.
    `worker-src blob: ${captcha} ${board}`,
    `child-src blob: ${captcha} ${board}`,
    `form-action ${board}`,
    "base-uri " + board,
    "frame-ancestors 'self'",
  ].join("; ")
}
