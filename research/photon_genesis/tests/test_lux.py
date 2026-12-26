"""Tests for physically consistent LUX optical primitives."""
import cmath
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import lux  # noqa: E402
from pbit import PBit  # noqa: E402


class LuxTests(unittest.TestCase):
    def test_phase_shift_keeps_power(self):
        mode = 0.4 - 0.3j
        shifted = lux.phase_shift(mode, 1.3)
        self.assertAlmostEqual(lux.detect_power(shifted), lux.detect_power(mode), places=12)

    def test_beam_splitter_conserves_power(self):
        a, b = 0.5 + 0.2j, -0.3 + 0.7j
        before = lux.total_power(a, b)
        for theta in (0.0, 0.3, math.pi / 4, 1.1, math.pi / 2):
            for phi in (-1.2, 0.0, 0.9):
                x, y = lux.beam_splitter(a, b, theta, phi)
                self.assertAlmostEqual(lux.total_power(x, y), before, places=12)

    def test_beam_splitter_edge_cases(self):
        a, b = 0.6, 0.8j
        x, y = lux.beam_splitter(a, b, 0.0, 0.0)
        self.assertAlmostEqual(x, a, places=12)
        self.assertAlmostEqual(y, b, places=12)
        x, y = lux.beam_splitter(a, b, math.pi / 2, 0.0)
        self.assertAlmostEqual(x, 1j * b, places=12)
        self.assertAlmostEqual(y, 1j * a, places=12)

    def test_mzi_matrix_is_unitary(self):
        for theta1, theta2, phi in ((0.2, 1.1, 0.4), (math.pi / 4, math.pi / 4, 0.0), (1.0, 0.3, -2.0)):
            matrix = lux.mzi_matrix(theta1, theta2, phi)
            for i in range(2):
                for j in range(2):
                    inner = sum(matrix[k][i].conjugate() * matrix[k][j] for k in range(2))
                    expected = 1.0 if i == j else 0.0
                    self.assertAlmostEqual(inner, expected, places=12)

    def test_balanced_mzi_constructive_and_destructive_interference(self):
        amplitude = 1.0 / math.sqrt(2.0)
        bright, dark = lux.mach_zehnder(amplitude, amplitude, math.pi / 4, math.pi / 4, -math.pi / 2)
        self.assertAlmostEqual(lux.detect_power(bright), 1.0, places=12)
        self.assertAlmostEqual(lux.detect_power(dark), 0.0, places=12)
        dark2, bright2 = lux.mach_zehnder(amplitude, amplitude, math.pi / 4, math.pi / 4, math.pi / 2)
        self.assertAlmostEqual(lux.detect_power(dark2), 0.0, places=12)
        self.assertAlmostEqual(lux.detect_power(bright2), 1.0, places=12)

    def test_balanced_detection(self):
        result = lux.balanced_detection(1.0, 1j)
        self.assertAlmostEqual(result["sum"], 2.0, places=12)
        self.assertAlmostEqual(result["difference"], 0.0, places=12)
        self.assertEqual(lux.powers(1.0, 1j)["total"], 2.0)

    def test_pbit_field_and_interference_helper(self):
        state = PBit.from_field(0.25, 0.3)
        mode = lux.pbit_field(state)
        self.assertAlmostEqual(lux.detect_power(mode), 0.25, places=12)
        with self.assertRaises(ValueError):
            lux.pbit_field(object())
        result = lux.mzi_port_powers(1.0, 0.0)
        self.assertAlmostEqual(result["total"], 1.0, places=12)
        self.assertAlmostEqual(result["a"] + result["b"], 1.0, places=12)

    def test_validation(self):
        with self.assertRaises(ValueError):
            lux.beam_splitter(1.0, 0.0, theta=2.0)
        with self.assertRaises(ValueError):
            lux.beam_splitter(float("nan"), 0.0)
        with self.assertRaises(ValueError):
            lux.detect_power(complex(float("inf"), 0.0))
        self.assertAlmostEqual(cmath.exp(1j * 0.0).real, 1.0)


if __name__ == "__main__":
    unittest.main()
