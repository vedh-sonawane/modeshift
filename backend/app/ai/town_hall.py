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


_MODE_WORD = {"car": "drive", "bus": "take the bus", "go": "take the GO train",
              "bike": "bike", "walk": "walk"}


def _turn_system(p: dict, policy: Policy) -> str:
    before, after = p.get("base_mode", "car"), p.get("after_mode", p.get("base_mode", "car"))
    bw, aw = _MODE_WORD.get(before, before), _MODE_WORD.get(after, after)
    if after != before:
        move = (f"Before this policy you used to {bw}; under it you now {aw}, and you are glad you "
                f"made the switch. You must speak as someone who now {aw}s - never claim you still {bw}.")
    elif before == "car":
        move = ("You drive, and under this policy you are STILL driving - it did not win you over and "
                "you may be paying more. Never claim you switched to transit or biking.")
    else:
        move = f"You {bw}, and that does not change under this policy. Stay consistent with that."
    return (
        f"You are {p['name']}, a synthetic Oakville resident at a live town-hall meeting. "
        f"You are {p['income_band']} income, live in {p['home_zone']}, commute to {p['work_place']}. "
        f"{move} The policy on the table is \"{policy.title}\": {policy.summary}. "
        "Speak in first person, ONE or TWO sentences, specific and natural, reacting to the debate so "
        "far. Stay 100% consistent with your own commute above for the whole debate. No emojis, no "
        "statistics you cannot know.")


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
        context = "\n".join(transcript[-6:]) or "(You are opening the discussion.)"
        user = f"Debate so far:\n{context}\n\nIt is your turn, {p['name']}. Respond now."
        said: list[str] = []
        async for delta in stream_text(_turn_system(p, policy),
                                       [{"role": "user", "content": user}],
                                       max_tokens=220,
                                       cache_tag=f"townhall-{policy.title}-{idx}-{p['id']}"):
            if not delta:
                continue
            said.append(delta)
            # speaker travels with every delta; the first non-empty delta registers the turn,
            # so a turn that produces nothing never shows up as an empty bubble.
            yield {"speaker": speaker, "delta": delta}
        if said:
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


def compute_sentiment(residents, before_after: dict) -> dict:
    """Objective room rating from the simulation itself: of the residents who drove at
    baseline, how many this policy actually won over to a greener mode. No LLM guessing."""
    by_id = {r.id: r for r in residents}
    base_car = switched = 0
    for rid, after_mode in before_after.items():
        r = by_id.get(rid)
        if r is None or (r.base_mode or "car") != "car":
            continue
        base_car += 1
        if after_mode != "car":
            switched += 1
    support_pct = round(100 * switched / base_car) if base_car else 0
    if support_pct >= 40:
        label = "Majority in favour"
    elif support_pct >= 18:
        label = "Mixed reception"
    else:
        label = "Little appetite"
    return {"support_pct": support_pct, "sentiment": label,
            "drivers_won_over": switched, "drivers_total": base_car}


_VERDICT_SCHEMA = {
    "type": "object",
    "properties": {
        "statement": {"type": "string"},
        "next_steps": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["statement", "next_steps"],
}


async def summarize_townhall(transcript: str, participants: list[dict], policy: Policy,
                             stats: dict, grievances: list[Grievance]) -> dict:
    """Closing chair's verdict: one grounded final statement plus 2-3 concrete next steps
    that respond to the grievances. The numeric rating comes from compute_sentiment (above)."""
    verdict = {"sentiment": stats["sentiment"], "support_pct": stats["support_pct"],
               "statement": "", "next_steps": []}
    griev_lines = "\n".join(f"- {g.who}: {g.problem} (wants: {g.requested_fix})" for g in grievances) or "(none)"
    system = (
        "You are the impartial chair closing an Oakville town-hall on a transport policy. "
        f"Of {stats['drivers_total']} residents who drove to work, {stats['drivers_won_over']} were "
        f"won over to a greener mode under this policy ({stats['support_pct']}%); the room reads as "
        f"\"{stats['sentiment']}\". Write a 'statement': two calm, balanced sentences summarising where "
        "the room landed and the main tension. Then 'next_steps': 2 to 3 short, concrete actions the "
        "Town should take next that directly address the grievances below. No emojis, no dashes.")
    user = f"Policy: {policy.title}. {policy.summary}\n\nGrievances raised:\n{griev_lines}\n\nTranscript:\n{transcript[:2500]}"
    try:
        data = await complete_json(system, user, _VERDICT_SCHEMA, tool_name="verdict", max_tokens=500)
        verdict["statement"] = data.get("statement", "").strip()
        verdict["next_steps"] = [s.strip() for s in data.get("next_steps", [])[:3] if s.strip()]
    except Exception:
        verdict["statement"] = (f"The room was {stats['sentiment'].lower()}: {stats['drivers_won_over']} "
                                f"of {stats['drivers_total']} drivers said they would switch, while others "
                                "raised real concerns about cost and access.")
        verdict["next_steps"] = ["Review the grievances above before any rollout.",
                                 "Pilot the policy on one corridor and measure the response."]
    return verdict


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
