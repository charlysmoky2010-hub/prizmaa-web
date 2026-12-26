"""AUTOS: experimental self-model of calibration, error and uncertainty.

The model compares predicted and measured optical power, keeps a bounded
uncertainty estimate of the in-bound residual distribution and flags
out-of-bounds observations. Out-of-bounds residuals are excluded from the
calibration update so that a persistent fault is flagged instead of being
absorbed into the uncertainty estimate. It describes the system's
representation of its own state; it is not a consciousness claim.
"""
from __future__ import annotations

import math
from dataclasses import dataclass


def _finite(name, value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a finite number")
    out = float(value)
    if not math.isfinite(out):
        raise ValueError(f"{name} must be a finite number")
    return out


@dataclass(frozen=True)
class AutoObservation:
    seq: int
    predicted_power: float
    measured_power: float
    residual: float
    uncertainty: float
    bound: float
    within_bounds: bool
    flags: tuple


class AutoSelfModel:
    """Bounded online calibration model for a stream of power observations."""

    def __init__(
        self,
        initial_uncertainty=0.02,
        tolerance=0.005,
        min_uncertainty=5e-4,
        max_uncertainty=0.25,
        sigma_limit=4.0,
    ):
        self._initial_uncertainty = _finite("initial_uncertainty", initial_uncertainty)
        self._tolerance = _finite("tolerance", tolerance)
        self._min_uncertainty = _finite("min_uncertainty", min_uncertainty)
        self._max_uncertainty = _finite("max_uncertainty", max_uncertainty)
        self._sigma_limit = _finite("sigma_limit", sigma_limit)
        if not (0.0 < self._min_uncertainty <= self._initial_uncertainty <= self._max_uncertainty):
            raise ValueError("uncertainty limits are inconsistent")
        if self._tolerance < 0.0 or self._sigma_limit <= 0.0:
            raise ValueError("tolerance must be >= 0 and sigma_limit must be > 0")
        self._samples = 0
        self._in_bound_samples = 0
        self._mean = 0.0
        self._m2 = 0.0
        self._uncertainty = self._initial_uncertainty
        self._out_of_bounds = 0
        self._history = []

    @property
    def history(self):
        return tuple(self._history)

    @property
    def uncertainty(self):
        return self._uncertainty

    @property
    def out_of_bounds(self):
        return self._out_of_bounds

    def observe(self, predicted_power, measured_power):
        predicted = _finite("predicted_power", predicted_power)
        measured = _finite("measured_power", measured_power)
        if predicted < 0.0 or measured < 0.0:
            raise ValueError("optical powers must be non-negative")
        residual = measured - predicted
        bound = max(self._tolerance, self._sigma_limit * self._uncertainty)
        within = abs(residual) <= bound
        flags = () if within else ("OUT_OF_BOUNDS",)

        self._samples += 1
        if within:
            self._in_bound_samples += 1
            delta = residual - self._mean
            self._mean += delta / self._in_bound_samples
            self._m2 += delta * (residual - self._mean)
            if self._in_bound_samples >= 2:
                sample_std = math.sqrt(max(0.0, self._m2 / (self._in_bound_samples - 1)))
                self._uncertainty = min(self._max_uncertainty, max(self._min_uncertainty, sample_std))
        else:
            self._out_of_bounds += 1

        observation = AutoObservation(
            seq=self._samples,
            predicted_power=predicted,
            measured_power=measured,
            residual=residual,
            uncertainty=self._uncertainty,
            bound=bound,
            within_bounds=within,
            flags=flags,
        )
        self._history.append(observation)
        return observation

    def summary(self):
        effective_bound = max(self._tolerance, self._sigma_limit * self._uncertainty)
        healthy = (
            self._samples > 0
            and self._out_of_bounds == 0
            and abs(self._mean) <= effective_bound
        )
        return {
            "samples": self._samples,
            "in_bound_samples": self._in_bound_samples,
            "mean_residual": self._mean,
            "calibration_error": abs(self._mean),
            "uncertainty": self._uncertainty,
            "out_of_bounds": self._out_of_bounds,
            "healthy": healthy,
            "limits": {
                "initial_uncertainty": self._initial_uncertainty,
                "min_uncertainty": self._min_uncertainty,
                "max_uncertainty": self._max_uncertainty,
                "tolerance": self._tolerance,
                "sigma_limit": self._sigma_limit,
            },
        }
