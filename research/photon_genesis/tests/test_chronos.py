"""Tests for the CHRONOS causal event log."""
import dataclasses
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import chronos  # noqa: E402


class ChronosTests(unittest.TestCase):
    def build_log(self):
        log = chronos.ChronosLog()
        log.append("init", {"power": 1.0})
        log.append("update", {"delta": 0.1}, causes=(1,))
        log.append("update", {"delta": -0.2}, causes=(2,))
        log.append("join", {"total": 0.9}, causes=(2, 3))
        return log

    def test_empty_log_is_valid(self):
        log = chronos.ChronosLog()
        self.assertTrue(log.verify())
        self.assertEqual(log.events, ())

    def test_append_assigns_sequence_and_digests(self):
        log = self.build_log()
        self.assertTrue(log.verify())
        self.assertEqual([event.seq for event in log.events], [1, 2, 3, 4])
        self.assertEqual(log.events[0].prev_hash, chronos.GENESIS_HASH)
        for event in log.events:
            self.assertEqual(len(event.digest), 64)
            self.assertEqual(event.prev_hash, chronos.GENESIS_HASH if event.seq == 1 else log.events[event.seq - 2].digest)

    def test_hash_chain_is_deterministic(self):
        first = self.build_log()
        second = self.build_log()
        self.assertEqual([event.digest for event in first.events], [event.digest for event in second.events])
        self.assertEqual(chronos.canonical_json({"b": 1, "a": 2}), '{"a":2,"b":1}')

    def test_invalid_append_is_rejected(self):
        log = self.build_log()
        with self.assertRaises(ValueError):
            log.append("", {})
        with self.assertRaises(ValueError):
            log.append("bad", [1, 2])
        with self.assertRaises(ValueError):
            log.append("bad", {"x": 1}, causes=(5,))
        with self.assertRaises(ValueError):
            log.append("bad", {"x": 1}, causes=(0,))
        with self.assertRaises(ValueError):
            log.append("bad", {"x": float("nan")})
        with self.assertRaises(ValueError):
            log.append("bad", {"x": True}, causes=(True,))

    def test_payload_tamper_is_detected(self):
        log = self.build_log()
        events = list(log.events)
        events[2] = dataclasses.replace(events[2], payload={"delta": 99.0})
        self.assertTrue(chronos.verify_events(log.events))
        self.assertFalse(chronos.verify_events(events))
        tampered = chronos.ChronosLog()
        tampered._events = events
        self.assertFalse(tampered.verify())

    def test_removed_or_reordered_events_are_detected(self):
        log = self.build_log()
        events = list(log.events)
        self.assertFalse(chronos.verify_events(events[:2] + events[3:]))
        self.assertFalse(chronos.verify_events([events[1], events[0], events[2], events[3]]))
        self.assertFalse(chronos.verify_events([events[0], "not-an-event"]))
        self.assertFalse(chronos.verify_events(None))

    def test_unkeyed_chain_is_integrity_not_authentication(self):
        # No secret key or signature: a forger can build a fresh valid chain for new contents.
        forged = chronos.ChronosLog()
        forged.append("init", {"power": 999.0})
        forged.append("update", {"delta": 0.1}, causes=(1,))
        self.assertTrue(forged.verify())

    def test_replay_is_deterministic_and_ordered(self):
        log = self.build_log()
        seen = []

        def reducer(state, event):
            seen.append(event.seq)
            if event.kind == "update":
                return state + event.payload["delta"]
            return state

        first = log.replay(reducer, 1.0)
        self.assertEqual(seen, [1, 2, 3, 4])
        self.assertAlmostEqual(first, 0.9, places=12)
        self.assertEqual(first, log.replay(reducer, 1.0))

    def test_ancestors_return_causal_closure(self):
        log = self.build_log()
        self.assertEqual(log.ancestors(1), [])
        self.assertEqual(log.ancestors(2), [1])
        self.assertEqual(log.ancestors(4), [1, 2, 3])
        for bad in (0, 5, True, "1"):
            with self.assertRaises(ValueError):
                log.ancestors(bad)


if __name__ == "__main__":
    unittest.main()
