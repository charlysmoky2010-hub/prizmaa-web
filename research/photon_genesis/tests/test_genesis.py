"""Tests for GENESIS phase learning."""
import math
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import genesis  # noqa: E402
import lux  # noqa: E402

IDENTITY = ((1 + 0j, 0j), (0j, 1 + 0j))
TARGET_PARAMS = {"theta1": 0.35, "theta2": 0.6, "phi": 1.1}


class GenesisTests(unittest.TestCase):
    def target(self):
        return lux.mzi_matrix(**TARGET_PARAMS)

    def test_unitary_fidelity_basic_cases(self):
        self.assertAlmostEqual(genesis.unitary_fidelity(IDENTITY, IDENTITY), 1.0, places=12)
        phase = complex(math.cos(0.7), math.sin(0.7))
        rotated = ((phase, 0j), (0j, phase))
        self.assertAlmostEqual(genesis.unitary_fidelity(IDENTITY, rotated), 1.0, places=12)
        flip = ((0j, 1 + 0j), (1 + 0j, 0j))
        self.assertAlmostEqual(genesis.unitary_fidelity(IDENTITY, flip), 0.0, places=12)

    def test_mzi_fidelity_with_own_parameters_is_one(self):
        target = self.target()
        self.assertAlmostEqual(genesis.mzi_fidelity(TARGET_PARAMS, target), 1.0, places=10)
        self.assertAlmostEqual(genesis.mzi_fidelity(TARGET_PARAMS, IDENTITY), genesis.unitary_fidelity(target, IDENTITY), places=12)

    def test_random_mzi_params_are_in_bounds(self):
        rng = random.Random(1)
        for _ in range(20):
            params = genesis.random_mzi_params(rng)
            self.assertEqual(set(params), {"theta1", "theta2", "phi"})
            self.assertTrue(0.0 <= params["theta1"] <= math.pi / 2)
            self.assertTrue(0.0 <= params["theta2"] <= math.pi / 2)
            self.assertTrue(-math.pi <= params["phi"] <= math.pi)

    def test_learner_reaches_target_and_is_deterministic(self):
        target = self.target()
        first = genesis.learn_mzi(target, seed=3, max_evaluations=240, target_fidelity=0.9999)
        second = genesis.learn_mzi(target, seed=3, max_evaluations=240, target_fidelity=0.9999)
        self.assertEqual(first, second)
        self.assertTrue(first["reached_target"])
        self.assertGreaterEqual(first["fidelity"], 0.9999)
        self.assertLessEqual(first["evaluations"], 240)
        self.assertAlmostEqual(genesis.mzi_fidelity(first["params"], target), first["fidelity"], places=12)
        params = first["params"]
        self.assertTrue(0.0 <= params["theta1"] <= math.pi / 2)
        self.assertTrue(0.0 <= params["theta2"] <= math.pi / 2)
        self.assertTrue(-math.pi <= params["phi"] <= math.pi)
        self.assertGreaterEqual(first["fidelity"], first["initial_fidelity"])

    def test_random_search_baseline_is_valid_and_deterministic(self):
        target = self.target()
        first = genesis.random_search_baseline(target, seed=5, samples=64)
        second = genesis.random_search_baseline(target, seed=5, samples=64)
        self.assertEqual(first, second)
        self.assertEqual(first["samples"], 64)
        self.assertGreaterEqual(first["best_fidelity"], first["mean_fidelity"])
        self.assertLessEqual(first["best_fidelity"], 1.0)
        self.assertGreaterEqual(first["mean_fidelity"], 0.0)

    def test_validation(self):
        target = self.target()
        with self.assertRaises(ValueError):
            genesis.unitary_fidelity(IDENTITY, ((1, 0, 0), (0, 1, 0)))
        with self.assertRaises(ValueError):
            genesis.mzi_fidelity({"theta1": 2.0, "theta2": 0.5, "phi": 0.0}, target)
        with self.assertRaises(ValueError):
            genesis.mzi_fidelity({"theta1": 0.5, "theta2": 0.5}, target)
        with self.assertRaises(ValueError):
            genesis.learn_mzi(target, seed=True)
        with self.assertRaises(ValueError):
            genesis.learn_mzi(target, max_evaluations=5)
        with self.assertRaises(ValueError):
            genesis.learn_mzi(target, target_fidelity=0.0)
        with self.assertRaises(ValueError):
            genesis.random_search_baseline(target, samples=0)


if __name__ == "__main__":
    unittest.main()
