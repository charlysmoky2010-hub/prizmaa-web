/**
 * PRIZMAA public-runtime failure diagnosis. Pure functions only: no network,
 * no provider credentials, no user data. A successful diagnosis never
 * authorizes a release, enables signup or claims end-to-end authentication.
 */
const NETWORK_CODES = Object.freeze({
  ENOTFOUND: "dns_name_not_found",
  EAI_AGAIN: "dns_temporary_failure",
  EAI_NONAME: "dns_name_not_found",
  ECONNREFUSED: "connection_refused",
  ECONNRESET: "connection_reset",
  ETIMEDOUT: "timeout",
  UND_ERR_CONNECT_TIMEOUT: "timeout",
  TimeoutError: "timeout",
  AbortError: "timeout",
  CERT_HAS_EXPIRED: "tls_error",
  DEPTH_ZERO_SELF_SIGNED_CERT: "tls_error",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "tls_error",
  ERR_TLS_CERT_ALTNAME_INVALID: "tls_error",
});

const ROOT_CAUSE_ORDER = Object.freeze([
  "dns_name_not_found",
  "project_paused_540",
  "provider_402_service_restriction_or_quota",
  "anonymous_access_not_safely_denied",
  "dns_temporary_failure",
  "timeout",
  "connection_refused",
  "connection_reset",
  "tls_error",
  "provider_5xx",
  "rate_limited",
  "http_not_found",
  "endpoint_rejected_request",
  "unexpected_response_content",
  "network_error",
]);

export function classifyNetworkError(error) {
  const code = String(error?.cause?.code || error?.code || error?.name || "");
  return Object.hasOwn(NETWORK_CODES, code) ? NETWORK_CODES[code] : "network_error";
}

export function classifyHttpStatus(status) {
  if (!Number.isInteger(status)) return "network_error";
  if (status === 402) return "provider_402_service_restriction_or_quota";
  if (status === 429) return "rate_limited";
  if (status === 540) return "project_paused_540";
  if (status >= 500 && status <= 599) return "provider_5xx";
  if (status === 401 || status === 403) return "endpoint_rejected_request";
  if (status === 404) return "http_not_found";
  if (status >= 200 && status <= 299) return "unexpected_response_content";
  return "http_" + status;
}

export function classifyFailedCheck(check) {
  if (check.failure_class) return check.failure_class;
  if (check.error) return classifyNetworkError({ cause: { code: check.error } });
  if (String(check.name).startsWith("anonymous_") && check.status === 200) {
    return "anonymous_access_not_safely_denied";
  }
  return classifyHttpStatus(check.status);
}

export function summarizeRuntimeChecks(checks) {
  if (!Array.isArray(checks)) throw new TypeError("checks must be an array");
  const normalized = checks.map((check) => {
    if (!check || typeof check !== "object" || typeof check.name !== "string" || !check.name ||
        (check.result !== "PASSED" && check.result !== "FAILED")) {
      throw new TypeError("invalid runtime check");
    }
    const failed = check.result !== "PASSED";
    return failed
      ? { name: check.name, result: "FAILED", failure_class: classifyFailedCheck(check) }
      : { name: check.name, result: "PASSED" };
  });
  const failedChecks = normalized.filter((check) => check.result === "FAILED");
  const observed = new Set(failedChecks.map((check) => check.failure_class));
  const root_causes = [
    ...ROOT_CAUSE_ORDER.filter((cause) => observed.has(cause)),
    ...[...observed].filter((cause) => !ROOT_CAUSE_ORDER.includes(cause)),
  ];
  const passed = normalized.length - failedChecks.length;
  return {
    schema: "PRIZMAA_RUNTIME_DIAGNOSIS_V1",
    runtime_status:
      normalized.length > 0 && failedChecks.length === 0
        ? "PUBLIC_RUNTIME_VERIFIED"
        : "PUBLIC_RUNTIME_NOT_VERIFIED",
    attempted: normalized.length,
    passed,
    failed: failedChecks.length,
    failed_checks: failedChecks.map((check) => check.name),
    root_causes,
    release_authorized: false,
    authentication_end_to_end_tested: false,
    personal_data_accessed: false,
  };
}
