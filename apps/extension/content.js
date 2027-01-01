"use strict";
// Jobsmith Autofill content script. Two jobs:
// 1) On Jobsmith tracker: sync owner profile/saved answers + resume
//    into extension storage (same-origin, signed-in session).
// 2) On official board forms (tab or embed iframe): auto-fill fields
//    + attach resume. Never submits, never touches CAPTCHA/OTP/
//    password. User solves CAPTCHA and presses submit.
var JOBSMITH = /(^|\.)jobsmith-roan\.vercel\.app$/i.test(location.hostname)||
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
    var match=/var DATA = (\{[\s\S]*?\});\nfunction norm/.exec(script);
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
          var nameMatch=/[w .()-]+.pdf/i.exec(document.body?document.body.textContent:"");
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
  if(labelledBy)labelledBy.split(/\s+/).forEach(function(id){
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
    var match=hay.indexOf(want)>-1||(yes&&/\byes\b/.test(hay))||
      (!yes&&want==="no"&&/\bno\b/.test(hay));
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
