"""MAAT: evidence, consistency and source-integrity audit for PHOTON GENESIS.

The module checks a documented JSON evidence envelope (schema, seeds, finite
metrics, limitations, allowed data scope, no unsupported strong claims) and
verifies SHA-256 manifests. It is a structural compatibility layer for PTN
MAAT, not a copy of the PTN MAAT v0.2 research that remains on SSD4TB.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path

EVIDENCE_SCHEMA = "PTN_MAAT_EVIDENCE_V1"
MANIFEST_SCHEMA = "PTN_MAAT_MANIFEST_V1"
ALLOWED_STATUSES = frozenset({"verified_here", "not_verified", "rejected"})
ALLOWED_DATA_SCOPES = frozenset({"synthetic", "public_read_only", "local_test"})
REQUIRED_FIELDS = (
    "schema",
    "id",
    "claim",
    "status",
    "method",
    "data_scope",
    "seeds",
    "metrics",
    "limitations",
)
FORBIDDEN_VERIFIED_CLAIM_TERMS = (
    "quantum advantage",
    "quantum supremacy",
    "artificial consciousness",
    "consciousness achieved",
    "agi",
    "mass gap",
    "physical photonic hardware",
    "hardware implementation",
    "telepathy",
    "teleportation",
    "free energy",
)


def _term_pattern(term):
    """Whole-word, case-insensitive matcher; phrases allow any whitespace."""
    return re.compile(r"\b" + r"\s+".join(re.escape(word) for word in term.split()) + r"\b", re.IGNORECASE)


_OVERCLAIM_PATTERNS = tuple((term, _term_pattern(term)) for term in FORBIDDEN_VERIFIED_CLAIM_TERMS)


def canonical_json(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sha256_obj(obj):
    return sha256_text(canonical_json(obj))


def file_sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _all_finite_numbers(value):
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return math.isfinite(value)
    if isinstance(value, dict):
        return all(_all_finite_numbers(v) for v in value.values())
    if isinstance(value, (list, tuple)):
        return all(_all_finite_numbers(v) for v in value)
    return False


def _has_numeric_leaf(value):
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return math.isfinite(value)
    if isinstance(value, dict):
        return any(_has_numeric_leaf(v) for v in value.values())
    if isinstance(value, (list, tuple)):
        return any(_has_numeric_leaf(v) for v in value)
    return False


def audit_evidence_record(record):
    if not isinstance(record, dict):
        return {"record_id": None, "passed": False, "verdict": "REJECT", "violations": ["RECORD_NOT_OBJECT"]}
    violations = []
    record_id = record.get("id") if isinstance(record.get("id"), str) else None
    for field in REQUIRED_FIELDS:
        if field not in record:
            violations.append(f"MISSING_FIELD:{field}")
    if record.get("schema") != EVIDENCE_SCHEMA:
        violations.append("WRONG_SCHEMA")
    if not isinstance(record.get("id"), str) or not record.get("id"):
        violations.append("INVALID_ID")
    if record.get("status") not in ALLOWED_STATUSES:
        violations.append("INVALID_STATUS")
    if not isinstance(record.get("method"), str) or len(record.get("method", "").strip()) < 8:
        violations.append("METHOD_TOO_SHORT")
    if record.get("data_scope") not in ALLOWED_DATA_SCOPES:
        violations.append("DATA_SCOPE_NOT_ALLOWED")
    seeds = record.get("seeds")
    if not isinstance(seeds, dict) or not seeds or any(
        not isinstance(k, str) or isinstance(v, bool) or not isinstance(v, int) for k, v in seeds.items()
    ):
        violations.append("INVALID_SEEDS")
    metrics = record.get("metrics")
    if not isinstance(metrics, dict) or not _has_numeric_leaf(metrics) or not _all_finite_numbers(metrics):
        violations.append("INVALID_METRICS")
    limitations = record.get("limitations")
    if not isinstance(limitations, list) or not limitations or any(
        not isinstance(item, str) or not item.strip() for item in limitations
    ):
        violations.append("INVALID_LIMITATIONS")
    if record.get("status") == "verified_here":
        claim = record.get("claim")
        if not isinstance(claim, str) or len(claim.strip()) < 10:
            violations.append("CLAIM_TOO_SHORT")
        else:
            for term, pattern in _OVERCLAIM_PATTERNS:
                if pattern.search(claim):
                    violations.append(f"UNSUPPORTED_OVERCLAIM:{term}")
    seen = set()
    violations = [v for v in violations if not (v in seen or seen.add(v))]
    return {
        "record_id": record_id,
        "passed": not violations,
        "verdict": "PASS" if not violations else "REJECT",
        "violations": violations,
    }


def _relative_path(base, relative):
    if not isinstance(relative, str) or not relative or relative.startswith("/") or "\\" in relative:
        raise ValueError("relative path required")
    parts = Path(relative).parts
    if any(part in ("..", "") for part in parts):
        raise ValueError("path traversal is not allowed")
    return (base / relative)


def write_manifest(base_dir, relative_paths, out_path):
    base = Path(base_dir).resolve()
    files = {}
    for relative in sorted(relative_paths):
        target = _relative_path(base, relative).resolve()
        try:
            target.relative_to(base)
        except ValueError as exc:
            raise ValueError("path outside base directory") from exc
        if not target.is_file():
            raise ValueError(f"missing file for manifest: {relative}")
        files[relative] = file_sha256(target)
    manifest = {"schema": MANIFEST_SCHEMA, "hash_algorithm": "sha256", "files": files}
    out = _relative_path(base, out_path)
    out.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return manifest


def verify_manifest(base_dir, manifest):
    if not isinstance(manifest, dict) or manifest.get("schema") != MANIFEST_SCHEMA:
        return {"passed": False, "checked": 0, "problems": ["INVALID_MANIFEST"]}
    files = manifest.get("files")
    if not isinstance(files, dict) or not files:
        return {"passed": False, "checked": 0, "problems": ["EMPTY_MANIFEST"]}
    base = Path(base_dir).resolve()
    problems = []
    for relative, expected in files.items():
        if not isinstance(relative, str) or not isinstance(expected, str) or len(expected) != 64:
            problems.append(f"INVALID_ENTRY:{relative}")
            continue
        try:
            target = _relative_path(base, relative).resolve()
            target.relative_to(base)
        except (ValueError, OSError):
            problems.append(f"PATH_REJECTED:{relative}")
            continue
        if not target.is_file():
            problems.append(f"MISSING_FILE:{relative}")
        elif file_sha256(target) != expected:
            problems.append(f"HASH_MISMATCH:{relative}")
    return {"passed": not problems, "checked": len(files), "problems": problems}


def audit_bundle(results, base_dir, manifest):
    violations = []
    record_audits = []
    if not isinstance(results, dict) or results.get("schema") != EVIDENCE_SCHEMA:
        violations.append("BUNDLE_WRONG_SCHEMA")
    experiments = results.get("experiments") if isinstance(results, dict) else None
    if not isinstance(experiments, list) or not experiments:
        violations.append("NO_EXPERIMENTS")
        experiments = []
    for record in experiments:
        audit = audit_evidence_record(record)
        record_audits.append(audit)
        violations.extend(f"RECORD:{audit['record_id']}:{item}" for item in audit["violations"])
    seen_ids = set()
    duplicate_ids = []
    for record in experiments:
        record_id = record.get("id") if isinstance(record, dict) else None
        if isinstance(record_id, str) and record_id:
            if record_id in seen_ids and record_id not in duplicate_ids:
                duplicate_ids.append(record_id)
            seen_ids.add(record_id)
    violations.extend(f"DUPLICATE_RECORD_ID:{record_id}" for record_id in duplicate_ids)
    manifest_audit = verify_manifest(base_dir, manifest)
    violations.extend(f"MANIFEST:{item}" for item in manifest_audit["problems"])
    passed = not violations and bool(record_audits) and all(audit["passed"] for audit in record_audits)
    return {
        "schema": "PTN_MAAT_AUDIT_V1",
        "passed": passed,
        "verdict": "PASS" if passed else "REJECT",
        "record_audits": record_audits,
        "manifest_audit": manifest_audit,
        "violations": violations,
    }
