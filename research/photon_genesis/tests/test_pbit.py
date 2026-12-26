"""Tests for the P-BIT optical state descriptor."""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import pbit  # noqa: E402
from pbit import PBit  # noqa: E402


class PBitTests(unittest.TestCase):
    def make_state(self):
        return PBit(
            amplitude=0.61,
            phase_rad=-1.2,
            wavelength_nm=532.0,
            polarization_angle_rad=0.4,
            ellipticity=0.25,
            duration_s=1e-6,
            coherence=0.9,
            phase_uncertainty_rad=0.02,
            amplitude_uncertainty=0.01,
        )

    def test_record_json_and_roundtrip_within_bounds(self):
        state = self.make_state()
        for bits in (4, 6, 8, 12):
            record = state.to_record(bits)
            text = json.dumps(record, sort_keys=True, allow_nan=False)
            restored = PBit.from_record(json.loads(text))
            bounds = pbit.quantization_bounds(bits)
            self.assertEqual(restored.to_record(bits), record)
            self.assertLessEqual(abs(restored.amplitude - state.amplitude), bounds["amplitude"] + 1e-12)
            phase_error = abs((restored.phase_rad - state.phase_rad + math.pi) % (2 * math.pi) - math.pi)
            self.assertLessEqual(phase_error, bounds["phase_rad"] + 1e-12)
            self.assertLessEqual(abs(restored.wavelength_nm - state.wavelength_nm), bounds["wavelength_nm"] + 1e-12)
            self.assertLessEqual(
                abs(restored.duration_s - state.duration_s) / state.duration_s,
                bounds["duration_relative"] + 1e-12,
            )
            self.assertLessEqual(abs(restored.coherence - state.coherence), bounds["coherence"] + 1e-12)

    def test_from_field_converts_power_to_amplitude(self):
        state = PBit.from_field(0.36, 0.5)
        self.assertAlmostEqual(state.amplitude, 0.6, places=12)
        self.assertAlmostEqual(state.power, 0.36, places=12)
        self.assertAlmostEqual(state.complex_amplitude, 0.6 * complex(math.cos(0.5), math.sin(0.5)), places=12)

    def test_phase_and_polarization_are_wrapped(self):
        state = PBit.from_field(0.25, 7.0)
        self.assertGreaterEqual(state.phase_rad, -math.pi)
        self.assertLess(state.phase_rad, math.pi)
        other = PBit(amplitude=1.0, phase_rad=0.0, polarization_angle_rad=math.pi + 0.1)
        self.assertAlmostEqual(other.polarization_angle_rad, 0.1, places=12)

    def test_validation_rejects_bad_values(self):
        with self.assertRaises(ValueError):
            PBit(amplitude=1.2, phase_rad=0.0)
        with self.assertRaises(ValueError):
            PBit(amplitude=0.5, phase_rad=float("nan"))
        with self.assertRaises(ValueError):
            PBit(amplitude=0.5, phase_rad=0.0, wavelength_nm=100.0)
        with self.assertRaises(ValueError):
            PBit(amplitude=0.5, phase_rad=0.0, coherence=1.5)
        with self.assertRaises(ValueError):
            PBit(amplitude=0.5, phase_rad=0.0, duration_s=2.0)
        with self.assertRaises(ValueError):
            PBit(amplitude=True, phase_rad=0.0)

    def test_quantization_bounds_shrink_with_bits(self):
        for key in pbit.quantization_bounds(4):
            self.assertGreater(pbit.quantization_bounds(4)[key], pbit.quantization_bounds(8)[key])
            self.assertGreater(pbit.quantization_bounds(8)[key], pbit.quantization_bounds(12)[key])
        for bad in (1, 17, 8.0, True):
            with self.assertRaises(ValueError):
                pbit.quantization_bounds(bad)

    def test_boundary_angle_codes_are_canonical(self):
        state = PBit(
            amplitude=0.5,
            phase_rad=math.pi - 1e-9,
            polarization_angle_rad=math.pi - 1e-9,
            wavelength_nm=600.0,
        )
        for bits in (4, 8):
            record = state.to_record(bits)
            self.assertEqual(record["codes"]["phase_rad"], 0)
            self.assertEqual(record["codes"]["polarization_angle_rad"], 0)
            restored = PBit.from_record(record)
            self.assertEqual(restored.to_record(bits), record)
            bounds = pbit.quantization_bounds(bits)
            phase_error = abs((restored.phase_rad - state.phase_rad + math.pi) % (2 * math.pi) - math.pi)
            self.assertLessEqual(phase_error, bounds["phase_rad"] + 1e-12)
            pol_error = abs(
                (restored.polarization_angle_rad - state.polarization_angle_rad + math.pi / 2) % math.pi - math.pi / 2
            )
            self.assertLessEqual(pol_error, bounds["polarization_angle_rad"] + 1e-12)

    def test_duration_bound_is_exact_worst_case_relative_error(self):
        for bits in (4, 6, 8, 12):
            q = (1 << bits) - 1
            expected = 10.0 ** (0.5 * 15.0 / q) - 1.0
            self.assertAlmostEqual(pbit.quantization_bounds(bits)["duration_relative"], expected, places=12)

    def test_from_record_rejects_malformed_records(self):
        record = self.make_state().to_record(8)
        with self.assertRaises(ValueError):
            PBit.from_record({**record, "schema": "wrong"})
        with self.assertRaises(ValueError):
            PBit.from_record({**record, "extra": 1})
        bad_codes = dict(record["codes"])
        bad_codes.pop("amplitude")
        with self.assertRaises(ValueError):
            PBit.from_record({**record, "codes": bad_codes})
        bad_codes = dict(record["codes"], amplitude=999)
        with self.assertRaises(ValueError):
            PBit.from_record({**record, "codes": bad_codes})
        bad_codes = dict(record["codes"], amplitude=1.5)
        with self.assertRaises(ValueError):
            PBit.from_record({**record, "codes": bad_codes})


if __name__ == "__main__":
    unittest.main()
