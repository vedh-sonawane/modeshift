"""
Town Hall for MODESHIFT (CLAUDE.md 6.3).

Selects the residents most helped and most hurt by a policy (income-diverse),
streams a live in-character debate between them, then extracts structured
grievances from the transcript.
"""
from __future__ import annotations
from typing import AsyncIterator

from ..schemas import Policy, Grievance
from .claude_client import stream_text, complete_json

# Synthetic first names so participants read as people (no real personal data).
_NAMES = [
    "Priya", "Marcus", "Elena", "Daniel", "Aisha", "Tom", "Grace", "Omar",
    "Nadia", "Ben", "Sofia", "Raj", "Hannah", "Leo", "Mei", "Carlos",
    "Fatima", "Owen", "Zara", "Jack",
]


def _name(rid: int) -> str:
    return _NAMES[rid % len(_NAMES)]


def _band(r) -> str:
    return getattr(r.income_band, "value", str(r.income_band))


def _pick_diverse(pool: list, k: int) -> list:
    """Round-robin across income bands for diversity, preserving pool order."""
    buckets: dict[str, list] = {}
    for r in pool:
        buckets.setdefault(_band(r), []).append(r)
    out, bands = [], list(buckets.keys())
    i = 0
    while len(out) < k and any(buckets.values()):
        b = bands[i % len(bands)]
        if buckets[b]:
            out.append(buckets[b].pop(0))
        i += 1
        if i > 10_000:
            break
    return out


def select_participants(residents, before_after: dict) -> list[dict]:
    """3 most-helped (switched off car) + 3 most-hurt (still driving / bear new costs),
    income-diverse. `before_after` maps resident_id -> chosen mode after the policy."""
    by_id = {r.id: r for r in residents}
    helped_pool, hurt_pool = [], []
    for rid, after_mode in before_after.items():
        r = by_id.get(rid)
        if r is None:
            continue
        base = r.base_mode or "car"
        if base == "car" and after_mode != "car":
            helped_pool.append(r)
        elif base == "car" and after_mode == "car":
            hurt_pool.append(r)
    # most-hurt: prioritise lower income (they feel costs most)
    order = {"low": 0, "mid": 1, "high": 2, "vhigh": 3}
    hurt_pool.sort(key=lambda r: order.get(_band(r), 9))

    helped = _pick_diverse(helped_pool, 3)
    hurt = _pick_diverse(hurt_pool, 3)

    def pack(r, role):
        return {"id": r.id, "name": _name(r.id), "role": role,
                "who": f"{_name(r.id)}, {_band(r)} income, {r.home_zone}",
                "income_band": _band(r), "home_zone": r.home_zone,
                "base_mode": r.base_mode or "car",
                "after_mode": before_after.get(r.id, r.base_mode or "car"),
                "work_place": r.work_place}
    return [pack(r, "helped") for r in helped] + [pack(r, "hurt") for r in hurt]


def _turn_system(p: dict, policy: Policy) -> str:
    role = ("This policy helps you: you are switching off driving." if p["role"] == "helped"
            else "This policy does not win you over: you keep driving and may bear new costs.")
    return (
        f"You are {p['name']}, a synthetic Oakville resident at a live town-hall meeting. "
        f"You are {p['income_band']} income, live in {p['home_zone']}, commute to {p['work_place']}, "
        f"and currently drive. {role} "
        f'The policy on the table is "{policy.title}": {policy.summary}. '
        "Speak in first person, ONE or TWO sentences, specific and natural, reacting to the debate so "
        "far. Do not repeat others verbatim. No emojis, no statistics you cannot know.")


async def stream_townhall(participants: list[dict], policy: Policy) -> AsyncIterator[dict]:
    if not participants:
        return
    # Alternate helped/hurt for a lively exchange.
    helped = [p for p in participants if p["role"] == "helped"]
    hurt = [p for p in participants if p["role"] == "hurt"]
    order: list[dict] = []
    for i in range(max(len(helped), len(hurt))):
        if i < len(helped):
            order.append(helped[i])
        if i < len(hurt):
            order.append(hurt[i])
    turns = order + order  # two rounds
    turns = turns[:10]

    transcript: list[str] = []
    for idx, p in enumerate(turns):
        speaker = {"id": p["id"], "name": p["name"]}
        yield {"speaker": speaker, "delta": ""}
        context = "\n".join(transcript[-6:]) or "(You are opening the discussion.)"
        user = f"Debate so far:\n{context}\n\nIt is your turn, {p['name']}. Respond now."
        said: list[str] = []
        async for delta in stream_text(_turn_system(p, policy),
                                       [{"role": "user", "content": user}],
                                       max_tokens=220,
                                       cache_tag=f"townhall-{policy.title}-{idx}-{p['id']}"):
            said.append(delta)
            yield {"speaker": speaker, "delta": delta}
        transcript.append(f"{p['name']}: {''.join(said).strip()}")


_GRIEVANCE_SCHEMA = {
    "type": "object",
    "properties": {
        "grievances": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "who": {"type": "string"},
                    "problem": {"type": "string"},
                    "requested_fix": {"type": "string"},
                    "severity": {"type": "string", "enum": ["low", "medium", "high"]},
                },
                "required": ["who", "problem", "requested_fix", "severity"],
            },
        }
    },
    "required": ["grievances"],
}


async def extract_grievances(transcript: str, participants: list[dict]) -> list[Grievance]:
    if not transcript.strip():
        return []
    name_to_id = {p["name"]: p["id"] for p in participants}
    system = ("Extract the distinct grievances raised in this town-hall transcript. For each, give "
              "who raised it (their name), the problem, the specific fix they want, and a severity "
              "(low/medium/high). Only include real concerns stated in the transcript.")
    try:
        data = await complete_json(system, transcript, _GRIEVANCE_SCHEMA,
                                   tool_name="grievances", max_tokens=700)
        out: list[Grievance] = []
        for g in data.get("grievances", [])[:8]:
            who = g.get("who", "resident")
            rid = name_to_id.get(who.split(",")[0].strip(), -1)
            out.append(Grievance(resident_id=rid, who=who,
                                  problem=g.get("problem", ""),
                                  requested_fix=g.get("requested_fix", ""),
                                  severity=g.get("severity", "medium")))
        return out
    except Exception:
        return []
