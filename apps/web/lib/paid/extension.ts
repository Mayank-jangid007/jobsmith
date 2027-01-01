// Jobsmith autofill extension (Task 92, Mayank: filled field +
// submit dono ek saath). The two iframe paths each miss one half:
// proxied filled form = fields filled, board CAPTCHA domain check
// kills submit (Task 90); direct official embed = CAPTCHA works,
// cross-origin so fields empty (Task 91). The only legal way to get
// BOTH on the board's own origin is code running in the user's
// browser on that origin: a Chrome extension content script. It
// auto-fills the official form (new tab OR the official embed
// iframe inside Jobsmith, all_frames) and attaches the saved resume;
// the user solves the CAPTCHA and submits. No bypass: the challenge
// runs on the board domain in the user's real browser.
// Sync: opening the Jobsmith tracker syncs profile/saved answers
// (from the autofill bookmarklet already on the page) + resume
// (same-origin /api/paid/resume) into extension storage. No remote
// code: fill logic is bundled here; only the owner's own data syncs.
// Any https official form, not only known boards (31 Dec 2026:
// company-site forms got no fill at all). The content script only
// acts on pages that look like an application form, and only syncs
// on Jobsmith itself.
const BOARD_MATCHES = ["https://*/*"]
const JOBSMITH_MATCHES = [
  "https://jobsmith-roan.vercel.app/*", "http://localhost/*",
]

const MANIFEST = JSON.stringify({
  manifest_version: 3,
  name: "Jobsmith Autofill",
  version: "1.1.0",
  description:
    "Fills official job application forms with your Jobsmith profile " +
    "and resume. You solve the CAPTCHA and submit. Never submits itself.",
  permissions: ["storage"],
  content_scripts: [{
    matches: [...BOARD_MATCHES, ...JOBSMITH_MATCHES],
    js: ["content.js"],
    all_frames: true,
    run_at: "document_idle",
  }],
}, null, 2) + "\n"

const CONTENT = `"use strict";
// Jobsmith Autofill content script. Two jobs:
// 1) On Jobsmith tracker: sync owner profile/saved answers + resume
//    into extension storage (same-origin, signed-in session).
// 2) On official board forms (tab or embed iframe): auto-fill fields
//    + attach resume. Never submits, never touches CAPTCHA/OTP/
//    password. User solves CAPTCHA and presses submit.
var JOBSMITH = /(^|\\.)jobsmith-roan\\.vercel\\.app$/i.test(location.hostname)||
  location.hostname==="localhost";
function applicationLike(){
  var controls=document.querySelectorAll("input,textarea,select");
  if(controls.length<3)return false;
  var email=document.querySelector('input[type="email"],input[name*="email" i],input[id*="email" i]');
  var file=document.querySelector('input[type="file"]');
  var text=(document.body?document.body.innerText:"").slice(0,8000);
  return !!(email&&(file||/apply|application|resume|cover letter/i.test(text)));
}
function norm(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function banner(text){
  if(!document.body)return;
  var old=document.getElementById("jobsmith-extension");
  if(old)old.remove();
  var box=document.createElement("div");
  box.id="jobsmith-extension";
  box.setAttribute("style","position:fixed;top:12px;right:12px;z-index:2147483647;max-width:340px;background:#111;color:#fff;padding:14px 16px;border-radius:12px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)");
  box.textContent=text;
  var close=document.createElement("button");
  close.textContent="Close";
  close.setAttribute("style","display:block;margin-top:10px;padding:6px 12px;border-radius:8px;border:0;cursor:pointer");
  close.onclick=function(){box.remove()};
  box.appendChild(close);document.body.appendChild(box);
}
// ---- sync on Jobsmith ----
var syncing=false;
function syncFromTracker(){
  if(syncing)return;
  var links=document.querySelectorAll('a[href^="javascript:"]');
  for(var i=0;i<links.length;i++){
    var script;
    try{script=decodeURIComponent(links[i].getAttribute("href").slice(11))}
    catch(e){continue}
    var match=/var DATA = (\\{[\\s\\S]*?\\});\\nfunction norm/.exec(script);
    if(!match)continue;
    var data;
    try{data=JSON.parse(match[1])}catch(e){continue}
    if(!data.rules||!data.rules.length)return;
    syncing=true;
    fetch("/api/paid/resume",{credentials:"same-origin"})
      .then(function(r){return r.ok?r.blob():null})
      .then(function(blob){
        if(!blob){save(data,null);return}
        var reader=new FileReader();
        reader.onload=function(){
          var nameMatch=/[\w .()-]+\.pdf/i.exec(document.body?document.body.textContent:"");
        var name=nameMatch?nameMatch[0].trim():"resume.pdf";
          var cd=blob.type||"application/pdf";
          save(data,{fileName:name,mediaType:cd,
            base64:String(reader.result).split(",")[1]||""});
        };
        reader.readAsDataURL(blob);
      })
      .catch(function(){save(data,null)});
    return;
  }
}
function save(data,resume){
  chrome.storage.local.set({jobsmithAutofill:data,jobsmithResume:resume,
    jobsmithSyncedAt:Date.now()},function(){
    banner("Jobsmith Autofill synced: "+data.rules.length+
      " profile fields"+(resume?" + resume":"")+
      ". Official forms will now fill automatically.");
  });
}
// ---- fill on official board ----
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
  if(labelledBy)labelledBy.split(/\\s+/).forEach(function(id){
    var n=document.getElementById(id);if(n)parts.push(n.textContent)});
  var wrap=el.closest?el.closest("label"):null;
  if(wrap)parts.push(wrap.textContent);
  var node=el.parentElement||null;
  for(var depth=0;node&&depth<6;depth++,node=node.parentElement){
    var text=(node.textContent||"").trim();
    if(text&&text.length<300){parts.push(text);break}
  }
  parts.push(el.getAttribute&&el.getAttribute("aria-label"));
  parts.push(el.getAttribute&&el.getAttribute("placeholder"));
  parts.push(el.name);parts.push(el.id);
  return parts.filter(Boolean).join(" ");
}
function setValue(el,value){
  try{
    var proto=el.tagName==="TEXTAREA"?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,"value").set.call(el,value);
  }catch(e){el.value=value}
  el.dispatchEvent(new Event("input",{bubbles:true}));
  el.dispatchEvent(new Event("change",{bubbles:true}));
}
function fillSelect(el,value){
  var want=norm(value),opts=el.options||[];
  for(var i=0;i<opts.length;i++){
    if(norm(opts[i].text)===want||norm(opts[i].value)===want||
      (want&&norm(opts[i].text).indexOf(want)>-1)){
      el.selectedIndex=i;el.value=opts[i].value;
      el.dispatchEvent(new Event("input",{bubbles:true}));
      el.dispatchEvent(new Event("change",{bubbles:true}));
      return true;
    }
  }
  return false;
}
function claim(el,label,value,filled,skipped){
  var type=(el.type||"").toLowerCase();
  if(type==="radio"||type==="checkbox"){
    var want=norm(value),hay=norm(labelOf(el,true));
    var yes=/^(yes|y|true|agree|i agree|comfortable)/.test(want);
    var match=hay.indexOf(want)>-1||(yes&&/\\byes\\b/.test(hay))||
      (!yes&&want==="no"&&/\\bno\\b/.test(hay));
    if(!match)return false;
    if(!el.checked){if(el.click)el.click();else el.checked=true}
    el.dispatchEvent(new Event("change",{bubbles:true}));
    if(filled.indexOf(label)<0)filled.push(label);
    return true;
  }
  if(el.value&&String(el.value).trim()){
    if(skipped.indexOf(label)<0)skipped.push(label);
    return true;
  }
  if(el.tagName==="SELECT"){
    if(fillSelect(el,value)){filled.push(label);return true}
    return false;
  }
  setValue(el,value);filled.push(label);return true;
}
function attachResume(resume){
  if(!resume||!resume.base64)return "none";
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
function fill(data,resume){
  var filled=[],skipped=[];
  document.querySelectorAll("input,textarea,select").forEach(function(el){
    var type=(el.type||"text").toLowerCase();
    if(["hidden","password","file","submit","button","image","reset"]
      .indexOf(type)>-1)return;
    if(el.getAttribute&&el.getAttribute("tabindex")==="-1")return;
    var hay=labelOf(el)+" | "+(el.name||"")+" "+(el.id||"");
    if(/captcha|otp|one[-_ ]?time|password|passcode|honeypot|(?:security|verification|authentication)[-_ ]?code/i.test(hay))return;
    for(var r=0;r<data.rules.length;r++){
      var rule=data.rules[r];
      if(new RegExp(rule.match,"i").test(hay)&&
        !(rule.not&&new RegExp(rule.not,"i").test(hay))){
        if(claim(el,rule.label,rule.value,filled,skipped))return;
      }
    }
    var nhay=norm(hay),best=null,bestScore=0;
    (data.saved||[]).forEach(function(item){
      var tokens=norm(item.question).split(" ")
        .filter(function(t){return t.length>2});
      if(!tokens.length)return;
      var hit=tokens.filter(function(t){return nhay.indexOf(t)>-1}).length;
      var score=hit/tokens.length;
      if(score>bestScore){bestScore=score;best=item}
    });
    if(best&&bestScore>=0.6)claim(el,best.question,best.value,filled,skipped);
  });
  var state=attachResume(resume);
  return {filled:filled,skipped:skipped,resume:state};
}
if(!JOBSMITH){
  if(applicationLike()){
  chrome.storage.local.get(["jobsmithAutofill","jobsmithResume"],
    function(store){
      var data=store.jobsmithAutofill;
      if(!data||!data.rules){
        banner("Jobsmith Autofill is installed but not synced yet. "+
          "Open your Jobsmith tracker once, then reopen this form.");
        return;
      }
      var runs=0,last=null;
      function run(){
        if(runs>=12)return;
        runs++;last=fill(data,store.jobsmithResume);
        if(runs===1||last.filled.length){
          banner("Jobsmith filled "+last.filled.length+" field(s)"+
            (last.filled.length?": "+last.filled.join(", "):"")+
            (last.resume==="attached"?". Resume attached":
             last.resume==="already"?". Resume already on form":
             ". Upload your resume on this form")+
            ". Check every field, solve the CAPTCHA, then submit. "+
            "Nothing was submitted.");
        }
      }
      [300,1000,2000,3500,5500].forEach(function(ms){
        setTimeout(run,ms)});
      if(window.MutationObserver&&document.body){
        var timer=null;
        var observer=new MutationObserver(function(records){
          var own=records.every(function(r){
            return r.target&&r.target.closest&&
              r.target.closest("#jobsmith-extension")});
          if(own||runs>=12)return;
          clearTimeout(timer);timer=setTimeout(run,400);
        });
        observer.observe(document.body,{childList:true,subtree:true});
        setTimeout(function(){observer.disconnect()},12000);
      }
    });
  }
}else{
  // Jobsmith tracker: sync now and when the tracker re-renders.
  var synced=false;
  function trySync(){if(!synced){syncFromTracker()}}
  trySync();
  if(window.MutationObserver&&document.body){
    var observer=new MutationObserver(function(){trySync()});
    observer.observe(document.body,{childList:true,subtree:true});
    setTimeout(function(){observer.disconnect()},30000);
  }
  var originalSave=save;
  save=function(data,resume){synced=true;originalSave(data,resume)};
}
`

const README = `Jobsmith Autofill extension
============================

Filled fields + CAPTCHA + submit, together, on the official form.

Install (one time):
1. Unzip this folder.
2. Open chrome://extensions and turn on Developer mode.
3. Click "Load unpacked" and select the unzipped folder.
4. Open your Jobsmith tracker once - it syncs your profile, saved
   answers and resume into the extension automatically.

Use:
- Open any official application form (Lever, Greenhouse, Ashby,
  Workable, SmartRecruiters, Recruitee, Headcount), in a new tab or
  inside Jobsmith. Fields and resume fill automatically.
- Check every field, solve the CAPTCHA yourself, press submit.
- The extension never submits and never touches CAPTCHA/OTP/password.
`

export const extensionFiles: { name: string; content: string }[] = [
  { name: "jobsmith-extension/manifest.json", content: MANIFEST },
  { name: "jobsmith-extension/content.js", content: CONTENT },
  { name: "jobsmith-extension/README.txt", content: README },
]

// Minimal stored (uncompressed) ZIP writer: no new dependency, the
// extension is three small text files. CRC32 per ZIP spec.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(bytes: Buffer): number {
  let crc = 0xffffffff
  for (const byte of bytes)
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function buildExtensionZip(): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const file of extensionFiles) {
    const name = Buffer.from(file.name)
    const data = Buffer.from(file.content)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += 30 + name.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(extensionFiles.length, 8)
  end.writeUInt16LE(extensionFiles.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, end])
}
