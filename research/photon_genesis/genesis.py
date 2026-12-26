"""GENESIS: phase learning for a two-mode Mach-Zehnder stage.

The learner adapts three classical optical control phases (two beam-splitter
angles and one internal phase) to approximate a target 2x2 unitary. A random
phase baseline and the analytic identity provide comparison points. This is a
numerical optimisation experiment, not a claim of cognition or general learning.
"""
from __future__ import annotations

import math
import random

from lux import mzi_matrix

_PARAM_KEYS = ("theta1", "theta2", "phi")


def _finite(name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a finite number")
    out = float(value)
    if not math.isfinite(out):
        raise ValueError(f"{name} must be a finite number")
    return out


def _clean_params(params):
    if not isinstance(params, dict) or set(params) != set(_PARAM_KEYS):
        raise ValueError("params must contain exactly theta1, theta2, phi")
    theta1 = _finite("theta1", params["theta1"])
    theta2 = _finite("theta2", params["theta2"])
    phi = _finite("phi", params["phi"])
    if not 0.0 <= theta1 <= math.pi / 2 or not 0.0 <= theta2 <= math.pi / 2:
        raise ValueError("theta1 and theta2 must be in [0, pi/2]")
    return {"theta1": theta1, "theta2": theta2, "phi": phi}


def _clip_params(params):
    phi = (params["phi"] + math.pi) % (2.0 * math.pi) - math.pi
    return {
        "theta1": min(math.pi / 2, max(0.0, params["theta1"])),
        "theta2": min(math.pi / 2, max(0.0, params["theta2"])),
        "phi": phi,
    }


def _clean_matrix(matrix):
    if not isinstance(matrix, (list, tuple)) or len(matrix) != 2:
        raise ValueError("target must be a 2x2 matrix")
    rows = []
    for row in matrix:
        if not isinstance(row, (list, tuple)) or len(row) != 2:
            raise ValueError("target must be a 2x2 matrix")
        clean_row = []
        for entry in row:
            if isinstance(entry, bool) or not isinstance(entry, (int, float, complex)):
                raise ValueError("target entries must be finite complex numbers")
            value = complex(entry)
            if not (math.isfinite(value.real) and math.isfinite(value.imag)):
                raise ValueError("target entries must be finite complex numbers")
            clean_row.append(value)
        rows.append(tuple(clean_row))
    return tuple(rows)


def unitary_fidelity(actual, target):
    """Normalised overlap |Tr(actual^dagger target)|^2 / d^2 in [0, 1]."""
    actual = _clean_matrix(actual)
    target = _clean_matrix(target)
    trace = 0j
    for j in range(2):
        for i in range(2):
            trace += actual[j][i].conjugate() * target[j][i]
    value = (abs(trace) ** 2) / 4.0
    return min(1.0, max(0.0, value))


def mzi_fidelity(params, target):
    params = _clean_params(params)
    target = _clean_matrix(target)
    return unitary_fidelity(mzi_matrix(params["theta1"], params["theta2"], params["phi"]), target)


def random_mzi_params(rng):
    if not isinstance(rng, random.Random):
        raise ValueError("rng must be a random.Random instance")
    return {
        "theta1": rng.uniform(0.0, math.pi / 2),
        "theta2": rng.uniform(0.0, math.pi / 2),
        "phi": rng.uniform(-math.pi, math.pi),
    }


def learn_mzi(target_matrix, seed=0, max_evaluations=240, target_fidelity=0.9999):
    """Deterministic coordinate pattern search from a seeded random start."""
    target = _clean_matrix(target_matrix)
    if isinstance(seed, bool) or not isinstance(seed, int):
        raise ValueError("seed must be an integer")
    if isinstance(max_evaluations, bool) or not isinstance(max_evaluations, int) or max_evaluations < 10:
        raise ValueError("max_evaluations must be an integer >= 10")
    target_fidelity = _finite("target_fidelity", target_fidelity)
    if not 0.0 < target_fidelity <= 1.0:
        raise ValueError("target_fidelity must be in (0, 1]")

    rng = random.Random(seed)
    params = random_mzi_params(rng)
    initial = mzi_fidelity(params, target)
    best = initial
    evaluations = 1
    steps = [0.4, 0.4, 0.8]
    min_step = 1e-6

    while evaluations < max_evaluations and best < target_fidelity and max(steps) > min_step:
        improved = False
        for key, step in zip(_PARAM_KEYS, steps):
            for direction in (1.0, -1.0):
                if evaluations >= max_evaluations:
                    break
                candidate = dict(params)
                candidate[key] = params[key] + direction * step
                candidate = _clip_params(candidate)
                score = mzi_fidelity(candidate, target)
                evaluations += 1
                if score > best + 1e-15:
                    best = score
                    params = candidate
                    improved = True
                    break
            if evaluations >= max_evaluations:
                break
        if not improved:
            steps = [value * 0.5 for value in steps]

    return {
        "params": params,
        "initial_fidelity": initial,
        "fidelity": best,
        "evaluations": evaluations,
        "reached_target": best >= target_fidelity,
        "target_fidelity": target_fidelity,
    }


def random_search_baseline(target_matrix, seed=0, samples=64):
    """Classical baseline: sample random phase configurations without learning."""
    target = _clean_matrix(target_matrix)
    if isinstance(samples, bool) or not isinstance(samples, int) or samples < 1:
        raise ValueError("samples must be a positive integer")
    rng = random.Random(seed)
    fidelities = [mzi_fidelity(random_mzi_params(rng), target) for _ in range(samples)]
    return {
        "samples": samples,
        "best_fidelity": max(fidelities),
        "mean_fidelity": sum(fidelities) / len(fidelities),
    }
