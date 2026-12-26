"""P-BIT: a digital descriptor for a classical coherent optical field state.

Scope: encoding of the mathematical state of light (wavelength, complex
amplitude, phase, linear polarization angle plus ellipticity, duration,
coherence and measurement uncertainty) into a quantized, JSON-safe record.
This is not a qubit, a photonic device or a quantum-information claim.
"""
from __future__ import annotations

import cmath
import math
from dataclasses import dataclass

SCHEMA = "photon.genesis.pbit.v1"
_TWO_PI = 2.0 * math.pi
_WL_MIN, _WL_MAX = 200.0, 2000.0
_DUR_LOG_MIN, _DUR_LOG_MAX = -15.0, 0.0  # 1e-15 s .. 1 s
_CODE_NAMES = (
    "wavelength_nm",
    "amplitude",
    "phase_rad",
    "polarization_angle_rad",
    "ellipticity",
    "duration_log10_s",
    "coherence",
    "phase_uncertainty_rad",
    "amplitude_uncertainty",
)


def _finite(name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a finite number")
    out = float(value)
    if not math.isfinite(out):
        raise ValueError(f"{name} must be a finite number")
    return out


def _wrap_phase(phase):
    return (phase + math.pi) % _TWO_PI - math.pi


def _check_bits(bits):
    if isinstance(bits, bool) or not isinstance(bits, int) or not 2 <= bits <= 16:
        raise ValueError("bits must be an integer in [2, 16]")


def _int_code(value, lo, hi, bits):
    if not lo <= value <= hi:
        raise ValueError("value outside quantization range")
    q = (1 << bits) - 1
    return int(round((value - lo) / (hi - lo) * q))


def _circular_code(value, lo, hi, bits):
    """Encode an angle whose upper endpoint equals the lower endpoint modulo the period."""
    code = _int_code(value, lo, hi, bits)
    return 0 if code == (1 << bits) - 1 else code


def _decode(code, lo, hi, bits):
    q = (1 << bits) - 1
    return lo + (code / q) * (hi - lo)


def quantization_bounds(bits):
    """Worst-case round-trip error bounds for an ideal `bits`-bit P-BIT."""
    _check_bits(bits)
    q = (1 << bits) - 1
    return {
        "amplitude": 0.5 / q,
        "phase_rad": math.pi / q,
        "polarization_angle_rad": 0.5 * math.pi / q,
        "ellipticity": 1.0 / q,
        "wavelength_nm": 0.5 * (_WL_MAX - _WL_MIN) / q,
        # log10 duration is quantized with half-step 0.5*(range)/q, so the worst-case
        # relative error is 10**half_step - 1, not the linear approximation ln(10)*half_step.
        "duration_relative": 10.0 ** (0.5 * (_DUR_LOG_MAX - _DUR_LOG_MIN) / q) - 1.0,
        "coherence": 0.5 / q,
        "phase_uncertainty_rad": 0.5 * math.pi / q,
        "amplitude_uncertainty": 0.5 / q,
    }


@dataclass(frozen=True)
class PBit:
    amplitude: float
    phase_rad: float
    wavelength_nm: float = 550.0
    polarization_angle_rad: float = 0.0
    ellipticity: float = 0.0
    duration_s: float = 1.0
    coherence: float = 1.0
    phase_uncertainty_rad: float = 0.0
    amplitude_uncertainty: float = 0.0

    def __post_init__(self):
        values = {
            "amplitude": _finite("amplitude", self.amplitude),
            "phase_rad": _finite("phase_rad", self.phase_rad),
            "wavelength_nm": _finite("wavelength_nm", self.wavelength_nm),
            "polarization_angle_rad": _finite("polarization_angle_rad", self.polarization_angle_rad),
            "ellipticity": _finite("ellipticity", self.ellipticity),
            "duration_s": _finite("duration_s", self.duration_s),
            "coherence": _finite("coherence", self.coherence),
            "phase_uncertainty_rad": _finite("phase_uncertainty_rad", self.phase_uncertainty_rad),
            "amplitude_uncertainty": _finite("amplitude_uncertainty", self.amplitude_uncertainty),
        }
        if not 0.0 <= values["amplitude"] <= 1.0:
            raise ValueError("amplitude outside [0, 1]")
        if not _WL_MIN <= values["wavelength_nm"] <= _WL_MAX:
            raise ValueError("wavelength_nm outside [200, 2000]")
        if not -1.0 <= values["ellipticity"] <= 1.0:
            raise ValueError("ellipticity outside [-1, 1]")
        if not 10.0 ** _DUR_LOG_MIN <= values["duration_s"] <= 1.0:
            raise ValueError("duration_s outside [1e-15, 1]")
        if not 0.0 <= values["coherence"] <= 1.0:
            raise ValueError("coherence outside [0, 1]")
        if not 0.0 <= values["phase_uncertainty_rad"] <= math.pi:
            raise ValueError("phase_uncertainty_rad outside [0, pi]")
        if not 0.0 <= values["amplitude_uncertainty"] <= 1.0:
            raise ValueError("amplitude_uncertainty outside [0, 1]")
        values["phase_rad"] = _wrap_phase(values["phase_rad"])
        values["polarization_angle_rad"] = values["polarization_angle_rad"] % math.pi
        for name, value in values.items():
            object.__setattr__(self, name, value)

    @classmethod
    def from_field(cls, power, phase_rad, **kwargs):
        power = _finite("power", power)
        if not 0.0 <= power <= 1.0:
            raise ValueError("power outside [0, 1]")
        return cls(amplitude=math.sqrt(power), phase_rad=phase_rad, **kwargs)

    @property
    def power(self):
        return self.amplitude ** 2

    @property
    def complex_amplitude(self):
        return self.amplitude * cmath.exp(1j * self.phase_rad)

    def to_record(self, bits=8):
        _check_bits(bits)
        codes = {
            "wavelength_nm": _int_code(self.wavelength_nm, _WL_MIN, _WL_MAX, bits),
            "amplitude": _int_code(self.amplitude, 0.0, 1.0, bits),
            "phase_rad": _circular_code(self.phase_rad, -math.pi, math.pi, bits),
            "polarization_angle_rad": _circular_code(self.polarization_angle_rad, 0.0, math.pi, bits),
            "ellipticity": _int_code(self.ellipticity, -1.0, 1.0, bits),
            "duration_log10_s": _int_code(math.log10(self.duration_s), _DUR_LOG_MIN, _DUR_LOG_MAX, bits),
            "coherence": _int_code(self.coherence, 0.0, 1.0, bits),
            "phase_uncertainty_rad": _int_code(self.phase_uncertainty_rad, 0.0, math.pi, bits),
            "amplitude_uncertainty": _int_code(self.amplitude_uncertainty, 0.0, 1.0, bits),
        }
        return {"schema": SCHEMA, "bits": bits, "codes": codes}

    @classmethod
    def from_record(cls, record):
        if not isinstance(record, dict) or record.get("schema") != SCHEMA:
            raise ValueError("invalid P-BIT record schema")
        if set(record) != {"schema", "bits", "codes"}:
            raise ValueError("unexpected P-BIT record fields")
        bits = record.get("bits")
        _check_bits(bits)
        codes = record.get("codes")
        if not isinstance(codes, dict) or set(codes) != set(_CODE_NAMES):
            raise ValueError("missing or unexpected P-BIT codes")
        q = (1 << bits) - 1
        for name, code in codes.items():
            if isinstance(code, bool) or not isinstance(code, int) or not 0 <= code <= q:
                raise ValueError(f"invalid P-BIT code: {name}")
        duration = 10.0 ** _decode(codes["duration_log10_s"], _DUR_LOG_MIN, _DUR_LOG_MAX, bits)
        return cls(
            amplitude=_decode(codes["amplitude"], 0.0, 1.0, bits),
            phase_rad=_decode(codes["phase_rad"], -math.pi, math.pi, bits),
            wavelength_nm=_decode(codes["wavelength_nm"], _WL_MIN, _WL_MAX, bits),
            polarization_angle_rad=_decode(codes["polarization_angle_rad"], 0.0, math.pi, bits),
            ellipticity=_decode(codes["ellipticity"], -1.0, 1.0, bits),
            duration_s=min(1.0, max(1e-15, duration)),
            coherence=_decode(codes["coherence"], 0.0, 1.0, bits),
            phase_uncertainty_rad=_decode(codes["phase_uncertainty_rad"], 0.0, math.pi, bits),
            amplitude_uncertainty=_decode(codes["amplitude_uncertainty"], 0.0, 1.0, bits),
        )
