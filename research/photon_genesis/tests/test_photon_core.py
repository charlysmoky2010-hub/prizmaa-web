"""Baseline tests for the PHOTON GENESIS v0.1 cloud snapshot core."""
import cmath
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from photon_core import coupler, detect, field, step  # noqa: E402


class PhotonCoreTests(unittest.TestCase):
    def test_field_power_matches_requested_power(self):
        mode = field(0.25, 0.7)
        self.assertAlmostEqual(abs(mode) ** 2, 0.25, places=12)
        self.assertAlmostEqual(cmath.phase(mode), 0.7, places=12)

    def test_field_rejects_power_outside_bounds(self):
        with self.assertRaises(ValueError):
            field(-0.1, 0.0)
        with self.assertRaises(ValueError):
            field(1.1, 0.0)

    def test_coupler_conserves_power_for_general_inputs(self):
        a = field(0.3, 0.2)
        b = field(0.6, -1.1)
        x, y = coupler(a, b)
        self.assertAlmostEqual(detect(x) + detect(y), 0.9, places=12)

    def test_coupler_shows_constructive_and_destructive_ports(self):
        root = 1.0 / math.sqrt(2.0)
        bright, dark = coupler(root, root)
        self.assertAlmostEqual(detect(bright), 1.0, places=12)
        self.assertAlmostEqual(detect(dark), 0.0, places=12)

    def test_step_is_bounded_interpolation(self):
        self.assertAlmostEqual(step(0.0, 1.0, 0.8), 0.2, places=12)
        self.assertAlmostEqual(step(1.0, 0.0, 0.8), 0.8, places=12)
        self.assertAlmostEqual(step(0.4, 0.4, 0.5), 0.4, places=12)

    def test_step_rejects_invalid_retention(self):
        with self.assertRaises(ValueError):
            step(0.5, 0.5, 1.5)
        with self.assertRaises(ValueError):
            step(0.5, 0.5, -0.1)


if __name__ == "__main__":
    unittest.main()
