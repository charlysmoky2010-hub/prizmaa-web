"""Tests for the AUTOS self-model."""
import math
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import autos  # noqa: E402


class AutosTests(unittest.TestCase):
    def make_model(self):
        return autos.AutoSelfModel(
            initial_uncertainty=0.02,
            tolerance=0.005,
            min_uncertainty=0.0005,
            max_uncertainty=0.25,
            sigma_limit=4.0,
        )

    def test_first_observation_uses_declared_bound(self):
        model = self.make_model()
        obs = model.observe(0.5, 0.52)
        self.assertEqual(obs.seq, 1)
        self.assertAlmostEqual(obs.residual, 0.02, places=12)
        self.assertAlmostEqual(obs.bound, 0.08, places=12)
        self.assertTrue(obs.within_bounds)
        self.assertEqual(obs.flags, ())

    def test_out_of_bounds_observation_is_flagged(self):
        model = self.make_model()
        obs = model.observe(0.5, 0.7)
        self.assertFalse(obs.within_bounds)
        self.assertEqual(obs.flags, ("OUT_OF_BOUNDS",))
        self.assertEqual(model.out_of_bounds, 1)
        summary = model.summary()
        self.assertFalse(summary["healthy"])
        self.assertEqual(summary["out_of_bounds"], 1)
        self.assertEqual(summary["in_bound_samples"], 0)
        self.assertEqual(summary["uncertainty"], 0.02)

    def test_fault_is_not_absorbed_into_uncertainty(self):
        model = self.make_model()
        for _ in range(10):
            observation = model.observe(0.5, 0.5)
            self.assertTrue(observation.within_bounds)
        for _ in range(20):
            observation = model.observe(0.5, 0.55)
            self.assertFalse(observation.within_bounds)
            self.assertIn("OUT_OF_BOUNDS", observation.flags)
        summary = model.summary()
        self.assertEqual(summary["in_bound_samples"], 10)
        self.assertEqual(summary["uncertainty"], 0.0005)
        self.assertEqual(summary["out_of_bounds"], 20)
        self.assertLess(summary["calibration_error"], 1e-12)
        self.assertFalse(summary["healthy"])

    def test_healthy_stream_stays_calibrated(self):
        rng = random.Random(4)
        model = self.make_model()
        for index in range(100):
            predicted = 0.5 + 0.05 * math.sin(0.1 * index)
            model.observe(predicted, predicted + rng.gauss(0.0, 0.001))
        summary = model.summary()
        self.assertTrue(summary["healthy"])
        self.assertEqual(summary["samples"], 100)
        self.assertEqual(summary["out_of_bounds"], 0)
        self.assertLess(summary["calibration_error"], 0.001)
        self.assertGreaterEqual(summary["uncertainty"], 0.0005)
        self.assertLessEqual(summary["uncertainty"], 0.25)

    def test_injected_bias_is_detected(self):
        rng = random.Random(4)
        model = self.make_model()
        for index in range(50):
            predicted = 0.5 + 0.05 * math.sin(0.1 * index)
            model.observe(predicted, predicted + rng.gauss(0.0, 0.001))
        detections = 0
        for index in range(50):
            predicted = 0.5 + 0.05 * math.sin(0.1 * (50 + index))
            obs = model.observe(predicted, predicted + 0.05 + rng.gauss(0.0, 0.001))
            detections += int("OUT_OF_BOUNDS" in obs.flags)
        self.assertEqual(detections, 50)
        summary = model.summary()
        self.assertFalse(summary["healthy"])
        self.assertEqual(summary["out_of_bounds"], 50)
        self.assertEqual(summary["in_bound_samples"], 50)
        self.assertLess(summary["calibration_error"], 0.001)

    def test_history_is_immutable_view(self):
        model = self.make_model()
        model.observe(0.5, 0.5)
        history = model.history
        self.assertIsInstance(history, tuple)
        self.assertEqual(len(history), 1)

    def test_validation_rejects_bad_inputs_and_limits(self):
        model = self.make_model()
        with self.assertRaises(ValueError):
            model.observe(-0.1, 0.5)
        with self.assertRaises(ValueError):
            model.observe(0.5, float("nan"))
        with self.assertRaises(ValueError):
            model.observe(True, 0.5)
        with self.assertRaises(ValueError):
            autos.AutoSelfModel(initial_uncertainty=0.001, min_uncertainty=0.01)
        with self.assertRaises(ValueError):
            autos.AutoSelfModel(initial_uncertainty=0.5, max_uncertainty=0.25)
        with self.assertRaises(ValueError):
            autos.AutoSelfModel(tolerance=-1.0)
        with self.assertRaises(ValueError):
            autos.AutoSelfModel(sigma_limit=0.0)


if __name__ == "__main__":
    unittest.main()
