import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { memberApproved, normalizeProfile, privateExport } from "../public/member/core.mjs";
import {
  DEFAULT_LANGUAGE, LANGUAGES, LANGUAGE_NAMES, STRINGS,
  applyTranslations, languageFromSearch, localizedHref, normalizeLanguage,
  replaceLanguageInUrl, translate, withLanguageQuery
} from "../public/member/i18n.mjs";
import { learnFromSyntheticRatings, decideQuality } from "../public/member/quality-learning.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");

test("only approved and adult-reviewed invited members can write profiles", () => {
  assert.equal(memberApproved({membership_state:"active",adult_review_state:"verified"}),true);
  for (const m of [null,{membership_state:"invited",adult_review_state:"verified"},{membership_state:"active",adult_review_state:"pending"}]) {
    assert.equal(memberApproved(m),false);
  }
});
test("profile is private regardless of user supplied visibility", () => {
  const p=normalizeProfile({display_name:"  Alex ",location_label:"NRW",bio:"Art",visible_in_discovery:true});
  assert.equal(p.visible_in_discovery,false);
  assert.equal(p.display_name,"Alex");
});
test("precise location and postal codes are rejected", () => {
  for (const location_label of ["48143","52.11,7.55","123 street"]) {
    assert.throws(()=>normalizeProfile({display_name:"Alex",location_label}));
  }
});
test("bound profile content", () => {
  assert.throws(()=>normalizeProfile({display_name:"A"}));
  assert.throws(()=>normalizeProfile({display_name:"Alex",bio:"x".repeat(401)}));
  assert.equal(normalizeProfile({display_name:"Alex",bio:"x".repeat(400)}).bio.length,400);
});
test("own-data export excludes password/session token", () => {
  const blob=privateExport({id:"u",email:"fake@example.invalid"},{member_role:"tester",membership_state:"active",adult_review_state:"verified"},null);
  assert.equal(blob.identity.email,"fake@example.invalid");
  assert.equal(blob.profile,null);
  assert.equal(JSON.stringify(blob).includes("password"),false);
});
test("HTML enforces same origin scripts, no inline and restricted Supabase connect", () => {
  const html=read("public/member/index.html");
  assert.match(html,/default-src &#39;none&#39;|default-src 'none'/);
  assert.match(html,/script-src 'self'/);
  assert.match(html,/connect-src https:\/\/iyxmfiyvikrbfrscsaja\.supabase\.co/);
  assert.doesNotMatch(html,/<script>(.*?)<\/script>/);
});
test("browser adapter has no signup, token storage, tracking or service secrets", () => {
  const app=read("public/member/app.mjs");
  for(const prohibited of ["/auth/v1/signup","localStorage","sessionStorage","service_role","analytics","trackEvent"])assert.ok(!app.includes(prohibited),prohibited);
  assert.ok(app.includes("/auth/v1/user"));
  assert.ok(app.includes("/rest/v1/prizmaa_private_profiles"));
});

test("server constraints align with client profile limits",()=>{
 assert.equal(normalizeProfile({display_name:"x".repeat(36),location_label:"a".repeat(44),bio:"x"}).display_name.length,36);
 assert.throws(()=>normalizeProfile({display_name:"x".repeat(37)}));
 assert.throws(()=>normalizeProfile({display_name:"Valid",location_label:"x".repeat(45)}));
});
test("feedback requires consent, recognized area and bounded rating",async()=>{
 const {normalizeFeedback}=await import("../public/member/core.mjs");
 assert.deepEqual(normalizeFeedback("privacy",5,true),{area:"privacy",rating:5});
 assert.throws(()=>normalizeFeedback("privacy",5,false));
 assert.throws(()=>normalizeFeedback("sexual_orientation",5,true));
 assert.throws(()=>normalizeFeedback("privacy",6,true));
});
test("consent UI and owner scoped feedback deletion exist",()=>{
 const html=read("public/member/index.html"),app=read("public/member/app.mjs");
 assert.match(html,/name="consent" required/);
 assert.match(app,/prizmaa_product_feedback/);
 assert.match(app,/feedback-delete/);
 assert.match(app,/user_id=eq\./);
 assert.ok(!app.includes("localStorage"));
});

function simulatedMemberBrowser({approved=true, feedbackOffline=false, profileDeletionWorks=true, authStatus=200, networkOffline=false, initialSearch=""}={}) {
  const handlers=new Map(), documentHandlers=new Map(), nodes=new Map();
  const focusedIds=[], replacedUrls=[];
  let document;
  const createField=(prop="value")=>{
    const field={value:"",attributes:new Map(),focused:false};
    field[prop]=prop==="checked"?false:"";
    field.setAttribute=(name,value)=>field.attributes.set(name,String(value));
    field.getAttribute=(name)=>field.attributes.has(name)?field.attributes.get(name):null;
    field.removeAttribute=(name)=>field.attributes.delete(name);
    field.focus=()=>{field.focused=true;document.activeElement=field;};
    return field;
  };
  const fields={
    "sign-in":{email:createField(),password:createField()},
    "profile-form":{display_name:createField(),location_label:createField(),bio:createField()},
    "feedback-form":{area:createField(),rating:createField(),consent:createField("checked")}
  };
  const node=id=>{
    if(!nodes.has(id)){
      const attributes=new Map(), classes=new Set(), listeners={};
      if(id==="cover-dialog")attributes.set("aria-hidden","true");
      const item={
        id, hidden:false, disabled:false, textContent:"", value:"", href:"", inert:false, attributes,
        classList:{
          toggle(name,force){const on=force===undefined?!classes.has(name):!!force;if(on)classes.add(name);else classes.delete(name);return on;},
          contains(name){return classes.has(name);}
        },
        addEventListener(type,fn){listeners[type]=fn;handlers.set(id+":"+type,fn);},
        setAttribute(name,value){attributes.set(name,String(value));},
        getAttribute(name){return attributes.has(name)?attributes.get(name):null;},
        removeAttribute(name){attributes.delete(name);},
        reset(){for(const field of Object.values(fields[id]||{})){if("value" in field)field.value="";if("checked" in field)field.checked=false;}},
        elements:{namedItem(name){return fields[id]?.[name]??null;}},
        focus(){
          if(id==="restore" && (nodes.get("cover-dialog")?.inert || nodes.get("cover-dialog")?.getAttribute("aria-hidden")==="true"))return;
          if(id!=="restore" && nodes.get("shell")?.inert)return;
          focusedIds.push(id);document.activeElement=item;
        }
      };
      nodes.set(id,item);
    }
    return nodes.get(id);
  };
  const bodyClasses=new Set();
  const location={search:initialSearch,pathname:"/member/index.html",hash:""};
  const history={replaceState(_state,_title,url){
    replacedUrls.push(url);
    const [beforeHash,...hashParts]=String(url).split("#");
    const [pathname,...queryParts]=beforeHash.split("?");
    if(pathname)location.pathname=pathname;
    location.search=queryParts.length?"?"+queryParts.join("?"):"";
    location.hash=hashParts.length?"#"+hashParts.join("#"):"";
  }};
  document={
    title:"",hidden:false,activeElement:null,documentElement:{lang:"en"},
    body:{classList:{
      toggle(name,force){const on=force===undefined?!bodyClasses.has(name):!!force;if(on)bodyClasses.add(name);else bodyClasses.delete(name);return on;},
      contains(name){return bodyClasses.has(name);}
    }},
    getElementById:node,querySelectorAll(){return [];},
    addEventListener(type,fn){documentHandlers.set(type,fn);}
  };
  const user={id:"00000000-0000-4000-8000-000000000001",email:"private-tester@example.invalid"};
  const profile={user_id:user.id,display_name:"Private Tester",location_label:"Münsterland",bio:"Art",visible_in_discovery:false};
  let profileExists=true;
  const requested=[];
  const fetchMock=async(url,options={})=>{
    const path=new URL(url).pathname,method=options.method||"GET";
    requested.push({path,method});
    const respond=(json,status=200)=>({ok:status>=200&&status<300,status,json:async()=>json});
    if(path==="/auth/v1/token"){ if(networkOffline)throw new TypeError("Network unavailable"); return respond(authStatus===200?{access_token:"fake-in-memory-test-token"}:null,authStatus); }
    if(path==="/auth/v1/user")return respond(user);
    if(path==="/rest/v1/prizmaa_private_members")
      return respond([{member_role:"tester",membership_state:approved?"active":"invited",adult_review_state:approved?"verified":"pending"}]);
    if(path==="/rest/v1/prizmaa_product_feedback")return feedbackOffline?respond(null,503):respond([]);
    if(path==="/rest/v1/prizmaa_private_profiles"){
      if(method==="DELETE"){if(profileDeletionWorks)profileExists=false;return respond(null,204);}
      return respond(profileExists?[profile]:[]);
    }
    throw Error("UNEXPECTED_TEST_REQUEST: "+path+" "+method);
  };
  const src=read("public/member/app.mjs").replace(/^import \{[^}]+\} from "\.\/[a-z0-9-]+\.mjs";\n/gm,"");
  assert.ok(!/^\s*import\s/m.test(src),"ES module imports must be replaced for isolated browser test");
  runInNewContext(src,{
    memberApproved,normalizeProfile,privateExport,
    normalizeFeedback:(area,rating,consent)=>({area,rating,consent}),
    DEFAULT_LANGUAGE,translate,applyTranslations,normalizeLanguage,languageFromSearch,localizedHref,replaceLanguageInUrl,
    document,window:{prompt:()=> "DELETE PROFILE",addEventListener(){}},location,history,
    fetch:fetchMock,URL,JSON,Error,Blob,setTimeout,encodeURIComponent,AbortSignal
  },{timeout:2500});
  return {
    node,requested,document,focusedIds,replacedUrls,handlers,documentHandlers,fields,
    async login(){
      fields["sign-in"].email.value=user.email;
      fields["sign-in"].password.value="not-a-real-password";
      await handlers.get("sign-in:submit")({preventDefault(){},currentTarget:node("sign-in")});
    },
    async deleteProfile(){
      await handlers.get("delete-btn:click")();
    },
    async logout(){
      await handlers.get("logout-btn:click")();
    },
    async submitProfile(values){
      for(const [name,value] of Object.entries(values))fields["profile-form"][name].value=value;
      await handlers.get("profile-form:submit")({preventDefault(){},currentTarget:node("profile-form")});
    },
    async setLanguage(value){
      node("lang").value=value;
      await handlers.get("lang:change")();
      return document.documentElement.lang;
    },
    async quickHide(){ await handlers.get("quickhide:click")(); },
    async restore(){ await handlers.get("restore:click")(); },
    pressKey(key){
      const fn=documentHandlers.get("keydown");
      if(fn)fn({key,preventDefault(){}});
    }
  };
}

function simulatedProofBrowser({initialSearch=""}={}) {
  const nodes=new Map(), handlers=new Map();
  const replacedUrls=[];
  const location={search:initialSearch,pathname:"/member/proof.html",hash:""};
  const history={replaceState(_state,_title,url){
    replacedUrls.push(url);
    const [beforeHash,...hashParts]=String(url).split("#");
    const [pathname,...queryParts]=beforeHash.split("?");
    if(pathname)location.pathname=pathname;
    location.search=queryParts.length?"?"+queryParts.join("?"):"";
    location.hash=hashParts.length?"#"+hashParts.join("#"):"";
  }};
  const document={title:"",documentElement:{lang:"en"},querySelectorAll(){return [];},getElementById(id){
    if(!nodes.has(id)){
      const attributes=new Map(), listeners={};
      const defaults={topic:"privacy",lang:"en"};
      nodes.set(id,{
        id,value:defaults[id]||"",textContent:"",href:"",attributes,
        addEventListener(type,fn){listeners[type]=fn;handlers.set(id+":"+type,fn);},
        getAttribute(name){return attributes.has(name)?attributes.get(name):null;},
        setAttribute(name,value){attributes.set(name,String(value));},
        removeAttribute(name){attributes.delete(name);}
      });
    }
    return nodes.get(id);
  }};
  const src=read("public/member/proof.mjs").replace(/^import \{[^}]+\} from "\.\/[a-z0-9-]+\.mjs";\n/gm,"");
  assert.ok(!/^\s*import\s/m.test(src),"proof module imports must be replaced for isolated browser test");
  runInNewContext(src,{
    learnFromSyntheticRatings,decideQuality,
    DEFAULT_LANGUAGE,translate,applyTranslations,normalizeLanguage,languageFromSearch,localizedHref,replaceLanguageInUrl,
    document,location,history
  },{timeout:2500});
  return {
    node:id=>document.getElementById(id),document,replacedUrls,
    async click(id){await handlers.get(id+":click")();},
    async setLanguage(value){document.getElementById("lang").value=value;await handlers.get("lang:change")();},
    async setTopic(value){document.getElementById("topic").value=value;await handlers.get("topic:change")();}
  };
}

test("review-pending adult invitation remains signed in when optional feedback API fails",async()=>{
  const browser=simulatedMemberBrowser({approved:false,feedbackOffline:true});
  await browser.login();
  assert.equal(browser.node("private-area").hidden,false);
  assert.equal(browser.node("public-area").hidden,true);
  assert.equal(browser.node("profile-form").hidden,true);
  assert.match(browser.node("member-notice").textContent,/verified adult invitation/i);
  assert.match(browser.node("feedback-status").textContent,/temporarily unavailable/i);
  assert.doesNotMatch(browser.node("auth-status").textContent,/Sign-in could not/i);
  assert.ok(!browser.requested.some(x=>x.path==="/rest/v1/prizmaa_private_profiles"),"unreviewed members cannot open profile");
});

test("profile deletion never claims success after HTTP 204 when profile remains",async()=>{
  const browser=simulatedMemberBrowser({approved:true,profileDeletionWorks:false});
  await browser.login();
  assert.equal(browser.node("private-area").hidden,false);
  await browser.deleteProfile();
  assert.match(browser.node("profile-status").textContent,/could not be verified/i);
  assert.doesNotMatch(browser.node("profile-status").textContent,/was deleted/i);
  assert.equal(browser.node("profile-form").elements.namedItem("display_name").value,"Private Tester");
  assert.equal(browser.requested.filter(x=>x.path==="/rest/v1/prizmaa_private_profiles").at(-1).method,"GET");
});

test("profile deletion confirms owner-only readback before reporting success",async()=>{
  const browser=simulatedMemberBrowser({approved:true,profileDeletionWorks:true});
  await browser.login();
  await browser.deleteProfile();
  assert.match(browser.node("profile-status").textContent,/profile was deleted/i);
  assert.equal(browser.node("profile-form").elements.namedItem("display_name").value,"");
});

test("membership outages fail closed without blaming credentials",async()=>{
  for(const options of [{authStatus:402},{authStatus:429},{authStatus:503},{networkOffline:true}]){
    const browser=simulatedMemberBrowser(options);
    await browser.login();
    assert.equal(browser.node("private-area").hidden,true);
    assert.match(browser.node("auth-status").textContent,/service is temporarily unavailable/i);
    assert.equal(browser.requested.length,1);
  }
});
test("invalid credentials remain distinct from service outages",async()=>{
  const browser=simulatedMemberBrowser({authStatus:401});
  await browser.login();
  assert.equal(browser.node("private-area").hidden,true);
  assert.match(browser.node("auth-status").textContent,/invitation and credentials/i);
  assert.equal(browser.requested.length,1);
});

test("location labels reject address-like and numeric input",()=>{
  for(const location_label of ["Musterstraße","Main Street","Berlin 12","52, 7","https://maps.example","Berlin @ home","Berlin １２"]){
    assert.throws(()=>normalizeProfile({display_name:"Alex",location_label}),/LOCATION_UNSAFE/);
  }
  for(const location_label of ["Nordrhein-Westfalen","Köln","İstanbul","São Paulo","Île-de-France",""]){
    assert.equal(normalizeProfile({display_name:"Alex",location_label}).location_label,location_label);
  }
});

test("all static interface languages carry the same complete, parameter-safe strings",()=>{
  assert.deepEqual([...LANGUAGES],["en","tr","de"]);
  assert.equal(DEFAULT_LANGUAGE,"en");
  assert.deepEqual(Object.keys(LANGUAGE_NAMES).sort(),[...LANGUAGES].sort());
  assert.equal(LANGUAGE_NAMES.tr,"Türkçe");
  assert.equal(LANGUAGE_NAMES.de,"Deutsch");
  const baseKeys=Object.keys(STRINGS[DEFAULT_LANGUAGE]).sort();
  assert.ok(baseKeys.length>100,"dictionary should cover the whole static interface");
  const placeholders=value=>[...String(value).matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
  for(const lang of LANGUAGES){
    assert.deepEqual(Object.keys(STRINGS[lang]).sort(),baseKeys,`${lang} must have exactly the English key set`);
    for(const key of baseKeys){
      const value=STRINGS[lang][key];
      assert.equal(typeof value,"string",`${lang}:${key} must be a string`);
      assert.ok(value.trim().length>0,`${lang}:${key} must not be empty`);
      assert.deepEqual(placeholders(value),placeholders(STRINGS.en[key]),`${lang}:${key} placeholders must match English`);
    }
  }
  for(const key of ["signin.submit","hero.titleAccent","auth.idle","footer.note","proof.titleLead","proof.explain.human_review"]){
    assert.notEqual(STRINGS.tr[key],STRINGS.en[key],`tr:${key} must be translated`);
    assert.notEqual(STRINGS.de[key],STRINGS.en[key],`de:${key} must be translated`);
  }
  for(const [name,html] of [["index.html",read("public/member/index.html")],["proof.html",read("public/member/proof.html")]]){
    const keys=[...html.matchAll(/\bdata-i18n(?:-aria-label|-placeholder)?="([^"]+)"/g)].map(match=>match[1]);
    assert.ok(keys.length>=25,`${name} should expose translatable static copy`);
    for(const key of new Set(keys)){
      for(const lang of LANGUAGES)assert.ok(Object.hasOwn(STRINGS[lang],key),`${name}: ${lang} is missing key ${key}`);
    }
  }
});

test("language helpers normalize input, preserve privacy and build local links only",()=>{
  assert.equal(normalizeLanguage("tr-TR"),"tr");
  assert.equal(normalizeLanguage("DE"),"de");
  assert.equal(normalizeLanguage("de_AT"),"de");
  assert.equal(normalizeLanguage("fr"),"en");
  assert.equal(normalizeLanguage(null),"en");
  assert.equal(languageFromSearch("?lang=tr"),"tr");
  assert.equal(languageFromSearch("?foo=1&lang=DE#top"),"de");
  assert.equal(languageFromSearch("?lang=fr"),"en");
  assert.equal(languageFromSearch(""),"en");
  assert.equal(withLanguageQuery("?lang=tr&x=1","de"),"?lang=de&x=1");
  assert.equal(withLanguageQuery("?lang=tr&x=1","en"),"?x=1");
  assert.equal(localizedHref("./proof.html","tr"),"./proof.html?lang=tr");
  assert.equal(localizedHref("./proof.html","en"),"./proof.html");
  assert.equal(localizedHref("./index.html?x=1#top","de"),"./index.html?lang=de&x=1#top");
  assert.equal(translate("tr","feedback.stored",{count:3}),"Bu hesapta saklanan değerlendirmeler: 3 (serbest metin yanıtı yok).");
  assert.equal(translate("de","auth.serviceUnavailable"),STRINGS.de["auth.serviceUnavailable"]);
  assert.equal(translate("en","missing.key"),"missing.key");
  assert.equal(translate("en","feedback.stored",{}),"Stored ratings on this account: {count} (no free-text responses).");
  const log=[];
  const location={pathname:"/member/index.html",search:"?lang=tr&x=1",hash:"#top"};
  assert.equal(replaceLanguageInUrl({replaceState:(_state,_title,url)=>log.push(url)},location,"de"),true);
  assert.equal(log.at(-1),"/member/index.html?lang=de&x=1#top");
  assert.equal(replaceLanguageInUrl(null,location,"de"),false);
});

test("translation application updates text, labels, placeholders and document language",()=>{
  const make=(attrs,extra={})=>({attributes:{...attrs},textContent:"",getAttribute(name){return this.attributes[name]??null;},setAttribute(name,value){this.attributes[name]=String(value);},...extra});
  const textNode=make({"data-i18n":"signin.submit"});
  const ariaNode=make({"data-i18n-aria-label":"quickHide.aria"});
  const placeholderNode=make({"data-i18n-placeholder":"profile.areaPlaceholder"});
  const doc={
    documentElement:{lang:"en"},
    querySelectorAll(selector){
      if(selector==="[data-i18n]")return [textNode];
      if(selector==="[data-i18n-aria-label]")return [ariaNode];
      if(selector==="[data-i18n-placeholder]")return [placeholderNode];
      return [];
    }
  };
  assert.equal(applyTranslations(doc,"tr-TR"),"tr");
  assert.equal(doc.documentElement.lang,"tr");
  assert.equal(textNode.textContent,"Güvenli giriş");
  assert.equal(ariaNode.attributes["aria-label"],"Hızlı gizle: özel ekranı hemen gizle");
  assert.equal(placeholderNode.attributes.placeholder,"örn. Münsterland — sokağın değil");
  assert.equal(applyTranslations(doc,"xx"),"en");
  assert.equal(doc.documentElement.lang,"en");
  assert.equal(textNode.textContent,"Secure sign in");
});

test("static member HTML stays CSP-strict, keyboard reachable and screen-reader labelled",()=>{
  const html=read("public/member/index.html");
  const csp="default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://iyxmfiyvikrbfrscsaja.supabase.co; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'";
  assert.ok(html.includes(`content="${csp}"`),"CSP must remain unchanged");
  assert.doesNotMatch(html,/\sstyle="/i,"no inline style attributes under style-src 'self'");
  assert.doesNotMatch(html,/\son[a-z]+\s*=/i,"no inline event handlers");
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/i,"no inline script blocks");
  assert.doesNotMatch(html,/(?:href|src)="https?:/i,"no external scripts, styles or fonts");
  assert.ok(html.includes("PRIZMAA · Private Workspace"));
  assert.match(html,/id="sign-in"/);
  assert.match(html,/id="private-area"/);
  assert.match(html,/<body>\s*<div class="container" id="shell">\s*<a class="skip-link" href="#main-content" data-i18n="skip.label">Skip to main content<\/a>/);
  assert.match(html,/<main id="main-content" tabindex="-1">/);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,"exactly one h1");
  assert.match(html,/<h2 id="signin-title" tabindex="-1"[^>]*>/);
  assert.match(html,/<h2 id="private-title" tabindex="-1"[^>]*>/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length,"ids must be unique");
  const idSet=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]));
  for(const match of html.matchAll(/<label[^>]*\bfor="([^"]+)"/g))assert.ok(idSet.has(match[1]),`label target ${match[1]} must exist`);
  for(const match of html.matchAll(/\baria-labelledby="([^"]+)"/g))assert.ok(idSet.has(match[1]),`aria-labelledby target ${match[1]} must exist`);
  for(const match of html.matchAll(/\baria-describedby="([^"]+)"/g)){
    for(const id of match[1].split(/\s+/))assert.ok(idSet.has(id),`aria-describedby target ${id} must exist`);
  }
  for(const match of html.matchAll(/<label class="lang-picker">[\s\S]*?<select id="lang"[^>]*>([\s\S]*?)<\/select>/g)){
    assert.match(match[1],/<option value="en" lang="en">English<\/option>/);
    assert.match(match[1],/<option value="tr" lang="tr">Türkçe<\/option>/);
    assert.match(match[1],/<option value="de" lang="de">Deutsch<\/option>/);
  }
  assert.match(html,/<label class="lang-picker">/);
  assert.match(html,/<select id="lang"[^>]*>/);
  for(const id of ["auth-status","profile-status","feedback-status","member-notice"]){
    const tag=html.match(new RegExp(`<[^>]+id="${id}"[^>]*>`))?.[0]||"";
    assert.match(tag,/role="status"/,`${id} must be a status region`);
    assert.match(tag,/aria-live="polite"/,`${id} must be live`);
    assert.match(tag,/aria-atomic="true"/,`${id} must be atomic`);
  }
  assert.match(html,/<button[^>]*id="quickhide"[^>]*aria-keyshortcuts="Escape"[^>]*aria-label="Quick hide private screen"[^>]*>/);
  assert.match(html,/<div class="lock" id="cover-dialog" role="dialog" aria-modal="true" aria-labelledby="neutral-title" aria-describedby="neutral-text" aria-hidden="true">/);
  assert.match(html,/<label class="consent">\s*<input type="checkbox" name="consent" required>\s*<span data-i18n="feedback.consent">/);
  for(const control of ["signin-email","signin-password","profile-name","profile-area","profile-bio","feedback-area","feedback-rating"]){
    assert.match(html,new RegExp(`id="${control}"`),`${control} needs an id for its label`);
  }
  assert.ok(!html.includes("https://fonts."),"no external fonts");
  assert.ok(!html.includes("cdn."),"no external CDN");
});

test("proof page keeps no-network CSP, accessible structure and zero inline styles",()=>{
  const html=read("public/member/proof.html");
  const js=read("public/member/proof.mjs");
  const css=read("public/member/styles.css");
  const i18n=read("public/member/i18n.mjs");
  assert.match(html,/connect-src 'none'/);
  assert.ok(html.includes("PRIZMAA · Adaptive Learning Proof"));
  assert.ok(html.includes("Adaptive Learning Proof"));
  assert.ok(html.includes("Synthetic demonstration only"));
  assert.doesNotMatch(html,/\sstyle="/i,"the old inline margin style must stay out of CSP-protected markup");
  assert.doesNotMatch(html,/\son[a-z]+\s*=/i);
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html,/(?:href|src)="https?:/i);
  assert.match(html,/<a class="skip-link" href="#main-content" data-i18n="skip.label">/);
  assert.match(html,/<div class="container">\s*<a class="skip-link" href="#main-content"/);
  assert.match(html,/\<main id="main-content" tabindex="-1">/);
  assert.match(html,/<\/header>\s*<main id="main-content" tabindex="-1">/);
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length,"proof ids must be unique");
  const idSet=new Set(ids);
  for(const match of html.matchAll(/<label[^>]*\bfor="([^"]+)"/g))assert.ok(idSet.has(match[1]));
  for(const match of html.matchAll(/<button[^>]*>/g))assert.match(match[0],/type="(button|submit)"/,"every button declares its type");
  for(const id of ["empty","flood","negative","recovery"]){
    const tag=html.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`))?.[0]||"";
    assert.match(tag,/type="button"/);
  }
  assert.match(html,/<section class="card" aria-labelledby="step1-title">/);
  assert.match(html,/<section class="card section-gap" aria-labelledby="step3-title">/);
  assert.match(css,/\.section-gap\{/);
  assert.match(css,/\.stats\{/);
  assert.doesNotMatch(js,/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b/);
  assert.ok(js.includes("learnFromSyntheticRatings"));
  assert.match(js,/languageFromSearch/);
  assert.doesNotMatch(i18n,/\bfetch\s*\(|XMLHttpRequest|document\.cookie|(?:local|session)Storage\s*(?:\.(?:getItem|setItem|removeItem|clear)|\[)/);
});

test("styles expose visible focus, skip link, contrast and motion preferences",()=>{
  const css=read("public/member/styles.css");
  assert.ok(css.length>300);
  assert.match(css,/\.card\{/);
  assert.match(css,/button:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible\{outline:3px solid var\(--pink\)/);
  assert.match(css,/select:focus-visible\{outline:3px solid var\(--pink\)/);
  assert.match(css,/\.skip-link\{[^}]*top:-120px/);
  assert.match(css,/\.skip-link:focus\{top:12px\}/);
  assert.match(css,/\.lock button:focus-visible\{outline:3px solid #32342e/);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css,/@media \(forced-colors: active\)/);
  assert.match(css,/\.lang-picker/);
  assert.match(css,/\.input \.hint/);
  assert.doesNotMatch(css,/@import|url\(\s*["']?https?:/i);
});

test("language selection updates static UI, dynamic status messages and URL without storage",async()=>{
  const browser=simulatedMemberBrowser({});
  assert.equal(browser.document.documentElement.lang,"en");
  assert.equal(browser.document.title,"PRIZMAA · Private Workspace");
  assert.match(browser.node("auth-status").textContent,/Invite-only beta/);
  assert.equal(browser.replacedUrls.at(-1),"/member/index.html");
  await browser.setLanguage("tr");
  assert.equal(browser.document.documentElement.lang,"tr");
  assert.equal(browser.node("lang").value,"tr");
  assert.equal(browser.document.title,"PRIZMAA · Özel Çalışma Alanı");
  assert.match(browser.node("auth-status").textContent,/Yalnızca davetli beta/);
  assert.equal(browser.node("proof-link").href,"./proof.html?lang=tr");
  assert.equal(browser.replacedUrls.at(-1),"/member/index.html?lang=tr");
  await browser.login();
  assert.match(browser.node("member-notice").textContent,/Profilin özel/);
  assert.match(browser.node("feedback-status").textContent,/Bu hesapta saklanan değerlendirmeler: 0/);
  assert.match(browser.node("account-email").textContent,/Giriş yapıldı: private-tester@example\.invalid/);
  assert.ok(browser.focusedIds.includes("private-title"),"successful sign-in moves focus to the private area heading");
  await browser.setLanguage("de");
  assert.equal(browser.document.documentElement.lang,"de");
  assert.match(browser.node("member-notice").textContent,/Dein Profil ist privat/);
  assert.match(browser.node("feedback-status").textContent,/Gespeicherte Bewertungen für dieses Konto: 0/);
  assert.equal(browser.node("proof-link").href,"./proof.html?lang=de");
  assert.equal(browser.replacedUrls.at(-1),"/member/index.html?lang=de");
});

test("errors mark invalid fields and move focus, while outages do not blame credentials",async()=>{
  let browser=simulatedMemberBrowser({authStatus:402});
  await browser.setLanguage("tr");
  await browser.login();
  assert.equal(browser.node("private-area").hidden,true);
  assert.match(browser.node("auth-status").textContent,/Özel üyelik hizmeti geçici olarak kullanılamıyor/);
  assert.ok(browser.node("auth-status").classList.contains("error"));
  assert.equal(browser.fields["sign-in"].email.getAttribute("aria-invalid"),null);
  assert.equal(browser.fields["sign-in"].password.getAttribute("aria-invalid"),null);
  assert.ok(!browser.fields["sign-in"].email.focused);

  browser=simulatedMemberBrowser({authStatus:401});
  await browser.setLanguage("tr");
  await browser.login();
  assert.match(browser.node("auth-status").textContent,/Giriş tamamlanamadı/);
  assert.equal(browser.fields["sign-in"].email.getAttribute("aria-invalid"),"true");
  assert.equal(browser.fields["sign-in"].password.getAttribute("aria-invalid"),"true");
  assert.ok(browser.fields["sign-in"].email.focused,"invalid sign-in focuses the email field");

  browser=simulatedMemberBrowser({});
  await browser.login();
  await browser.submitProfile({display_name:"A",location_label:"",bio:""});
  assert.match(browser.node("profile-status").textContent,/Use a name of 2–36 characters/);
  assert.ok(browser.node("profile-status").classList.contains("error"));
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-invalid"),"true");
  assert.equal(browser.fields["profile-form"].location_label.getAttribute("aria-invalid"),null);
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-describedby"),"display-name-hint profile-status");
  assert.ok(browser.fields["profile-form"].display_name.focused);
  await browser.submitProfile({display_name:"Alex",location_label:"Berlin 12",bio:""});
  assert.match(browser.node("profile-status").textContent,/Use a general region/);
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-invalid"),null);
  assert.equal(browser.fields["profile-form"].location_label.getAttribute("aria-invalid"),"true");
  assert.ok(browser.fields["profile-form"].location_label.focused);
  await browser.submitProfile({display_name:"Alex",location_label:"Münsterland",bio:"Art"});
  assert.match(browser.node("profile-status").textContent,/Saved to private authenticated storage/);
  assert.equal(browser.fields["profile-form"].location_label.getAttribute("aria-invalid"),null);
  assert.equal(browser.fields["profile-form"].location_label.getAttribute("aria-describedby"),"location-label-hint");
  assert.equal(browser.node("profile-status").classList.contains("error"),false);

  browser=simulatedMemberBrowser({});
  await browser.login();
  await browser.submitProfile({display_name:"A",location_label:"",bio:""});
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-invalid"),"true");
  await browser.deleteProfile();
  assert.match(browser.node("profile-status").textContent,/profile was deleted/i);
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-invalid"),null,"deleting the profile clears stale invalid state");
  assert.equal(browser.fields["profile-form"].display_name.getAttribute("aria-describedby"),"display-name-hint");
});

test("sign-out clears private text and focuses the sign-in heading",async()=>{
  const browser=simulatedMemberBrowser({});
  await browser.login();
  assert.match(browser.node("account-email").textContent,/Signed in: private-tester@example\.invalid/);
  assert.ok(browser.focusedIds.includes("private-title"));
  await browser.logout();
  assert.equal(browser.node("private-area").hidden,true);
  assert.equal(browser.node("public-area").hidden,false);
  assert.equal(browser.node("account-email").textContent,"");
  assert.match(browser.node("member-notice").textContent,/membership status is being checked/i);
  assert.match(browser.node("profile-status").textContent,/Nothing has been published/);
  assert.match(browser.node("feedback-status").textContent,/Only verified invited adults/);
  assert.equal(browser.document.activeElement,browser.node("signin-title"));
  await browser.setLanguage("de");
  assert.match(browser.node("feedback-status").textContent,/Nur geprüfte eingeladene Erwachsene/);
  assert.match(browser.node("member-notice").textContent,/Mitgliedsstatus wird geprüft/);
  assert.equal(browser.node("account-email").textContent,"");
});

test("every literal and dynamic message key used by static scripts exists in all languages",async()=>{
  const { QUALITY_ACTIONS } = await import("../public/member/quality-learning.mjs");
  const prefixes=new Set(["auth","private","profile","feedback","export","cover","meta","proof","hero","signin","trust","control","footer","skip","brand","language","quickHide"]);
  for(const file of ["app.mjs","proof.mjs"]){
    const source=read("public/member/"+file);
    for(const match of source.matchAll(/"([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+)"/g)){
      const key=match[1];
      if(!prefixes.has(key.split(".")[0]))continue;
      for(const lang of LANGUAGES)assert.ok(Object.hasOwn(STRINGS[lang],key),`${file}: ${lang} is missing ${key}`);
    }
  }
  const decisions=["insufficient_evidence","human_review","watch","healthy"];
  for(const lang of LANGUAGES){
    for(const decision of decisions){
      assert.ok(Object.hasOwn(STRINGS[lang],"proof.decision."+decision),`${lang}: proof.decision.${decision}`);
      assert.ok(Object.hasOwn(STRINGS[lang],"proof.explain."+decision),`${lang}: proof.explain.${decision}`);
    }
    for(const action of Object.values(QUALITY_ACTIONS))assert.ok(Object.hasOwn(STRINGS[lang],"proof.action."+action),`${lang}: proof.action.${action}`);
    for(const key of ["private.stateApproved","private.stateReview","private.noticeApproved","private.noticeReview","auth.idle","auth.checking","auth.serviceUnavailable","auth.signInFailed","profile.errorName","profile.errorLocation","profile.errorBio","profile.errorSave","profile.saved","profile.loaded","profile.empty","profile.reviewRequired","profile.deleted","profile.deleteError","feedback.stored","feedback.unavailable","feedback.thanks","feedback.errorConsent","feedback.errorChoice","feedback.errorConfirm","feedback.deleted","feedback.deleteError","export.error"]){
      assert.ok(Object.hasOwn(STRINGS[lang],key),`${lang}: ${key}`);
    }
  }
});

test("quick hide dialog isolates the background, restores focus and translates while covered",async()=>{
  const browser=simulatedMemberBrowser({});
  assert.equal(browser.node("cover-dialog").getAttribute("aria-hidden"),"true");
  await browser.quickHide();
  assert.equal(browser.document.body.classList.contains("covered"),true);
  assert.equal(browser.document.title,"Notes");
  assert.equal(browser.node("shell").getAttribute("aria-hidden"),"true");
  assert.equal(browser.node("shell").inert,true);
  assert.equal(browser.node("cover-dialog").getAttribute("aria-hidden"),null);
  assert.equal(browser.node("cover-dialog").inert,false);
  assert.equal(browser.document.activeElement,browser.node("restore"));
  await browser.setLanguage("tr");
  assert.equal(browser.document.title,"Notlar");
  await browser.restore();
  assert.equal(browser.document.body.classList.contains("covered"),false);
  assert.equal(browser.document.title,"PRIZMAA · Özel Çalışma Alanı");
  assert.equal(browser.node("shell").getAttribute("aria-hidden"),null);
  assert.equal(browser.node("shell").inert,false);
  assert.equal(browser.node("cover-dialog").getAttribute("aria-hidden"),"true");
  assert.equal(browser.document.activeElement,browser.node("quickhide"));
  browser.node("quickhide").focus();
  browser.pressKey("Escape");
  assert.equal(browser.document.body.classList.contains("covered"),true);
  assert.equal(browser.document.activeElement,browser.node("restore"));
  browser.pressKey("Escape");
  assert.equal(browser.document.body.classList.contains("covered"),false);
  assert.equal(browser.document.activeElement,browser.node("quickhide"));
  await browser.quickHide();
  assert.equal(browser.document.activeElement,browser.node("restore"),"second open must focus the restore button inside the active dialog");
  assert.equal(browser.node("cover-dialog").getAttribute("aria-hidden"),null);
  await browser.restore();
  assert.equal(browser.document.activeElement,browser.node("quickhide"));
  browser.pressKey("Escape");
  assert.equal(browser.document.activeElement,browser.node("restore"),"Escape-open must focus the restore button on every open");
  browser.pressKey("Escape");
  assert.equal(browser.document.activeElement,browser.node("quickhide"));
});

test("proof page translates results, reruns on topic change and builds local language links",async()=>{
  const proof=simulatedProofBrowser({initialSearch:"?lang=tr"});
  assert.equal(proof.document.documentElement.lang,"tr");
  assert.equal(proof.document.title,"PRIZMAA · Uyarlanabilir Öğrenme Kanıtı");
  assert.equal(proof.node("decision-tag").textContent,"YETERSİZ KANIT");
  assert.match(proof.node("explanation").textContent,/^Katılımcı yok\. Kanıt kapısı KAPALI kalır/);
  assert.match(proof.node("validation").textContent,/^6\/6 deterministik kontrol bu tarayıcıda geçti\./);
  assert.equal(proof.node("back-link").href,"./index.html?lang=tr");
  assert.equal(proof.replacedUrls.at(-1),"/member/proof.html?lang=tr");
  await proof.click("negative");
  assert.equal(proof.node("decision-tag").textContent,"İNSAN İNCELEMESİ");
  assert.equal(proof.node("events").textContent,"10");
  assert.equal(proof.node("members").textContent,"10");
  assert.equal(proof.node("suggestion").textContent,"Gizlilik açıklamalarını iyileştir");
  assert.match(proof.node("safety").textContent,/Otomatik üretim kodu değişiklikleri: KAPALI · Kullanıcı profilleme: KAPALI/);
  await proof.setLanguage("en");
  assert.equal(proof.document.documentElement.lang,"en");
  assert.equal(proof.document.title,"PRIZMAA · Adaptive Learning Proof");
  assert.equal(proof.node("decision-tag").textContent,"HUMAN REVIEW");
  assert.equal(proof.node("suggestion").textContent,"Improve privacy explanations");
  assert.match(proof.node("explanation").textContent,/^10 independent sample users report poor quality\. Observed quality is low/);
  assert.match(proof.node("validation").textContent,/^6\/6 deterministic checks passed in this browser\./);
  assert.equal(proof.node("back-link").href,"./index.html");
  assert.equal(proof.replacedUrls.at(-1),"/member/proof.html");
  await proof.click("recovery");
  assert.equal(proof.node("decision-tag").textContent,"HEALTHY");
  assert.equal(proof.node("suggestion").textContent,"No change proposed");
  await proof.click("negative");
  await proof.setLanguage("de");
  assert.equal(proof.node("decision-tag").textContent,"MENSCHLICHE PRÜFUNG");
  assert.equal(proof.node("suggestion").textContent,"Datenschutzerklärungen verbessern");
  assert.equal(proof.node("back-link").href,"./index.html?lang=de");
  assert.match(proof.node("validation").textContent,/^6\/6 deterministische Prüfungen/);
  await proof.setTopic("accessibility");
  assert.equal(proof.node("suggestion").textContent,"Tastatur und Kontrast prüfen");
  assert.equal(proof.node("decision-tag").textContent,"MENSCHLICHE PRÜFUNG");
});
