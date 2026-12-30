// Filled official form inside Jobsmith (Mayank, 30 Dec 2026): the
// middle path between the live-photo takeover (removed, Task 78) and
// the bookmarklet/script paste (Task 77, normal users will not do it).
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
// (domain checks) - the tracker keeps the bookmarklet/script and the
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

// Injected after the board's own scripts: run autofill, then attach
// the saved resume to the first empty resume/CV file input via
// DataTransfer (the only way to set a file input from script).
// Never submits, never touches CAPTCHA/OTP/password.
function injectScript(autofillScript: string,
  resume: FilledFormResume | null): string {
  const resumeJson = resume
    ? JSON.stringify(resume).replace(/</g, "\\u003c") : "null"
  return `<script>(function(){
var resume=${resumeJson};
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
if(document.readyState==="loading")
  document.addEventListener("DOMContentLoaded",function(){setTimeout(run,300)});
else setTimeout(run,300);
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
  const base = `<base href="${officialUrl.origin}/">`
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
    const cleaned = attrs.replace(
      /\s*\baction\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
    return `<form${cleaned} action="${target}">`
  })
  const injection = injectScript(autofillScript, resume)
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
    `form-action ${board}`,
    "base-uri " + board,
    "frame-ancestors 'self'",
  ].join("; ")
}
