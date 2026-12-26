"""CHRONOS: ordered state continuity with a hash chain and explicit causes."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass

GENESIS_HASH = "0" * 64


def canonical_json(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def _digest(body):
    return hashlib.sha256(canonical_json(body).encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class ChronosEvent:
    seq: int
    kind: str
    payload: dict
    causes: tuple
    prev_hash: str
    digest: str


def verify_events(events):
    """Check an ordered event sequence (for example after external storage)."""
    try:
        events = tuple(events)
    except TypeError:
        return False
    prev = GENESIS_HASH
    for index, event in enumerate(events, start=1):
        if not isinstance(event, ChronosEvent) or event.seq != index or event.prev_hash != prev:
            return False
        if any(isinstance(c, bool) or not isinstance(c, int) or not 1 <= c < index for c in event.causes):
            return False
        body = {
            "seq": event.seq,
            "kind": event.kind,
            "payload": event.payload,
            "causes": list(event.causes),
            "prev_hash": event.prev_hash,
        }
        try:
            expected = _digest(body)
        except (TypeError, ValueError):
            return False
        if event.digest != expected:
            return False
        prev = event.digest
    return True


class ChronosLog:
    """Append-only event log for deterministic state replay and tamper checks."""

    def __init__(self):
        self._events = []

    @property
    def events(self):
        return tuple(self._events)

    def append(self, kind, payload, causes=()):
        if not isinstance(kind, str) or not kind:
            raise ValueError("kind must be a non-empty string")
        if not isinstance(payload, dict):
            raise ValueError("payload must be a dict")
        try:
            payload_copy = json.loads(canonical_json(payload))
        except (TypeError, ValueError) as exc:
            raise ValueError("payload must be JSON serializable") from exc
        seq = len(self._events) + 1
        causes = tuple(causes)
        for cause in causes:
            if isinstance(cause, bool) or not isinstance(cause, int) or not 1 <= cause < seq:
                raise ValueError("causes must reference earlier events")
        prev_hash = self._events[-1].digest if self._events else GENESIS_HASH
        body = {
            "seq": seq,
            "kind": kind,
            "payload": payload_copy,
            "causes": list(causes),
            "prev_hash": prev_hash,
        }
        event = ChronosEvent(seq, kind, payload_copy, causes, prev_hash, _digest(body))
        self._events.append(event)
        return event

    def verify(self):
        return verify_events(self._events)

    def replay(self, reducer, initial=None):
        state = initial
        for event in self._events:
            state = reducer(state, event)
        return state

    def ancestors(self, seq):
        if isinstance(seq, bool) or not isinstance(seq, int) or not 1 <= seq <= len(self._events):
            raise ValueError("unknown event sequence")
        seen = set()
        stack = list(self._events[seq - 1].causes)
        while stack:
            cause = stack.pop()
            if cause not in seen:
                seen.add(cause)
                stack.extend(self._events[cause - 1].causes)
        return sorted(seen)
