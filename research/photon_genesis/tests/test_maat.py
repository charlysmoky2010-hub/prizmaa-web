"""Tests for the MAAT evidence and manifest audit layer."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import maat  # noqa: E402


def make_record(**overrides):
    record = {
        "schema": maat.EVIDENCE_SCHEMA,
        "id": "demo_experiment",
        "claim": "A synthetic demo experiment checks that evidence fields are validated.",
        "status": "verified_here",
        "method": "Seeded synthetic check with fixed parameters.",
        "data_scope": "synthetic",
        "seeds": {"demo": 123},
        "metrics": {"samples": 10, "error": 0.01},
        "limitations": ["Synthetic data only."],
    }
    record.update(overrides)
    return record


class MaatRecordTests(unittest.TestCase):
    def test_valid_record_passes(self):
        audit = maat.audit_evidence_record(make_record())
        self.assertTrue(audit["passed"])
        self.assertEqual(audit["verdict"], "PASS")
        self.assertEqual(audit["violations"], [])

    def test_not_verified_and_rejected_statuses_are_allowed(self):
        for status in ("not_verified", "rejected"):
            audit = maat.audit_evidence_record(make_record(status=status))
            self.assertTrue(audit["passed"], audit)

    def test_missing_or_invalid_fields_are_rejected(self):
        cases = [
            make_record(schema="OTHER_SCHEMA"),
            make_record(id=""),
            make_record(status="proven"),
            make_record(method="short"),
            make_record(data_scope="production_users"),
            make_record(seeds={}),
            make_record(seeds={"demo": True}),
            make_record(seeds={"demo": "123"}),
            make_record(metrics={}),
            make_record(metrics={"samples": "ten"}),
            make_record(metrics={"samples": float("nan")}),
            make_record(metrics={"samples": 10, "nested": [float("inf")]}),
            make_record(limitations=[]),
            make_record(limitations=["  "]),
            make_record(claim="too short"),
        ]
        for record in cases:
            self.assertFalse(maat.audit_evidence_record(record)["passed"], record)
        missing = make_record()
        del missing["seeds"]
        audit = maat.audit_evidence_record(missing)
        self.assertIn("MISSING_FIELD:seeds", audit["violations"])
        non_object = maat.audit_evidence_record(["not", "a", "record"])
        self.assertEqual(non_object["violations"], ["RECORD_NOT_OBJECT"])

    def test_unsupported_overclaim_is_rejected_only_when_verified(self):
        bad = make_record(claim="This experiment demonstrates quantum advantage on synthetic data.")
        audit = maat.audit_evidence_record(bad)
        self.assertFalse(audit["passed"])
        self.assertIn("UNSUPPORTED_OVERCLAIM:quantum advantage", audit["violations"])
        self.assertTrue(maat.audit_evidence_record({**bad, "status": "not_verified"})["passed"])
        for term in ("artificial consciousness", "mass gap", "physical photonic hardware"):
            record = make_record(claim=f"Claim text about {term} without evidence.")
            self.assertIn(f"UNSUPPORTED_OVERCLAIM:{term}", maat.audit_evidence_record(record)["violations"])

    def test_overclaim_matcher_uses_word_boundaries(self):
        for claim in (
            "This experiment uses imagination and aging models with packaging data.",
            "A magical synthetic demo with no strong claim.",
        ):
            audit = maat.audit_evidence_record(make_record(claim=claim))
            self.assertTrue(audit["passed"], audit)
        for claim in (
            "The system is an AGI built from synthetic checks.",
            "This run demonstrates Quantum   Advantage on synthetic data.",
        ):
            audit = maat.audit_evidence_record(make_record(claim=claim))
            self.assertFalse(audit["passed"], claim)
            self.assertTrue(any(v.startswith("UNSUPPORTED_OVERCLAIM:") for v in audit["violations"]), audit)

    def test_boolean_metric_is_not_accepted_as_number(self):
        audit = maat.audit_evidence_record(make_record(metrics={"ok": True}))
        self.assertIn("INVALID_METRICS", audit["violations"])

    def test_canonical_json_and_object_hash_are_stable(self):
        self.assertEqual(maat.sha256_obj({"b": 1, "a": 2}), maat.sha256_obj({"a": 2, "b": 1}))
        self.assertEqual(len(maat.sha256_obj({"a": 1})), 64)


class MaatManifestTests(unittest.TestCase):
    def test_manifest_write_verify_and_tamper(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / "a.txt").write_text("alpha\n", encoding="utf-8")
            (base / "sub").mkdir()
            (base / "sub" / "b.txt").write_text("beta\n", encoding="utf-8")
            manifest = maat.write_manifest(base, ["a.txt", "sub/b.txt"], "manifest.json")
            self.assertEqual(manifest["schema"], maat.MANIFEST_SCHEMA)
            self.assertEqual(set(manifest["files"]), {"a.txt", "sub/b.txt"})
            self.assertTrue(maat.verify_manifest(base, manifest)["passed"])
            self.assertEqual(maat.verify_manifest(base, manifest)["checked"], 2)

            (base / "a.txt").write_text("tampered\n", encoding="utf-8")
            result = maat.verify_manifest(base, manifest)
            self.assertFalse(result["passed"])
            self.assertIn("HASH_MISMATCH:a.txt", result["problems"])

            (base / "sub" / "b.txt").unlink()
            result = maat.verify_manifest(base, manifest)
            self.assertIn("MISSING_FILE:sub/b.txt", result["problems"])

            invalid = maat.verify_manifest(base, {"schema": "wrong"})
            self.assertEqual(invalid["problems"], ["INVALID_MANIFEST"])
            empty = maat.verify_manifest(base, {"schema": maat.MANIFEST_SCHEMA, "files": {}})
            self.assertEqual(empty["problems"], ["EMPTY_MANIFEST"])

    def test_manifest_rejects_path_traversal_and_absolute_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / "ok.txt").write_text("ok\n", encoding="utf-8")
            for bad in ("../outside.txt", "/etc/passwd", "sub/../../x.txt", "sub\\x.txt", ""):
                with self.assertRaises(ValueError):
                    maat.write_manifest(base, [bad], "manifest.json")
            manifest = {
                "schema": maat.MANIFEST_SCHEMA,
                "files": {"../outside.txt": "0" * 64, "/etc/passwd": "0" * 64, "ok.txt": "short"},
            }
            result = maat.verify_manifest(base, manifest)
            self.assertFalse(result["passed"])
            self.assertTrue(any(p.startswith("PATH_REJECTED:") for p in result["problems"]))
            self.assertTrue(any(p.startswith("INVALID_ENTRY:") for p in result["problems"]))


class MaatBundleTests(unittest.TestCase):
    def write_bundle(self, base, bundle):
        (base / "experiment_results.json").write_text(
            json.dumps(bundle, sort_keys=True, indent=2, allow_nan=False), encoding="utf-8"
        )
        return maat.write_manifest(base, ["experiment_results.json"], "manifest.json")

    def test_bundle_audit_passes_and_rejects_tampered_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            bundle = {
                "schema": maat.EVIDENCE_SCHEMA,
                "experiments": [make_record(), make_record(id="second_experiment")],
            }
            manifest = self.write_bundle(base, bundle)
            audit = maat.audit_bundle(bundle, base, manifest)
            self.assertTrue(audit["passed"], audit)
            self.assertEqual(audit["verdict"], "PASS")
            self.assertEqual(len(audit["record_audits"]), 2)
            self.assertEqual(audit["violations"], [])

            (base / "experiment_results.json").write_text("{}", encoding="utf-8")
            audit = maat.audit_bundle(bundle, base, manifest)
            self.assertFalse(audit["passed"])
            self.assertIn("MANIFEST:HASH_MISMATCH:experiment_results.json", audit["violations"])

    def test_bundle_audit_rejects_bad_or_duplicate_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            duplicated = {
                "schema": maat.EVIDENCE_SCHEMA,
                "experiments": [make_record(), make_record()],
            }
            manifest = self.write_bundle(base, duplicated)
            audit = maat.audit_bundle(duplicated, base, manifest)
            self.assertFalse(audit["passed"])
            self.assertIn("DUPLICATE_RECORD_ID:demo_experiment", audit["violations"])

            invalid = {"schema": maat.EVIDENCE_SCHEMA, "experiments": [make_record(status="proven")]}
            manifest = self.write_bundle(base, invalid)
            audit = maat.audit_bundle(invalid, base, manifest)
            self.assertFalse(audit["passed"])
            self.assertTrue(any(v.startswith("RECORD:demo_experiment:INVALID_STATUS") for v in audit["violations"]))

            empty = {"schema": maat.EVIDENCE_SCHEMA, "experiments": []}
            manifest = self.write_bundle(base, empty)
            audit = maat.audit_bundle(empty, base, manifest)
            self.assertIn("NO_EXPERIMENTS", audit["violations"])

            wrong = {"schema": "WRONG", "experiments": [make_record()]}
            manifest = self.write_bundle(base, wrong)
            audit = maat.audit_bundle(wrong, base, manifest)
            self.assertIn("BUNDLE_WRONG_SCHEMA", audit["violations"])


if __name__ == "__main__":
    unittest.main()
