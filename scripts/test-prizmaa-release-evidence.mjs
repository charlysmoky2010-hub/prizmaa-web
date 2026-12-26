import test from "node:test";
import assert from "node:assert/strict";
import {assessReleaseEvidence} from "./prizmaa-release-evidence.mjs";

const SHA="a".repeat(40);
const complete=()=>({
  source_repo:"charlysmoky2010-hub/prizmaa-web", reviewed_commit:SHA,
  deployed_commit:SHA, deployment_state:"READY",
  backend_status:"ACTIVE_HEALTHY",auth_health_http_status:200,
  anonymous_rls_result:"DENIED_OR_EMPTY",reviewed_adult_auth_e2e:true,
  mutual_consent_chat_e2e:true,own_data_rights_e2e:true,
});

test("no evidence remains blocked",()=>{
  const r=assessReleaseEvidence();
  assert.equal(r.status,"SOURCE_UNVERIFIED");
  assert.equal(r.release_authorized,false);
  assert.ok(r.gaps.length>0);
});
test("inactive backend blocks despite READY preview",()=>{
  const r=assessReleaseEvidence({...complete(),backend_status:"INACTIVE"});
  assert.equal(r.status,"BACKEND_INACTIVE");
  assert.equal(r.checks.preview_build_ready,true);
  assert.equal(r.checks.backend_active,false);
});
test("wrong repository never counts as reviewed PRIZMAA build",()=>{
  const r=assessReleaseEvidence({...complete(),source_repo:"other/repo"});
  assert.equal(r.status,"SOURCE_UNVERIFIED");
  assert.equal(r.checks.correct_reviewed_source,false);
});
test("mismatched or partial SHA cannot prove deployed source",()=>{
  for (const diff of [{deployed_commit:"b".repeat(40)},{reviewed_commit:"abc"}]){
    assert.equal(assessReleaseEvidence({...complete(),...diff}).checks.correct_reviewed_source,false);
  }
});
test("HTTP 402 cannot be treated as operational Auth",()=>{
  const r=assessReleaseEvidence({...complete(),auth_health_http_status:402});
  assert.equal(r.status,"RELEASE_BLOCKED");
  assert.equal(r.checks.public_auth_healthy,false);
});
test("adult invitation and mutual consent require independent E2E",()=>{
  const r=assessReleaseEvidence({...complete(),reviewed_adult_auth_e2e:false,
    mutual_consent_chat_e2e:false});
  assert.equal(r.status,"RELEASE_BLOCKED");
  assert.ok(r.gaps.includes("approved_adult_e2e"));
  assert.ok(r.gaps.includes("mutual_consent_messaging_e2e"));
});
test("all checked claims still cannot automatically publish",()=>{
  const r=assessReleaseEvidence(complete());
  assert.equal(r.status,"HUMAN_REVIEW_REQUIRED");
  assert.deepEqual(r.gaps,[]);
  assert.equal(r.release_authorized,false);
  assert.equal(r.auto_deploy_authorized,false);
  assert.equal(r.actual_users_tested,false);
  assert.equal(r.inputs_are_untrusted_claims,true);
});
test("no destructive, billing, privacy or signup bypasses",()=>{
  for (const input of [{},{backend_status:"INACTIVE"},complete()]){
    const r=assessReleaseEvidence(input);
    assert.equal(r.destructive_cleanup_authorized,false);
    assert.equal(r.payment_or_billing_change_authorized,false);
    assert.equal(r.public_signup_enabled,false);
    assert.equal(r.member_discovery_enabled,false);
    assert.equal(r.auto_reactivate_project,false);
  }
});
test("input type confusion fails closed",()=>{
  for(const raw of [null,false,1,"READY",[],{deployment_state:true}]){
    const r=assessReleaseEvidence(raw);
    assert.equal(r.release_authorized,false);
    assert.ok(r.gaps.length>0);
  }
});
