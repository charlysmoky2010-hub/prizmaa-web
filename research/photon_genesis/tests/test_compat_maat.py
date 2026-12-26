"""PTN MAAT compatibility tests for PHOTON GENESIS evidence.

Contract under test (PTN_MAAT_EVIDENCE_V1 / PTN_MAAT_MANIFEST_V1 / PTN_MAAT_AUDIT_V1):
  - the evidence bundle is reproducible byte-for-byte from the seeded experiments;
  - the committed manifest verifies against the committed results file;
  - the committed audit passes and matches a fresh audit;
  - every record uses synthetic data, integer seeds, finite numeric metrics and
    explicit limitations, and makes no unsupported strong claim;
  - source hashes in the bundle match the current source files;
  - tampered evidence is rejected by the audit.

This is a structural compatibility layer for PTN MAAT. It does not run or claim
to be the original PTN MAAT v0.2 research, which remains on SSD4TB.
"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
EXPERIMENTS_DIR = ROOT / "experiments"
if str(EXPERIMENTS_DIR) not in sys.path:
    sys.path.insert(0, str(EXPERIMENTS_DIR))

import maat  # noqa: E402
import run_experiments  # noqa: E402

EVIDENCE_DIR = ROOT / "evidence"
EXPECTED_IDS = [
    "lux_power_conservation_and_interference",
    "pbit_quantization_roundtrip",
    "mnemos_vs_nearest_neighbor",
    "genesis_mzi_phase_learning",
    "autos_calibration_fault_detection",
    "chronos_replay_and_tamper_detection",
]


class MaatCompatibilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.results_path = EVIDENCE_DIR / "experiment_results.json"
        cls.manifest_path = EVIDENCE_DIR / "experiment_manifest.json"
        cls.audit_path = EVIDENCE_DIR / "maat_audit.json"
        for path in (cls.results_path, cls.manifest_path, cls.audit_path):
            if not path.is_file():
                raise AssertionError(f"missing evidence file: {path}; run experiments/run_experiments.py")
        cls.results_text = cls.results_path.read_text(encoding="utf-8")
        cls.bundle = json.loads(cls.results_text)
        cls.manifest = json.loads(cls.manifest_path.read_text(encoding="utf-8"))
        cls.audit = json.loads(cls.audit_path.read_text(encoding="utf-8"))

    def test_regenerated_bundle_matches_committed_results_byte_for_byte(self):
        regenerated = run_experiments.results_text(run_experiments.build_experiment_bundle())
        self.assertEqual(regenerated, self.results_text)

    def test_bundle_uses_expected_schema_and_record_ids(self):
        self.assertEqual(self.bundle["schema"], maat.EVIDENCE_SCHEMA)
        self.assertEqual(self.bundle["program"], "PHOTON_GENESIS")
        self.assertEqual(self.bundle["data_scope"], "synthetic")
        self.assertIn("scope_note", self.bundle)
        ids = [record["id"] for record in self.bundle["experiments"]]
        self.assertEqual(ids, EXPECTED_IDS)

    def test_committed_manifest_verifies(self):
        self.assertEqual(self.manifest["schema"], maat.MANIFEST_SCHEMA)
        self.assertEqual(self.manifest["hash_algorithm"], "sha256")
        self.assertEqual(set(self.manifest["files"]), {"experiment_results.json"})
        self.assertEqual(self.manifest["files"]["experiment_results.json"], maat.sha256_text(self.results_text))
        verification = maat.verify_manifest(EVIDENCE_DIR, self.manifest)
        self.assertTrue(verification["passed"], verification)
        self.assertEqual(verification["checked"], 1)

    def test_committed_audit_passes_and_is_reproducible(self):
        self.assertTrue(self.audit["passed"], self.audit["violations"])
        self.assertEqual(self.audit["verdict"], "PASS")
        self.assertEqual(self.audit["schema"], "PTN_MAAT_AUDIT_V1")
        self.assertEqual(self.audit["violations"], [])
        self.assertEqual(self.audit["manifest_audit"]["checked"], 1)
        fresh = maat.audit_bundle(self.bundle, EVIDENCE_DIR, self.manifest)
        self.assertEqual(fresh, self.audit)
        self.assertEqual([item["record_id"] for item in self.audit["record_audits"]], EXPECTED_IDS)
        self.assertTrue(all(item["passed"] for item in self.audit["record_audits"]))

    def test_every_record_meets_ptn_maat_evidence_contract(self):
        for record in self.bundle["experiments"]:
            audit = maat.audit_evidence_record(record)
            self.assertTrue(audit["passed"], audit)
            for field in maat.REQUIRED_FIELDS:
                self.assertIn(field, record)
            self.assertEqual(record["status"], "verified_here")
            self.assertEqual(record["data_scope"], "synthetic")
            self.assertTrue(record["seeds"])
            self.assertTrue(all(isinstance(v, int) and not isinstance(v, bool) for v in record["seeds"].values()))
            self.assertTrue(record["limitations"])
            self.assertIsInstance(record["metrics"], dict)
            command = json.dumps(record, allow_nan=False)
            self.assertNotIn("NaN", command)
            self.assertNotIn("Infinity", command)

    def test_source_hashes_match_current_sources(self):
        source_hashes = self.bundle["source_sha256"]
        self.assertEqual(set(source_hashes), set(run_experiments.SOURCE_FILES))
        for relative, expected in source_hashes.items():
            self.assertEqual(maat.file_sha256(ROOT / relative), expected, f"stale evidence source hash: {relative}")

    def test_tampered_evidence_copy_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            copy_dir = Path(tmp) / "evidence"
            shutil.copytree(EVIDENCE_DIR, copy_dir)
            tampered_text = (copy_dir / "experiment_results.json").read_text(encoding="utf-8").replace(
                '"status": "verified_here"', '"status": "proven"', 1
            )
            (copy_dir / "experiment_results.json").write_text(tampered_text, encoding="utf-8")
            manifest_copy = json.loads((copy_dir / "experiment_manifest.json").read_text(encoding="utf-8"))
            verification = maat.verify_manifest(copy_dir, manifest_copy)
            self.assertFalse(verification["passed"])
            self.assertIn("HASH_MISMATCH:experiment_results.json", verification["problems"])
            tampered_bundle = json.loads(tampered_text)
            audit = maat.audit_bundle(tampered_bundle, copy_dir, manifest_copy)
            self.assertFalse(audit["passed"])
            self.assertTrue(any(v.startswith("MANIFEST:HASH_MISMATCH") for v in audit["violations"]))
            self.assertTrue(any(v.startswith("RECORD:") and "INVALID_STATUS" in v for v in audit["violations"]))

    def test_overclaim_injected_into_evidence_is_rejected(self):
        tampered = json.loads(self.results_text)
        tampered["experiments"][0]["claim"] = "This proves artificial consciousness on synthetic data."
        audit = maat.audit_bundle(tampered, EVIDENCE_DIR, self.manifest)
        self.assertFalse(audit["passed"])
        self.assertTrue(any("UNSUPPORTED_OVERCLAIM:artificial consciousness" in v for v in audit["violations"]))

    def test_committed_audit_file_matches_fresh_serialization(self):
        expected = json.dumps(self.audit, indent=2, sort_keys=True, ensure_ascii=False, allow_nan=False) + "\n"
        self.assertEqual(self.audit_path.read_text(encoding="utf-8"), expected)


if __name__ == "__main__":
    unittest.main()
