"""MNEMOS: complex-valued associative memory over optical mode amplitudes.

The memory is a classical linear associative memory (complex outer-product
superposition) with optional exponential retention decay. Patterns and cues are
vectors of complex amplitudes; similarity is phase-invariant magnitude. This is
not a quantum memory and retains no physical optical field.
"""
from __future__ import annotations

import cmath
import math
import random


def _as_complex_pattern(pattern):
    if isinstance(pattern, (str, bytes)) or not hasattr(pattern, "__iter__"):
        raise ValueError("pattern must be a sequence of complex numbers")
    values = []
    for item in pattern:
        if isinstance(item, bool) or not isinstance(item, (int, float, complex)):
            raise ValueError("pattern entries must be finite numbers")
        value = complex(item)
        if not (math.isfinite(value.real) and math.isfinite(value.imag)):
            raise ValueError("pattern entries must be finite numbers")
        values.append(value)
    if not values:
        raise ValueError("pattern must not be empty")
    return tuple(values)


def normalize_pattern(pattern):
    values = _as_complex_pattern(pattern)
    norm = math.sqrt(sum(abs(value) ** 2 for value in values))
    if norm < 1e-15:
        raise ValueError("pattern has zero norm")
    return tuple(value / norm for value in values)


def similarity(a, b):
    """Phase-invariant cosine similarity in [0, 1] for normalized patterns."""
    a = normalize_pattern(a)
    b = normalize_pattern(b)
    if len(a) != len(b):
        raise ValueError("pattern dimension mismatch")
    value = abs(sum(x * y.conjugate() for x, y in zip(a, b)))
    return min(1.0, max(0.0, value))


def complex_memory_matrix(patterns):
    patterns = [normalize_pattern(p) for p in patterns]
    if not patterns:
        raise ValueError("at least one pattern is required")
    dimension = len(patterns[0])
    if any(len(p) != dimension for p in patterns):
        raise ValueError("pattern dimension mismatch")
    weight = [[0j] * dimension for _ in range(dimension)]
    for pattern in patterns:
        for i in range(dimension):
            pi = pattern[i]
            row = weight[i]
            for j in range(dimension):
                row[j] += pi * pattern[j].conjugate()
    return weight


def linear_recall(matrix, cue):
    dimension = len(cue) if hasattr(cue, "__len__") else 0
    if dimension == 0 or len(matrix) != dimension or any(len(row) != dimension for row in matrix):
        raise ValueError("matrix and cue dimensions must match")
    cue = normalize_pattern(cue)
    out = [sum(matrix[i][j] * cue[j] for j in range(dimension)) for i in range(dimension)]
    norm = math.sqrt(sum(abs(value) ** 2 for value in out))
    if norm < 1e-15:
        return None
    return tuple(value / norm for value in out)


def best_match(patterns, cue):
    patterns = [normalize_pattern(p) for p in patterns]
    if not patterns:
        raise ValueError("at least one pattern is required")
    cue = normalize_pattern(cue)
    if len(cue) != len(patterns[0]):
        raise ValueError("pattern dimension mismatch")
    best_index, best_score = None, -1.0
    for index, pattern in enumerate(patterns):
        score = similarity(pattern, cue)
        if score > best_score:
            best_index, best_score = index, score
    return best_index, max(0.0, best_score)


def mnemos_recall(patterns, cue):
    weight = complex_memory_matrix(patterns)
    recalled = linear_recall(weight, cue)
    if recalled is None:
        return {"index": None, "similarity": 0.0, "recalled": None}
    index, score = best_match(patterns, recalled)
    return {"index": index, "similarity": score, "recalled": recalled}


def classical_nearest_neighbor(patterns, cue):
    """Classical baseline: exhaustive correlation against every stored pattern."""
    normalized = [normalize_pattern(p) for p in patterns]
    index, score = best_match(normalized, cue)
    return {"index": index, "similarity": score, "recalled": normalized[index] if index is not None else None}


def random_unit_modulus_pattern(dimension, rng):
    if isinstance(dimension, bool) or not isinstance(dimension, int) or dimension < 1:
        raise ValueError("dimension must be a positive integer")
    if not isinstance(rng, random.Random):
        raise ValueError("rng must be a random.Random instance")
    scale = 1.0 / math.sqrt(dimension)
    return tuple(cmath.exp(1j * rng.uniform(-math.pi, math.pi)) * scale for _ in range(dimension))


def add_complex_noise(pattern, noise, rng):
    """Add circular complex Gaussian noise; total added power is `noise` squared."""
    pattern = normalize_pattern(pattern)
    if isinstance(noise, bool) or not isinstance(noise, (int, float)) or not math.isfinite(noise) or noise < 0:
        raise ValueError("noise must be a finite non-negative number")
    if not isinstance(rng, random.Random):
        raise ValueError("rng must be a random.Random instance")
    if noise == 0:
        return pattern
    sigma = float(noise) / math.sqrt(2.0 * len(pattern))
    return tuple(value + complex(rng.gauss(0.0, sigma), rng.gauss(0.0, sigma)) for value in pattern)


class MnemosMemory:
    """Online associative memory with exponential retention decay."""

    def __init__(self, dimension, retention=0.99):
        if isinstance(dimension, bool) or not isinstance(dimension, int) or dimension < 1:
            raise ValueError("dimension must be a positive integer")
        if isinstance(retention, bool) or not isinstance(retention, (int, float)) or not 0.0 < float(retention) <= 1.0:
            raise ValueError("retention must be in (0, 1]")
        self.dimension = dimension
        self.retention = float(retention)
        self.patterns = []
        self._weight = [[0j] * dimension for _ in range(dimension)]

    def store(self, pattern):
        pattern = normalize_pattern(pattern)
        if len(pattern) != self.dimension:
            raise ValueError("pattern dimension mismatch")
        self.patterns.append(pattern)
        for i in range(self.dimension):
            pi = pattern[i]
            row = self._weight[i]
            for j in range(self.dimension):
                row[j] += pi * pattern[j].conjugate()
        return self

    def recall(self, cue):
        """Raw memory output W @ cue; amplitude decays with retention."""
        cue = normalize_pattern(cue)
        if len(cue) != self.dimension:
            raise ValueError("pattern dimension mismatch")
        return tuple(
            sum(self._weight[i][j] * cue[j] for j in range(self.dimension))
            for i in range(self.dimension)
        )

    def decay(self):
        factor = self.retention
        for row in self._weight:
            for j in range(self.dimension):
                row[j] *= factor
        return self

    def best_match(self, cue):
        raw = self.recall(cue)
        signal_power = sum(abs(value) ** 2 for value in raw)
        if signal_power < 1e-30 or not self.patterns:
            return {"index": None, "similarity": 0.0, "signal_power": signal_power}
        index, score = best_match(self.patterns, raw)
        return {"index": index, "similarity": score, "signal_power": signal_power}
