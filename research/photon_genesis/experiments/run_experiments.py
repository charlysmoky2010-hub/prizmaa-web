#!/usr/bin/env python3
"""Deterministic PHOTON GENESIS v0.2-dev scientific experiments.

All experiments use synthetic data, fixed seeds, classical simulation and
standard-library Python only. The script writes:
  evidence/experiment_results.json   PTN_MAAT_EVIDENCE_V1 bundle
  evidence/experiment_manifest.json  SHA-256 manifest of the results file
  evidence/maat_audit.json           PTN_MAAT_AUDIT_V1 audit result

No timestamps, hostnames or randomness from the operating system are included,
so two runs on the same source produce byte-identical files.
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import autos  # noqa: E402
import chronos  # noqa: E402
import genesis  # noqa: E402
import lux  # noqa: E402
import maat  # noqa: E402
import mnemos  # noqa: E402
import pbit  # noqa: E402
from photon_core import coupler, field, step as v01_step  # noqa: E402

EVIDENCE_SCHEMA = maat.EVIDENCE_SCHEMA
SEED = 20261226
SOURCE_FILES = (
    "photon_core.py",
    "pbit.py",
    "lux.py",
    "mnemos.py",
    "chronos.py",
    "autos.py",
    "genesis.py",
    "maat.py",
    "experiments/run_experiments.py",
)


def _r(value, digits=12):
    return round(float(value), digits)


def _record(record_id, claim, method, seeds, metrics, limitations):
    return {
        "schema": EVIDENCE_SCHEMA,
        "id": record_id,
        "claim": claim,
        "status": "verified_here",
        "method": method,
        "data_scope": "synthetic",
        "seeds": seeds,
        "metrics": metrics,
        "limitations": list(limitations),
    }


def experiment_lux():
    rng = random.Random(SEED + 1)
    trials = 64
    bs_drift = 0.0
    mzi_drift = 0.0
    for _ in range(trials):
        a = complex(rng.uniform(-1.0, 1.0), rng.uniform(-1.0, 1.0))
        b = complex(rng.uniform(-1.0, 1.0), rng.uniform(-1.0, 1.0))
        if abs(a) ** 2 + abs(b) ** 2 < 1e-6:
            a, b = 1 + 0j, 1j
        before = lux.total_power(a, b)
        theta = rng.uniform(0.0, math.pi / 2.0)
        phi = rng.uniform(-math.pi, math.pi)
        x, y = lux.beam_splitter(a, b, theta, phi)
        bs_drift = max(bs_drift, abs(lux.total_power(x, y) - before) / before)
        theta1 = rng.uniform(0.0, math.pi / 2.0)
        theta2 = rng.uniform(0.0, math.pi / 2.0)
        u, v = lux.mach_zehnder(a, b, theta1, theta2, phi)
        mzi_drift = max(mzi_drift, abs(lux.total_power(u, v) - before) / before)

    sweep_points = 256
    amplitude = 1.0 / math.sqrt(2.0)
    port_powers = []
    for index in range(sweep_points):
        phase = -math.pi + 2.0 * math.pi * index / sweep_points
        out_a, _ = lux.mach_zehnder(amplitude, amplitude, math.pi / 4.0, math.pi / 4.0, phase)
        port_powers.append(lux.detect_power(out_a))
    high, low = max(port_powers), min(port_powers)
    visibility = (high - low) / (high + low)

    # v0.1 continuity checks from the cloud snapshot of the laboratory core.
    a01, b01 = coupler(1 + 0j, 0j)
    v01_coupler_drift = abs(lux.total_power(a01, b01) - 1.0)
    memory = 0.0
    for _ in range(10):
        memory = v01_step(memory, field(0.8, 0.0).real ** 2, 0.8)

    metrics = {
        "random_two_mode_trials": trials,
        "beam_splitter_max_relative_power_drift": _r(bs_drift),
        "mzi_max_relative_power_drift": _r(mzi_drift),
        "phase_sweep_points": sweep_points,
        "constructive_port_power": _r(high),
        "destructive_port_power": _r(low),
        "interference_visibility": _r(visibility),
        "v01_coupler_power_drift": _r(v01_coupler_drift),
        "v01_retention_step_after_10": _r(memory),
    }
    return _record(
        "lux_power_conservation_and_interference",
        "The LUX classical coherent-wave model conserves total optical power in two-mode beam "
        "splitters and Mach-Zehnder stages and shows phase-dependent interference at the output ports.",
        "Seeded random complex two-mode inputs (64 trials) pass through beam splitters and "
        "Mach-Zehnder stages with random theta/phi; relative power drift is measured. A balanced "
        "Mach-Zehnder stage is swept over 256 internal phases from -pi to pi with equal "
        "single-mode inputs of power 0.5; visibility is (max-min)/(max+min). The v0.1 snapshot "
        "core is checked for coupler power conservation and retention-step behaviour.",
        {"lux_power_conservation_and_interference": SEED + 1},
        metrics,
        [
            "Ideal lossless single-frequency two-mode model; no physical device is simulated.",
            "Detector noise, loss and quantum optical effects are not modelled.",
        ],
    )


def _circular_error(a, b, period):
    return abs((a - b + period / 2.0) % period - period / 2.0)


def experiment_pbit():
    rng = random.Random(SEED + 2)
    trials = 200
    widths = (4, 6, 8, 12)
    bound_violations = 0
    json_failures = 0
    max_errors = {
        width: {
            "amplitude": 0.0,
            "phase_rad": 0.0,
            "wavelength_nm": 0.0,
            "duration_relative": 0.0,
        }
        for width in widths
    }
    for _ in range(trials):
        state = pbit.PBit(
            amplitude=rng.uniform(0.0, 1.0),
            phase_rad=rng.uniform(-math.pi, math.pi),
            wavelength_nm=rng.uniform(250.0, 1900.0),
            polarization_angle_rad=rng.uniform(0.0, math.pi),
            ellipticity=rng.uniform(-0.95, 0.95),
            duration_s=10.0 ** rng.uniform(-13.0, -0.1),
            coherence=rng.uniform(0.0, 1.0),
            phase_uncertainty_rad=rng.uniform(0.0, 0.9 * math.pi),
            amplitude_uncertainty=rng.uniform(0.0, 0.9),
        )
        for width in widths:
            record = state.to_record(width)
            try:
                decoded = json.loads(json.dumps(record, sort_keys=True, allow_nan=False))
            except (TypeError, ValueError):
                json_failures += 1
                continue
            if decoded != record:
                json_failures += 1
            restored = pbit.PBit.from_record(decoded)
            errors = {
                "amplitude": abs(restored.amplitude - state.amplitude),
                "phase_rad": _circular_error(restored.phase_rad, state.phase_rad, 2.0 * math.pi),
                "polarization_angle_rad": _circular_error(
                    restored.polarization_angle_rad, state.polarization_angle_rad, math.pi
                ),
                "ellipticity": abs(restored.ellipticity - state.ellipticity),
                "wavelength_nm": abs(restored.wavelength_nm - state.wavelength_nm),
                "duration_relative": abs(restored.duration_s - state.duration_s) / state.duration_s,
                "coherence": abs(restored.coherence - state.coherence),
                "phase_uncertainty_rad": abs(restored.phase_uncertainty_rad - state.phase_uncertainty_rad),
                "amplitude_uncertainty": abs(restored.amplitude_uncertainty - state.amplitude_uncertainty),
            }
            bounds = pbit.quantization_bounds(width)
            for name, error in errors.items():
                if error > bounds[name] + 1e-12:
                    bound_violations += 1
            for name in max_errors[width]:
                max_errors[width][name] = max(max_errors[width][name], errors[name])

    metrics = {
        "trials_per_bit_width": trials,
        "bit_widths_tested": len(widths),
        "quantization_bound_violations": bound_violations,
        "json_roundtrip_failures": json_failures,
    }
    for width in widths:
        for name, value in max_errors[width].items():
            metrics[f"max_{name}_error_bits{width}"] = _r(value)

    return _record(
        "pbit_quantization_roundtrip",
        "P-BIT records round-trip through JSON and stay within their analytic quantization error "
        "bounds at 4, 6, 8 and 12 bits on seeded synthetic states.",
        "200 seeded random P-BIT states (amplitude, phase, wavelength, polarization angle, "
        "ellipticity, log-uniform duration, coherence, phase and amplitude uncertainty) are "
        "encoded with PBit.to_record(bits), serialized with JSON (allow_nan=False), decoded with "
        "PBit.from_record and compared with the original values against quantization_bounds(bits). "
        "Phase errors are circular modulo 2*pi; polarization angle errors modulo pi.",
        {"pbit_quantization_roundtrip": SEED + 2},
        metrics,
        [
            "Worst-case bounds apply to an ideal uniform scalar quantizer; no dithering is modelled.",
            "Quantization trades descriptor size against resolution; bits=4 is coarse by design.",
        ],
    )


def experiment_mnemos():
    dimension = 32
    pattern_count = 12
    trials = 200
    levels = (("06", 0.6), ("10", 1.0), ("15", 1.5), ("20", 2.0))
    metrics = {
        "dimension": dimension,
        "stored_patterns": pattern_count,
        "trials_per_noise_level": trials,
        "stored_to_dimension_ratio": _r(pattern_count / dimension),
    }
    rng = random.Random(SEED + 3)
    total_mnemos = 0
    total_nearest = 0
    hermitian_error = 0.0
    for label, noise in levels:
        patterns = [mnemos.random_unit_modulus_pattern(dimension, rng) for _ in range(pattern_count)]
        weight = mnemos.complex_memory_matrix(patterns)
        for i in range(dimension):
            for j in range(dimension):
                hermitian_error = max(hermitian_error, abs(weight[i][j] - weight[j][i].conjugate()))
        mnemos_hits = 0
        nearest_hits = 0
        for trial in range(trials):
            target = trial % pattern_count
            cue = mnemos.add_complex_noise(patterns[target], noise, rng)
            mnemos_result = mnemos.mnemos_recall(patterns, cue)
            nearest_result = mnemos.classical_nearest_neighbor(patterns, cue)
            mnemos_hits += int(mnemos_result["index"] == target)
            nearest_hits += int(nearest_result["index"] == target)
        metrics[f"mnemos_accuracy_noise_{label}"] = _r(mnemos_hits / trials, 6)
        metrics[f"nearest_neighbor_accuracy_noise_{label}"] = _r(nearest_hits / trials, 6)
        total_mnemos += mnemos_hits
        total_nearest += nearest_hits
    metrics["mean_accuracy_gap_mnemos_minus_nearest"] = _r(
        (total_mnemos - total_nearest) / (trials * len(levels)), 6
    )
    metrics["memory_matrix_max_hermitian_error"] = _r(hermitian_error)

    return _record(
        "mnemos_vs_nearest_neighbor",
        "MNEMOS complex linear associative memory and an exhaustive nearest-neighbour baseline are "
        "compared on seeded noisy synthetic patterns across four noise levels.",
        "For each of four circular complex Gaussian noise levels (0.6, 1.0, 1.5, 2.0), 12 random "
        "unit-modulus patterns of dimension 32 are stored in the complex outer-product memory "
        "W = sum p p^dagger. For 200 seeded trials per level, one stored pattern gets complex "
        "noise and both mnemos_recall(patterns, cue) and classical_nearest_neighbor(patterns, cue) "
        "must identify its index; the memory matrix is also checked for Hermitian symmetry.",
        {"mnemos_vs_nearest_neighbor": SEED + 3},
        metrics,
        [
            "Synthetic complex vectors only; no optical memory or physical storage is implemented.",
            "Accuracy depends on dimension, stored pattern count and the circular noise model.",
            "The nearest-neighbour baseline is a software control, not a hardware reference.",
        ],
    )


def experiment_genesis():
    target_params = {"theta1": 0.35, "theta2": 0.6, "phi": 1.1}
    target = lux.mzi_matrix(**target_params)
    seeds = (7, 11, 23, 42, 99, 2026)
    budget = 240
    target_fidelity = 0.9999
    learned = []
    controls = []
    initials = []
    evaluations = []
    reached = 0
    for seed in seeds:
        result = genesis.learn_mzi(
            target, seed=seed, max_evaluations=budget, target_fidelity=target_fidelity
        )
        baseline = genesis.random_search_baseline(target, seed=seed, samples=budget)
        learned.append(result["fidelity"])
        controls.append(baseline["best_fidelity"])
        initials.append(result["initial_fidelity"])
        evaluations.append(result["evaluations"])
        reached += int(result["reached_target"])

    mean = lambda values: sum(values) / len(values)  # noqa: E731
    metrics = {
        "seeds_tested": len(seeds),
        "evaluation_budget_per_seed": budget,
        "random_control_samples_per_seed": budget,
        "target_fidelity": target_fidelity,
        "seeds_reaching_target": reached,
        "mean_initial_fidelity": _r(mean(initials)),
        "mean_learned_fidelity": _r(mean(learned)),
        "min_learned_fidelity": _r(min(learned)),
        "mean_random_control_best_fidelity": _r(mean(controls)),
        "max_random_control_best_fidelity": _r(max(controls)),
        "mean_fidelity_gain_over_random_control": _r(mean([a - b for a, b in zip(learned, controls)])),
        "max_evaluations_used": max(evaluations),
        "target_theta1_rad": target_params["theta1"],
        "target_theta2_rad": target_params["theta2"],
        "target_phi_rad": target_params["phi"],
    }
    return _record(
        "genesis_mzi_phase_learning",
        "Seeded coordinate pattern search and a random-search control are compared on a synthetic "
        "two-mode Mach-Zehnder target unitary under an equal evaluation budget.",
        "Target unitary: lux.mzi_matrix(theta1=0.35, theta2=0.6, phi=1.1). For each of 6 seeds, "
        "genesis.learn_mzi starts from seeded random control phases and runs deterministic "
        "coordinate pattern search (step halving, parameter clipping, max 240 evaluations) "
        "against the fidelity |Tr(U^dagger V)|^2 / d^2 with target 0.9999. Control: "
        "genesis.random_search_baseline draws 240 seeded random phase configurations with the "
        "same evaluation budget and reports its best fidelity.",
        {f"trial_{index}": seed for index, seed in enumerate(seeds)},
        metrics,
        [
            "Numerical optimisation of a three-parameter classical model only.",
            "The target matrix comes from the simulator, not from measured hardware data.",
            "Fidelity near 1.0 only shows that the classical MZI model is controllable for this target.",
        ],
    )


def experiment_autos():
    rng = random.Random(SEED + 5)
    warmup = 100
    fault_samples = 100
    fault_bias = 0.05
    healthy_stream = []
    for index in range(warmup):
        predicted = 0.5 + 0.05 * math.sin(0.1 * index)
        healthy_stream.append((predicted, predicted + rng.gauss(0.0, 0.001)))
    fault_stream = []
    for index in range(fault_samples):
        predicted = 0.5 + 0.05 * math.sin(0.1 * (warmup + index))
        fault_stream.append((predicted, predicted + fault_bias + rng.gauss(0.0, 0.001)))

    model = autos.AutoSelfModel(
        initial_uncertainty=0.02,
        tolerance=0.005,
        min_uncertainty=0.0005,
        max_uncertainty=0.25,
        sigma_limit=4.0,
    )
    healthy_false_alarms = 0
    for predicted, measured in healthy_stream:
        observation = model.observe(predicted, measured)
        healthy_false_alarms += int(not observation.within_bounds)
    healthy_summary = model.summary()
    fault_detections = 0
    fault_residual_sum = 0.0
    for predicted, measured in fault_stream:
        observation = model.observe(predicted, measured)
        fault_detections += int("OUT_OF_BOUNDS" in observation.flags)
        fault_residual_sum += observation.residual
    fault_summary = model.summary()

    # Classical control on the identical samples: fixed threshold, no self-model.
    fixed_tolerance = 0.005
    control_false_alarms = sum(1 for p, m in healthy_stream if abs(m - p) > fixed_tolerance)
    control_detections = sum(1 for p, m in fault_stream if abs(m - p) > fixed_tolerance)

    metrics = {
        "healthy_samples": warmup,
        "healthy_false_alarms": healthy_false_alarms,
        "fixed_threshold_healthy_false_alarms": control_false_alarms,
        "fixed_threshold_fault_detections": control_detections,
        "fixed_threshold_fault_detection_rate": _r(control_detections / fault_samples, 6),
        "fault_detection_rate_gap_vs_fixed_threshold": _r(
            (fault_detections - control_detections) / fault_samples, 6
        ),
        "success_criteria_met": int(
            healthy_false_alarms == 0
            and healthy_summary["healthy"]
            and fault_detections == fault_samples
            and control_false_alarms == 0
        ),
        "fault_samples": fault_samples,
        "fault_bias": fault_bias,
        "fault_detections": fault_detections,
        "fault_detection_rate": _r(fault_detections / fault_samples, 6),
        "fault_window_mean_residual": _r(fault_residual_sum / fault_samples),
        "calibration_error_after_healthy_phase": _r(healthy_summary["calibration_error"]),
        "calibration_error_in_bound_after_fault_phase": _r(fault_summary["calibration_error"]),
        "in_bound_samples_after_fault_phase": fault_summary["in_bound_samples"],
        "uncertainty_after_healthy_phase": _r(healthy_summary["uncertainty"]),
        "uncertainty_after_fault_phase": _r(fault_summary["uncertainty"]),
        "final_out_of_bounds_count": fault_summary["out_of_bounds"],
        "healthy_phase_summary_healthy": int(bool(healthy_summary["healthy"])),
    }
    return _record(
        "autos_calibration_fault_detection",
        "AUTOS tracks residual calibration error and uncertainty, flags out-of-bounds observations "
        "on a seeded synthetic power stream with a warm-up phase and an injected +0.05 bias, and "
        "is compared with a fixed-threshold detector.",
        "A synthetic optical power signal 0.5 + 0.05*sin(0.1 k) is observed with Gaussian noise "
        "(sigma 0.001). Phase 1: 100 healthy samples. Phase 2: 100 samples with an added +0.05 "
        "bias. AutoSelfModel(initial_uncertainty=0.02, tolerance=0.005, min_uncertainty=0.0005, "
        "max_uncertainty=0.25, sigma_limit=4.0) evaluates bound = max(tolerance, sigma_limit * "
        "uncertainty) before each update and refits its sample-std uncertainty only from in-bound "
        "residuals, so out-of-bounds faults are flagged and excluded from calibration. Control: a "
        "fixed-threshold detector flags |measured - predicted| > 0.005 on the identical samples. "
        "Pre-declared success criteria: AUTOS healthy phase healthy with zero false alarms, AUTOS "
        "fault detection rate 1.0, fixed-threshold healthy false alarms zero.",
        {"autos_calibration_fault_detection": SEED + 5},
        metrics,
        [
            "Residuals are synthetic Gaussian noise with a fixed injected bias.",
            "The self-model is a bounded statistical monitor, not a claim of self-awareness.",
            "False-alarm and detection rates depend on the chosen tolerance and noise level.",
            "On this constant-bias stream the fixed-threshold control reaches the same fault "
            "detection rate; AUTOS adds an explicit uncertainty and in-bound calibration record.",
        ],
    )


def experiment_chronos():
    rng = random.Random(SEED + 6)
    log = chronos.ChronosLog()
    log.append("init", {"power": 1.0})
    deltas = []
    for index in range(1, 31):
        delta = rng.choice((-0.01, 0.005, 0.02, -0.015))
        deltas.append(delta)
        log.append("update", {"delta": delta}, causes=(index,))
    log.append("seal", {"note": "end"}, causes=(len(log.events),))

    def reducer(state, event):
        state = dict(state)
        state["events"] += 1
        if event.kind == "update":
            state["power"] += event.payload["delta"]
        return state

    initial = {"power": 1.0, "events": 0}
    expected_power = 1.0 + sum(deltas)
    state_a = log.replay(reducer, initial)
    state_b = log.replay(reducer, initial)
    chain_verified = log.verify()
    deterministic_replay = state_a == state_b
    replay_matches = (
        state_a["events"] == 32 and abs(state_a["power"] - expected_power) < 1e-12
    )
    ancestors_verified = log.ancestors(32) == list(range(1, 32))

    events = list(log.events)
    tampered_payload_events = list(events)
    tampered_payload_events[10] = dataclasses.replace(events[10], payload={"delta": 999.0})
    payload_tamper_detected = not chronos.verify_events(tampered_payload_events)
    tampered_sequence_events = [event for position, event in enumerate(events) if position != 5]
    sequence_tamper_detected = not chronos.verify_events(tampered_sequence_events)
    tamper_cases = 2
    tamper_detected = int(payload_tamper_detected) + int(sequence_tamper_detected)

    def plain_checksum(items):
        return maat.sha256_obj(
            [
                {
                    "seq": event.seq,
                    "kind": event.kind,
                    "payload": event.payload,
                    "causes": list(event.causes),
                }
                for event in items
            ]
        )

    control_digest = plain_checksum(events)
    control_tamper_detected = int(plain_checksum(tampered_payload_events) != control_digest) + int(
        plain_checksum(tampered_sequence_events) != control_digest
    )

    metrics = {
        "events": len(events),
        "chain_verified": int(chain_verified),
        "replay_deterministic": int(deterministic_replay),
        "replay_matches_expected_state": int(replay_matches),
        "causal_ancestors_verified": int(ancestors_verified),
        "tamper_cases": tamper_cases,
        "tamper_cases_detected": tamper_detected,
        "plain_checksum_tamper_cases_detected": control_tamper_detected,
        "success_criteria_met": int(
            chain_verified
            and deterministic_replay
            and replay_matches
            and ancestors_verified
            and tamper_detected == tamper_cases
        ),
        "replayed_power": _r(state_a["power"]),
    }
    return _record(
        "chronos_replay_and_tamper_detection",
        "CHRONOS verifies an intact causal hash chain, detects payload and sequence tampering, "
        "replays state deterministically on a seeded event log, and is compared with a plain "
        "SHA-256 checksum control.",
        "A ChronosLog receives an init event, 30 seeded update events with explicit causes to the "
        "previous event, and a seal event. verify() checks seq order, prev_hash links, cause "
        "bounds and SHA-256 digests; replay() sums power deltas twice and compares with the "
        "expected total; ancestors(32) must equal events 1..31. Two tamper cases are then built: "
        "one event payload replaced without rehashing, and one event removed from the sequence. "
        "Control: an unchained SHA-256 checksum over canonical (seq, kind, payload, causes) entries "
        "is recomputed on the same three logs. Pre-declared success criteria: intact chain "
        "verified, both tamper cases detected, replay deterministic and equal to the direct delta "
        "sum, ancestors equal 1..31.",
        {"chronos_replay_and_tamper_detection": SEED + 6},
        metrics,
        [
            "The hash chain is unkeyed: it detects partial edits, but anyone who rewrites every "
            "payload and recomputes all digests and prev_hash links can forge a consistent chain.",
            "No external anchoring, signature or distributed consensus is included.",
            "The plain checksum control detects the same two tamper cases on this log; the chain "
            "adds per-event causal linkage and sequence checks.",
        ],
    )


def build_experiment_bundle():
    experiments = [
        experiment_lux(),
        experiment_pbit(),
        experiment_mnemos(),
        experiment_genesis(),
        experiment_autos(),
        experiment_chronos(),
    ]
    return {
        "schema": EVIDENCE_SCHEMA,
        "program": "PHOTON_GENESIS",
        "version": "0.2-dev",
        "data_scope": "synthetic",
        "generated_by": "experiments/run_experiments.py",
        "scope_note": (
            "Classical coherent-wave, complex-vector and event-log simulations on synthetic data. "
            "No physical hardware, quantum, cognition or consciousness claims."
        ),
        "source_sha256": {name: maat.file_sha256(ROOT / name) for name in SOURCE_FILES},
        "experiments": experiments,
    }


def results_text(bundle):
    return json.dumps(bundle, indent=2, sort_keys=True, ensure_ascii=False, allow_nan=False) + "\n"


def write_evidence(out_dir):
    out = Path(out_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    bundle = build_experiment_bundle()
    (out / "experiment_results.json").write_text(results_text(bundle), encoding="utf-8")
    manifest = maat.write_manifest(out, ["experiment_results.json"], "experiment_manifest.json")
    audit = maat.audit_bundle(bundle, out, manifest)
    (out / "maat_audit.json").write_text(
        json.dumps(audit, indent=2, sort_keys=True, ensure_ascii=False, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    return {"bundle": bundle, "manifest": manifest, "audit": audit}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Run deterministic PHOTON GENESIS experiments.")
    parser.add_argument("--out", default=str(ROOT / "evidence"), help="evidence output directory")
    args = parser.parse_args(argv)
    result = write_evidence(args.out)
    audit = result["audit"]
    print(f"experiments: {len(result['bundle']['experiments'])}")
    print(f"manifest files: {len(result['manifest']['files'])}")
    print(f"maat_audit: {audit['verdict']} (passed={audit['passed']})")
    for record in result["bundle"]["experiments"]:
        print(f"  - {record['id']}: {record['status']}")
    return 0 if audit["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
