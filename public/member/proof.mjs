import {learnFromSyntheticRatings,decideQuality} from "./quality-learning.mjs";
import { DEFAULT_LANGUAGE, applyTranslations, languageFromSearch, localizedHref, normalizeLanguage, replaceLanguageInUrl, translate } from "./i18n.mjs";
const el=id=>document.getElementById(id),topic=()=>el("topic").value;
const sampleUsers=Array.from({length:10},(_,i)=>"synthetic-"+String(i+1));
const scenarios={
  empty:{label:"proof.label.empty",records:()=>[]},
  flood:{label:"proof.label.flood",records:()=>Array.from({length:1000},()=>({actor:"only-one-actor",rating:1}))},
  negative:{label:"proof.label.negative",records:()=>sampleUsers.map(actor=>({actor,rating:1}))},
  recovery:{label:"proof.label.recovery",records:()=>{
    const base=sampleUsers.map(actor=>({actor,rating:1}));
    const better=sampleUsers.flatMap(actor=>Array.from({length:10},()=>({actor,rating:5})));
    return [...base,...better];
  }}
};
let language=DEFAULT_LANGUAGE,currentScenario="empty",currentResult=null,validationPassed=0,validationTotal=0;
const t=(key,params=null)=>translate(language,key,params);
function renderResult(){
  const result=currentResult;
  if(!result)return;
  el("decision-tag").textContent=t("proof.decision."+result.decision);
  el("priority").textContent=String(result.priority);
  el("suggestion").textContent=result.proposed_change?t("proof.action."+result.proposed_change):t("proof.noChange");
  el("explanation").textContent=t("proof.explain."+result.decision,{label:t(scenarios[currentScenario].label)});
  el("safety").textContent=t("proof.dynamicSafety",{
    changes:t(result.automatic_code_changes?"proof.enabled":"proof.disabled"),
    profiling:t(result.automatic_member_profiling?"proof.enabled":"proof.disabled")
  });
}
function runScenario(id){
  if(!Object.hasOwn(scenarios,id))return;
  currentScenario=id;
  const result=learnFromSyntheticRatings(topic(),scenarios[id].records());
  currentResult=result;
  el("events").textContent=String(result.evidence_count);
  el("members").textContent=String(result.distinct_members);
  el("smoothed").textContent=result.smoothed_mean.toFixed(2);
  renderResult();
}
function renderValidation(){
  el("validation").textContent=t("proof.validationResult",{passed:validationPassed,total:validationTotal});
}
function computeValidation(){
  const checks=[
    [0,0,3,"insufficient_evidence"],[100,1,1,"insufficient_evidence"],
    [9,9,1,"insufficient_evidence"],[10,10,2.7,"human_review"],
    [12,12,3.1,"watch"],[15,15,4.2,"healthy"]
  ];
  let passed=0;
  for(const [events,members,mean,expected] of checks){
    const v=decideQuality("privacy",events,members,mean);
    if(v.decision===expected&&!v.automatic_code_changes&&!v.automatic_member_profiling)passed++;
  }
  validationPassed=passed;validationTotal=checks.length;
}
const languageSelect=el("lang");
function setLanguage(next){
  language=applyTranslations(document,normalizeLanguage(next));
  if(languageSelect)languageSelect.value=language;
  const back=el("back-link");
  if(back)back.href=localizedHref("./index.html",language);
  document.title=t("proof.metaTitle");
  renderValidation();
  renderResult();
  if(typeof history!=="undefined"&&typeof location!=="undefined")replaceLanguageInUrl(history,location,language);
}
if(languageSelect)languageSelect.addEventListener("change",()=>setLanguage(languageSelect.value));
el("empty").addEventListener("click",()=>runScenario("empty"));
el("flood").addEventListener("click",()=>runScenario("flood"));
el("negative").addEventListener("click",()=>runScenario("negative"));
el("recovery").addEventListener("click",()=>runScenario("recovery"));
el("topic").addEventListener("change",()=>{if(currentResult)runScenario(currentScenario);});
computeValidation();
setLanguage(normalizeLanguage(languageFromSearch(typeof location!=="undefined"?location.search:"")));
runScenario("empty");
