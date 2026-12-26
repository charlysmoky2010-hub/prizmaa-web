/**
 * PRIZMAA release evidence gate. Pure and read-only; inputs are claims, not
 * authenticated provider attestations. Never changes auth, RLS or deployments.
 */
const REQUIRED_REPO="charlysmoky2010-hub/prizmaa-web";
const SHA=/^[a-f0-9]{40}$/i;

export function assessReleaseEvidence(raw={}) {
  const e=raw && typeof raw==="object" && !Array.isArray(raw)?raw:{};
  const sourceMatch=e.source_repo===REQUIRED_REPO &&
    typeof e.reviewed_commit==="string" && SHA.test(e.reviewed_commit) &&
    e.deployed_commit===e.reviewed_commit;
  const checks={
    correct_reviewed_source:sourceMatch,
    preview_build_ready:e.deployment_state==="READY",
    backend_active:e.backend_status==="ACTIVE_HEALTHY",
    public_auth_healthy:e.auth_health_http_status===200,
    anonymous_rls_checked:e.anonymous_rls_result==="DENIED_OR_EMPTY",
    approved_adult_e2e:e.reviewed_adult_auth_e2e===true,
    mutual_consent_messaging_e2e:e.mutual_consent_chat_e2e===true,
    account_export_deletion_e2e:e.own_data_rights_e2e===true,
  };
  const gaps=Object.entries(checks).filter(([,pass])=>!pass).map(([name])=>name);
  const inactive=e.backend_status==="INACTIVE";
  const wrongSource= !checks.correct_reviewed_source;
  const status=inactive?"BACKEND_INACTIVE":
    wrongSource?"SOURCE_UNVERIFIED":
    gaps.length?"RELEASE_BLOCKED":"HUMAN_REVIEW_REQUIRED";
  const actions=[
    ...(inactive?["confirm_free_tier_reactivation_options_without_changing_billing_or_data"]:[]),
    ...(wrongSource?["verify_deployment_repository_and_exact_commit"]:[]),
    ...(!checks.public_auth_healthy?["independently_probe_auth_health_read_only"]:[]),
    ...(!checks.anonymous_rls_checked?["verify_anonymous_access_denial_no_user_data"]:[]),
    ...(!checks.approved_adult_e2e||!checks.mutual_consent_messaging_e2e?
      ["run_authorized_real_member_end_to_end_when_backend_available"]:[]),
    ...(!checks.account_export_deletion_e2e?["verify_data_rights_with_approved_test_account"]:[]),
  ];
  return {
    schema:"PRIZMAA_RELEASE_EVIDENCE_V1",
    status,
    checks,
    gaps,
    next_safe_actions:actions,
    diagnostic_only:true,
    inputs_are_untrusted_claims:true,
    public_signup_enabled:false,
    member_discovery_enabled:false,
    auto_reactivate_project:false,
    payment_or_billing_change_authorized:false,
    destructive_cleanup_authorized:false,
    auto_deploy_authorized:false,
    release_authorized:false,
    actual_users_tested:false,
  };
}
