"""Tests for MNEMOS complex associative memory."""
import math
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import mnemos  # noqa: E402


class MnemosTests(unittest.TestCase):
    def test_normalize_pattern_unit_norm(self):
        pattern = mnemos.normalize_pattern([3.0, 4.0j, 0.0])
        self.assertAlmostEqual(sum(abs(v) ** 2 for v in pattern), 1.0, places=12)

    def test_normalize_rejects_bad_patterns(self):
        for bad in ([], [0, 0], [float("nan"), 1.0], "abc", [True, 1.0]):
            with self.assertRaises(ValueError):
                mnemos.normalize_pattern(bad)

    def test_similarity_phase_invariant_and_bounded(self):
        pattern = mnemos.normalize_pattern([1.0, 1j, -1.0, 0.5j])
        self.assertAlmostEqual(mnemos.similarity(pattern, pattern), 1.0, places=12)
        rotated = tuple(v * complex(math.cos(1.1), math.sin(1.1)) for v in pattern)
        self.assertAlmostEqual(mnemos.similarity(pattern, rotated), 1.0, places=12)
        orthogonal = mnemos.normalize_pattern([1.0, 1j, 1.0, -2j])
        self.assertAlmostEqual(mnemos.similarity(pattern, orthogonal), 0.0, places=12)
        with self.assertRaises(ValueError):
            mnemos.similarity([1.0, 0.0], [1.0, 0.0, 0.0])

    def test_exact_recall_finds_every_stored_pattern(self):
        rng = random.Random(5)
        patterns = [mnemos.random_unit_modulus_pattern(16, rng) for _ in range(4)]
        for index, pattern in enumerate(patterns):
            result = mnemos.mnemos_recall(patterns, pattern)
            self.assertEqual(result["index"], index)
            # Random patterns are not orthogonal, so linear superposition shows crosstalk
            # even with a clean cue; the correct pattern must still win with high similarity.
            self.assertGreater(result["similarity"], 0.8)
            self.assertLess(result["similarity"], 1.0)
            nearest = mnemos.classical_nearest_neighbor(patterns, pattern)
            self.assertEqual(nearest["index"], index)
            self.assertAlmostEqual(nearest["similarity"], 1.0, places=12)

    def test_exact_recall_with_orthonormal_patterns(self):
        patterns = [tuple(1.0 + 0j if i == k else 0j for i in range(6)) for k in range(4)]
        for index, pattern in enumerate(patterns):
            result = mnemos.mnemos_recall(patterns, pattern)
            self.assertEqual(result["index"], index)
            self.assertAlmostEqual(result["similarity"], 1.0, places=12)

    def test_memory_matrix_is_hermitian(self):
        rng = random.Random(9)
        patterns = [mnemos.random_unit_modulus_pattern(8, rng) for _ in range(3)]
        weight = mnemos.complex_memory_matrix(patterns)
        for i in range(8):
            for j in range(8):
                self.assertAlmostEqual(weight[i][j], weight[j][i].conjugate(), places=12)

    def test_noise_zero_is_identity_and_negative_noise_rejected(self):
        rng = random.Random(3)
        pattern = mnemos.random_unit_modulus_pattern(8, rng)
        self.assertEqual(mnemos.add_complex_noise(pattern, 0.0, rng), mnemos.normalize_pattern(pattern))
        with self.assertRaises(ValueError):
            mnemos.add_complex_noise(pattern, -0.1, rng)
        with self.assertRaises(ValueError):
            mnemos.add_complex_noise(pattern, float("nan"), rng)
        with self.assertRaises(ValueError):
            mnemos.random_unit_modulus_pattern(0, rng)

    def test_noisy_recall_moderate_noise(self):
        rng = random.Random(11)
        patterns = [mnemos.random_unit_modulus_pattern(32, rng) for _ in range(4)]
        for index, pattern in enumerate(patterns):
            cue = mnemos.add_complex_noise(pattern, 0.3, rng)
            self.assertEqual(mnemos.mnemos_recall(patterns, cue)["index"], index)
            self.assertEqual(mnemos.classical_nearest_neighbor(patterns, cue)["index"], index)

    def test_online_memory_store_match_and_decay(self):
        patterns = [tuple(1.0 + 0j if i == k else 0j for i in range(12)) for k in range(3)]
        memory = mnemos.MnemosMemory(12, retention=0.5)
        for pattern in patterns:
            memory.store(pattern)
        first = memory.best_match(patterns[1])
        self.assertEqual(first["index"], 1)
        self.assertAlmostEqual(first["similarity"], 1.0, places=12)
        signal_before = first["signal_power"]
        memory.decay()
        second = memory.best_match(patterns[1])
        self.assertEqual(second["index"], 1)
        self.assertAlmostEqual(second["signal_power"], signal_before * 0.25, places=12)
        with self.assertRaises(ValueError):
            memory.store([1.0, 0.0])
        with self.assertRaises(ValueError):
            mnemos.MnemosMemory(0)
        with self.assertRaises(ValueError):
            mnemos.MnemosMemory(4, retention=0.0)


if __name__ == "__main__":
    unittest.main()
