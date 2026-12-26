"""LUX: physically consistent classical optical primitives.

All operations are linear, passive and energy-conserving on complex mode
amplitudes. The module models ideal coherent wave optics at one frequency and
one polarization mode; it does not model a physical device, loss, noise or
quantum effects.
"""
from __future__ import annotations

import cmath
import math


def _complex(name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float, complex)):
        raise ValueError(f"{name} must be a finite complex number")
    out = complex(value)
    if not (math.isfinite(out.real) and math.isfinite(out.imag)):
        raise ValueError(f"{name} must be a finite complex number")
    return out


def _real(name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a finite number")
    out = float(value)
    if not math.isfinite(out):
        raise ValueError(f"{name} must be a finite number")
    return out


def phase_shift(mode, phi):
    """Apply a lossless phase shift exp(i*phi) to one optical mode."""
    mode = _complex("mode", mode)
    phi = _real("phi", phi)
    return mode * cmath.exp(1j * phi)


def beam_splitter(a, b, theta=math.pi / 4, phi=0.0):
    """Lossless two-mode beam splitter with power transmission cos^2(theta).

    Matrix: [[t, i*r*exp(i*phi)], [i*r, t*exp(i*phi)]] with t=cos(theta),
    r=sin(theta). The matrix is unitary for every theta and phi.
    """
    a = _complex("a", a)
    b = _complex("b", b)
    theta = _real("theta", theta)
    phi = _real("phi", phi)
    if not 0.0 <= theta <= math.pi / 2:
        raise ValueError("theta outside [0, pi/2]")
    t, r = math.cos(theta), math.sin(theta)
    phase = cmath.exp(1j * phi)
    return (t * a + 1j * r * phase * b, 1j * r * a + t * phase * b)


def mach_zehnder(a, b, theta1=math.pi / 4, theta2=math.pi / 4, phi=0.0):
    """Two beam splitters and an internal phase shift phi on the lower arm."""
    u, v = beam_splitter(a, b, theta1, 0.0)
    v = phase_shift(v, phi)
    return beam_splitter(u, v, theta2, 0.0)


def mzi_matrix(theta1=math.pi / 4, theta2=math.pi / 4, phi=0.0):
    """Return the 2x2 unitary matrix implemented by the Mach-Zehnder stage."""
    c1, d1 = mach_zehnder(1 + 0j, 0j, theta1, theta2, phi)
    c2, d2 = mach_zehnder(0j, 1 + 0j, theta1, theta2, phi)
    return ((c1, c2), (d1, d2))


def detect_power(mode):
    return abs(_complex("mode", mode)) ** 2


def total_power(*modes):
    return sum(detect_power(mode) for mode in modes)


def powers(a, b):
    a = _complex("a", a)
    b = _complex("b", b)
    return {"a": abs(a) ** 2, "b": abs(b) ** 2, "total": abs(a) ** 2 + abs(b) ** 2}


def balanced_detection(a, b):
    """Return sum and difference of two photodetector powers."""
    pa, pb = detect_power(a), detect_power(b)
    return {"sum": pa + pb, "difference": pa - pb, "a": pa, "b": pb}


def pbit_field(pbit):
    """Map a P-BIT to its coherent complex amplitude (classical carrier)."""
    if not hasattr(pbit, "complex_amplitude"):
        raise ValueError("pbit_field expects a P-BIT-like object")
    return _complex("pbit.complex_amplitude", pbit.complex_amplitude)


def mzi_port_powers(a, b, theta1=math.pi / 4, theta2=math.pi / 4, phi=0.0):
    """Return the two output port powers and their total for one Mach-Zehnder setting."""
    x, y = mach_zehnder(a, b, theta1, theta2, phi)
    return {"a": detect_power(x), "b": detect_power(y), "total": total_power(x, y)}
