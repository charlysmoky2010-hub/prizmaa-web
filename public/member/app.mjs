import { memberApproved, normalizeProfile, privateExport, normalizeFeedback } from "./core.mjs";
import { DEFAULT_LANGUAGE, applyTranslations, languageFromSearch, localizedHref, normalizeLanguage, replaceLanguageInUrl, translate } from "./i18n.mjs";
const BASE = "https://iyxmfiyvikrbfrscsaja.supabase.co";
const PUBLISHABLE = "sb_publishable_atY2p6cb7N0qpQrhCngO6A_LrSdBCDw";
const byId = (id) => document.getElementById(id);
const state = { token: null, user: null, member: null, profile: null, feedback: [] };
const authStatus = byId("auth-status"), profileStatus = byId("profile-status");
const dynamicText = new Map();
const PROFILE_HINTS = { display_name: "display-name-hint", location_label: "location-label-hint", bio: "bio-hint" };
let language = DEFAULT_LANGUAGE;
let restoreFocusTo = null;
const t = (key, params = null) => translate(language, key, params);
const say = (el, key, params = null, error = false) => {
  dynamicText.set(el, { key, params });
  el.textContent = t(key, params);
  if (el.classList && typeof el.classList.toggle === "function") el.classList.toggle("error", error);
};
const setHidden = (id,yes) => { byId(id).hidden=!!yes; };
const focusById = (id) => { const el = byId(id); if (el && typeof el.focus === "function") el.focus(); };
const setFieldInvalid = (input, invalid) => {
  if (!input || typeof input.setAttribute !== "function") return;
  if (invalid) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
};
function markProfileInvalid(field) {
  const form = byId("profile-form");
  for (const name of Object.keys(PROFILE_HINTS)) {
    const input = form.elements.namedItem(name);
    setFieldInvalid(input, name === field);
    if (input && typeof input.setAttribute === "function") {
      input.setAttribute("aria-describedby", field === name ? PROFILE_HINTS[name] + " profile-status" : PROFILE_HINTS[name]);
    }
  }
  if (field) {
    const input = form.elements.namedItem(field);
    if (input && typeof input.focus === "function") input.focus();
  }
}
function clearSignInInvalid() {
  const form = byId("sign-in");
  for (const name of ["email","password"]) setFieldInvalid(form.elements.namedItem(name), false);
}
function markSignInInvalid() {
  const form = byId("sign-in");
  let first = null;
  for (const name of ["email","password"]) {
    const input = form.elements.namedItem(name);
    setFieldInvalid(input, true);
    if (!first && input) first = input;
  }
  if (first && typeof first.focus === "function") first.focus();
}
function reset() {
  state.token=null; state.user=null; state.member=null; state.profile=null;state.feedback=[];
  setHidden("private-area",true);setHidden("public-area",false);
  byId("profile-form").hidden=true;byId("feedback-form").hidden=true;
  byId("feedback-delete").disabled=true;byId("feedback-form").reset();
  byId("export-btn").disabled=true;byId("delete-btn").disabled=true;
  byId("sign-in").reset();byId("profile-form").reset();
  byId("account-email").textContent="";
  dynamicText.delete(byId("account-email"));
  say(byId("member-state"),"private.memberState");
  say(byId("member-notice"),"private.memberNoticePending");
  say(profileStatus,"profile.statusIdle");
  say(byId("feedback-status"),"feedback.statusIdle");
  say(authStatus,"auth.idle");
  markProfileInvalid(null);
}
async function api(path, options={}) {
  const headers = { "apikey": PUBLISHABLE, "content-type":"application/json" };
  if(state.token) headers.authorization="Bearer "+state.token;
  let res;
  try {
    res = await fetch(BASE+path, { ...options,headers:{...headers,...(options.headers||{})},cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(12000) });
  } catch { throw Error("SERVICE_UNAVAILABLE"); }
  if(res.status===402 || res.status===429 || res.status>=500) throw Error("SERVICE_UNAVAILABLE");
  if(!res.ok) throw Error("REQUEST_REJECTED");
  if(res.status===204)return null;
  return res.json();
}
async function loadPrivate() {
  const u = await api("/auth/v1/user");
  if(!u || !u.id) throw Error("INVALID_SESSION");
  state.user={id:u.id,email:u.email};
  const id=encodeURIComponent(u.id);
  const rows=await api("/rest/v1/prizmaa_private_members?select=member_role,membership_state,adult_review_state&user_id=eq."+id);
  state.member=Array.isArray(rows)?rows[0]||null:null;
  setHidden("public-area",true);setHidden("private-area",false);
  say(byId("account-email"),"private.signedIn",{email:u.email||t("private.memberFallback")});
  const approved=memberApproved(state.member);
  say(byId("member-state"),approved?"private.stateApproved":"private.stateReview");
  say(byId("member-notice"),approved?"private.noticeApproved":"private.noticeReview");
  byId("profile-form").hidden=!approved;
  byId("feedback-form").hidden=!approved;
  byId("feedback-delete").disabled=false;
  // Optional feedback is not an authorization gate. Failure must not log out an invited member.
  try {
    const feedbackRows=await api("/rest/v1/prizmaa_product_feedback?select=feedback_id,area,rating,created_at&user_id=eq."+id+"&order=created_at.desc&limit=600");
    if(!Array.isArray(feedbackRows)) throw Error("INVALID_FEEDBACK_HISTORY");
    state.feedback=feedbackRows;
    say(byId("feedback-status"),"feedback.stored",{count:state.feedback.length});
  } catch {
    state.feedback=[];
    say(byId("feedback-status"),"feedback.unavailable",null,true);
  }
  byId("export-btn").disabled=false;
  byId("delete-btn").disabled=!approved;
  if(approved) {
    const prof=await api("/rest/v1/prizmaa_private_profiles?select=user_id,display_name,location_label,bio,visible_in_discovery,updated_at&user_id=eq."+id);
    state.profile=Array.isArray(prof)?prof[0]||null:null;
    const form=byId("profile-form");
    form.elements.namedItem("display_name").value=state.profile?.display_name||"";
    form.elements.namedItem("location_label").value=state.profile?.location_label||"";
    form.elements.namedItem("bio").value=state.profile?.bio||"";
    markProfileInvalid(null);
    say(profileStatus,state.profile?"profile.loaded":"profile.empty");
  } else {
    state.profile=null;
    markProfileInvalid(null);
    say(profileStatus,"profile.reviewRequired");
  }
}
byId("sign-in").addEventListener("submit",async(e)=>{
  e.preventDefault();
  const btn=byId("login-btn");btn.disabled=true;
  clearSignInInvalid();
  say(authStatus,"auth.checking");
  const form=e.currentTarget;
  const email=String(form.elements.namedItem("email").value||"").trim();
  const password=String(form.elements.namedItem("password").value||"");
  try {
    const auth=await api("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})});
    if(!auth?.access_token)throw Error("LOGIN_FAILED");
    state.token=auth.access_token;
    form.elements.namedItem("password").value="";
    await loadPrivate();
    focusById("private-title");
  } catch (err) {
    const unavailable=err?.message==="SERVICE_UNAVAILABLE";
    reset();
    say(authStatus,unavailable?"auth.serviceUnavailable":"auth.signInFailed",null,true);
    if(!unavailable) markSignInInvalid();
  } finally { btn.disabled=false; }
});
byId("profile-form").addEventListener("submit",async(e)=>{
  e.preventDefault();if(!state.token||!state.user||!memberApproved(state.member))return;
  const form=e.currentTarget;
  const btn=byId("save-btn");btn.disabled=true;
  try {
    const fields={display_name:form.elements.namedItem("display_name").value,location_label:form.elements.namedItem("location_label").value,bio:form.elements.namedItem("bio").value};
    const payload={...normalizeProfile(fields),user_id:state.user.id};
    const rows=await api("/rest/v1/prizmaa_private_profiles?on_conflict=user_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(payload)});
    state.profile=Array.isArray(rows)?rows[0]||null:null;
    if(!state.profile || state.profile.user_id!==state.user.id || state.profile.visible_in_discovery!==false)throw Error("NOT_CONFIRMED");
    markProfileInvalid(null);
    say(profileStatus,"profile.saved");
  }catch(err){
    const kind=String(err?.message||"");
    const field=kind==="NAME_LENGTH"?"display_name":kind==="LOCATION_UNSAFE"?"location_label":kind==="BIO_LENGTH"?"bio":null;
    const key=kind==="NAME_LENGTH"?"profile.errorName":kind==="LOCATION_UNSAFE"?"profile.errorLocation":kind==="BIO_LENGTH"?"profile.errorBio":"profile.errorSave";
    say(profileStatus,key,null,true);
    markProfileInvalid(field);
  }finally{btn.disabled=false;}
});
byId("feedback-form").addEventListener("submit",async(e)=>{
  e.preventDefault();
  if(!state.token||!state.user||!memberApproved(state.member))return;
  const form=e.currentTarget,btn=byId("feedback-btn");
  btn.disabled=true;
  try {
    const data=normalizeFeedback(form.elements.namedItem("area").value,form.elements.namedItem("rating").value,form.elements.namedItem("consent").checked);
    const rows=await api("/rest/v1/prizmaa_product_feedback",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({...data,user_id:state.user.id})});
    if(!Array.isArray(rows)||rows.length!==1||rows[0].user_id!==state.user.id)throw Error("NOT_CONFIRMED");
    state.feedback.unshift({feedback_id:rows[0].feedback_id,area:data.area,rating:data.rating,created_at:rows[0].created_at});
    form.reset();
    say(byId("feedback-status"),"feedback.thanks");
  }catch(err){
    const m=String(err?.message||"");
    const key=m==="FEEDBACK_CONSENT_REQUIRED"?"feedback.errorConsent":m==="FEEDBACK_AREA_INVALID"||m==="FEEDBACK_RATING_INVALID"?"feedback.errorChoice":"feedback.errorConfirm";
    say(byId("feedback-status"),key,null,true);
  }finally{btn.disabled=false;}
});
byId("feedback-delete").addEventListener("click",async()=>{
  if(!state.token||!state.user)return;
  if(window.prompt(t("feedback.deletePrompt"))!=="DELETE FEEDBACK")return;
  const btn=byId("feedback-delete");btn.disabled=true;
  try {
    await api("/rest/v1/prizmaa_product_feedback?user_id=eq."+encodeURIComponent(state.user.id),{method:"DELETE"});
    state.feedback=[];
    say(byId("feedback-status"),"feedback.deleted");
  }catch{say(byId("feedback-status"),"feedback.deleteError",null,true);}finally{btn.disabled=false;}
});
byId("export-btn").addEventListener("click",async()=>{
  if(!state.token||!state.user)return;
  try {
    const own=await api("/rest/v1/prizmaa_product_feedback?select=feedback_id,area,rating,created_at&user_id=eq."+encodeURIComponent(state.user.id)+"&order=created_at.desc&limit=600");
    if(!Array.isArray(own))throw Error("EXPORT_UNVERIFIED");
    state.feedback=own;
  } catch { say(byId("feedback-status"),"export.error",null,true); return; }
  const report={...privateExport(state.user,state.member,state.profile),optional_feedback:state.feedback};
  const data=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(data);
  const a=document.createElement("a");a.href=url;a.download="prizmaa-my-private-data.json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
byId("delete-btn").addEventListener("click",async()=>{
  if(!state.token||!state.user||!memberApproved(state.member))return;
  if(window.prompt(t("profile.deletePrompt"))!=="DELETE PROFILE")return;
  byId("delete-btn").disabled=true;
  try{
    const ownPath="/rest/v1/prizmaa_private_profiles?user_id=eq."+encodeURIComponent(state.user.id);
    await api(ownPath,{method:"DELETE"});
    // PostgREST may return 204 even when RLS or a missing row caused no deletion.
    // Owner-scoped readback is required before claiming that private data is gone.
    const remaining=await api(ownPath+"&select=user_id");
    if(!Array.isArray(remaining)||remaining.length!==0)throw Error("DELETE_NOT_VERIFIED");
    state.profile=null;byId("profile-form").reset();
    markProfileInvalid(null);
    say(profileStatus,"profile.deleted");
  }catch{
    say(profileStatus,"profile.deleteError",null,true);
  }finally{byId("delete-btn").disabled=false;}
});
byId("logout-btn").addEventListener("click",async()=>{
  try{if(state.token)await api("/auth/v1/logout",{method:"POST"});}catch{}
  reset();
  focusById("signin-title");
});
const languageSelect = byId("lang");
function setLanguage(next, { updateUrl = true } = {}) {
  language = applyTranslations(document, normalizeLanguage(next));
  if (languageSelect) languageSelect.value = language;
  const proofLink = byId("proof-link");
  if (proofLink) proofLink.href = localizedHref("./proof.html", language);
  for (const [el, entry] of dynamicText) el.textContent = t(entry.key, entry.params);
  document.title = document.body.classList.contains("covered") ? t("cover.title") : t("meta.title");
  if (updateUrl && typeof history !== "undefined" && typeof location !== "undefined") replaceLanguageInUrl(history, location, language);
}
if (languageSelect) languageSelect.addEventListener("change", () => setLanguage(languageSelect.value));
function cover(on){
  const next=!!on;
  if(document.body.classList.contains("covered")===next)return;
  document.body.classList.toggle("covered",next);
  document.title=next?t("cover.title"):t("meta.title");
  const shell=byId("shell"),dialog=byId("cover-dialog"),restore=byId("restore"),quickhide=byId("quickhide");
  if(next){
    // The dialog must be focusable and visible to assistive tech before focus enters it.
    if(dialog){
      dialog.inert=false;
      if(typeof dialog.removeAttribute==="function") dialog.removeAttribute("aria-hidden");
    }
    const active=document.activeElement;
    restoreFocusTo=active && active!==document.body && active!==restore && typeof active.focus==="function" ? active : quickhide;
    restore.focus();
    if(shell){
      shell.inert=true;
      if(typeof shell.setAttribute==="function") shell.setAttribute("aria-hidden","true");
    }
  } else {
    if(shell){
      shell.inert=false;
      if(typeof shell.removeAttribute==="function") shell.removeAttribute("aria-hidden");
    }
    if(dialog){
      dialog.inert=true;
      if(typeof dialog.setAttribute==="function") dialog.setAttribute("aria-hidden","true");
    }
    const target=restoreFocusTo && typeof restoreFocusTo.focus==="function" ? restoreFocusTo : quickhide;
    restoreFocusTo=null;
    if(target && target!==document.body) target.focus();
  }
}
byId("quickhide").addEventListener("click",()=>cover(true));
byId("restore").addEventListener("click",()=>cover(false));
document.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();cover(!document.body.classList.contains("covered"));}});
document.addEventListener("visibilitychange",()=>{if(document.hidden)cover(true);});
window.addEventListener("pagehide",()=>{state.token=null;state.user=null;state.member=null;state.profile=null;state.feedback=[];});
setLanguage(normalizeLanguage(languageFromSearch(typeof location !== "undefined" ? location.search : "")));
reset();
