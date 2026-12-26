import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyNetworkError,
  classifyHttpStatus,
  summarizeRuntimeChecks,
} from "./prizmaa-runtime-diagnosis.mjs";

const NAMES = [
  "beta_home",
  "beta_app_js",
  "beta_core_js",
  "beta_styles",
  "beta_proof",
  "beta_proof_js",
  "supabase_auth_health",
  "anonymous_prizmaa_private_members",
  "anonymous_prizmaa_private_profiles",
];

function checksWith(overrides = {}) {
  return NAMES.map((name) => ({ name, result: "PASSED", ...(overrides[name] || {}) }));
}

function deepFreeze(value) {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}

test("network errors are classified without guessing provider state", () => {
  assert.equal(classifyNetworkError({ cause: { code: "ENOTFOUND" } }), "dns_name_not_found");
  assert.equal(classifyNetworkError({ code: "EAI_AGAIN" }), "dns_temporary_failure");
  assert.equal(classifyNetworkError({ name: "TimeoutError" }), "timeout");
  assert.equal(classifyNetworkError({ name: "AbortError" }), "timeout");
  assert.equal(classifyNetworkError({ cause: { code: "ECONNREFUSED" } }), "connection_refused");
  assert.equal(classifyNetworkError({ cause: { code: "CERT_HAS_EXPIRED" } }), "tls_error");
  assert.equal(classifyNetworkError(new TypeError("fetch failed")), "network_error");
  assert.equal(classifyNetworkError(undefined), "network_error");
});

test("HTTP failures keep 402 quota distinct from paused 540 and 5xx", () => {
  assert.equal(classifyHttpStatus(402), "provider_402_service_restriction_or_quota");
  assert.equal(classifyHttpStatus(429), "rate_limited");
  assert.equal(classifyHttpStatus(540), "project_paused_540");
  assert.equal(classifyHttpStatus(503), "provider_5xx");
  assert.equal(classifyHttpStatus(404), "http_not_found");
  assert.equal(classifyHttpStatus(200), "unexpected_response_content");
  assert.equal(classifyHttpStatus(null), "network_error");
  assert.equal(classifyHttpStatus("402"), "network_error");
});

test("nine passing public checks are verified only as public runtime", () => {
  const result = summarizeRuntimeChecks(checksWith());
  assert.equal(result.schema, "PRIZMAA_RUNTIME_DIAGNOSIS_V1");
  assert.equal(result.runtime_status, "PUBLIC_RUNTIME_VERIFIED");
  assert.equal(result.attempted, 9);
  assert.equal(result.passed, 9);
  assert.equal(result.failed, 0);
  assert.deepEqual(result.failed_checks, []);
  assert.deepEqual(result.root_causes, []);
  assert.equal(result.release_authorized, false);
  assert.equal(result.authentication_end_to_end_tested, false);
  assert.equal(result.personal_data_accessed, false);
});

test("the observed 6/9 outage is reported as dns_name_not_found without a release claim", () => {
  const dnsFailure = { result: "FAILED", error: "ENOTFOUND" };
  const result = summarizeRuntimeChecks(checksWith({
    supabase_auth_health: dnsFailure,
    anonymous_prizmaa_private_members: dnsFailure,
    anonymous_prizmaa_private_profiles: dnsFailure,
  }));
  assert.equal(result.runtime_status, "PUBLIC_RUNTIME_NOT_VERIFIED");
  assert.equal(result.passed, 6);
  assert.equal(result.failed, 3);
  assert.deepEqual(result.failed_checks, [
    "supabase_auth_health",
    "anonymous_prizmaa_private_members",
    "anonymous_prizmaa_private_profiles",
  ]);
  assert.deepEqual(result.root_causes, ["dns_name_not_found"]);
  assert.equal(result.release_authorized, false);
});

test("402 quota restriction, 540 paused project and DNS failure stay distinguishable", () => {
  const quota = summarizeRuntimeChecks(checksWith({
    supabase_auth_health: { result: "FAILED", status: 402 },
  }));
  assert.deepEqual(quota.root_causes, ["provider_402_service_restriction_or_quota"]);

  const paused = summarizeRuntimeChecks(checksWith({
    supabase_auth_health: { result: "FAILED", status: 540 },
    anonymous_prizmaa_private_members: { result: "FAILED", status: 540 },
    anonymous_prizmaa_private_profiles: { result: "FAILED", status: 540 },
  }));
  assert.deepEqual(paused.root_causes, ["project_paused_540"]);

  const dns = summarizeRuntimeChecks(checksWith({
    supabase_auth_health: { result: "FAILED", error: "ENOTFOUND" },
  }));
  assert.deepEqual(dns.root_causes, ["dns_name_not_found"]);
});

test("a 200 response that exposes private table rows is called out separately", () => {
  const result = summarizeRuntimeChecks(checksWith({
    anonymous_prizmaa_private_members: { result: "FAILED", status: 200 },
  }));
  assert.deepEqual(result.root_causes, ["anonymous_access_not_safely_denied"]);
  assert.equal(result.runtime_status, "PUBLIC_RUNTIME_NOT_VERIFIED");
});

test("duplicate and mixed failures are deduplicated in a stable order", () => {
  const result = summarizeRuntimeChecks(checksWith({
    supabase_auth_health: { result: "FAILED", status: 402 },
    anonymous_prizmaa_private_members: { result: "FAILED", error: "ENOTFOUND" },
    anonymous_prizmaa_private_profiles: { result: "FAILED", error: "ENOTFOUND" },
    beta_home: { result: "FAILED", status: 503 },
  }));
  assert.deepEqual(result.root_causes, [
    "dns_name_not_found",
    "provider_402_service_restriction_or_quota",
    "provider_5xx",
  ]);
  assert.equal(result.failed, 4);
  assert.equal(result.passed, 5);
});

test("diagnosis is pure and rejects malformed checks", () => {
  const input = deepFreeze(checksWith({ beta_home: { result: "FAILED", error: "ETIMEDOUT" } }));
  const snapshot = JSON.stringify(input);
  const result = summarizeRuntimeChecks(input);
  assert.equal(JSON.stringify(input), snapshot);
  assert.deepEqual(result.root_causes, ["timeout"]);
  assert.equal(Object.hasOwn(input[0], "failure_class"), false);
  assert.throws(() => summarizeRuntimeChecks(null), TypeError);
  assert.throws(() => summarizeRuntimeChecks("checks"), TypeError);
  assert.throws(() => summarizeRuntimeChecks({}), TypeError);
  assert.throws(() => summarizeRuntimeChecks([null]), TypeError);
  assert.throws(() => summarizeRuntimeChecks([{ name: "" }]), TypeError);
  assert.throws(() => summarizeRuntimeChecks([{ name: "x" }]), TypeError);
  const singlePassing = summarizeRuntimeChecks([{ name: "x", result: "PASSED", status: 200 }]);
  assert.equal(singlePassing.runtime_status, "PUBLIC_RUNTIME_VERIFIED");
});
