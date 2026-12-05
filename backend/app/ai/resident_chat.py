"""
Resident chat for MODESHIFT (CLAUDE.md 6.2).

Builds a first-person persona system prompt from a synthetic resident's record plus
their before/after mode probabilities and the applied policy, then streams a short,
in-character reply. The resident speaks like a real Oakville person and never
contradicts their own numbers.
"""
from __future__ import annotations
from typing import AsyncIterator, Optional

from ..schemas import Resident, Policy
from .claude_client import stream_text

_INCOME_WORDS = {
    "low": "a tight household budget",
    "mid": "a middle household income",
    "high": "a comfortable household income",
    "vhigh": "a high household income",
}


def _top_mode(probs: dict[str, float]) -> Optional[str]:
    return max(probs, key=probs.get) if probs else None


def _persona(resident: Resident, policy: Optional[Policy],
             before: dict[str, float], after: dict[str, float]) -> str:
    band = getattr(resident.income_band, "value", str(resident.income_band))
    before_mode = _top_mode(before) or (resident.base_mode or "car")
    after_mode = _top_mode(after) or before_mode
    shifted = after_mode != before_mode

    lines = [
        "You ARE a synthetic Oakville commuter in the MODESHIFT transport model. Stay fully in character.",
        f"Home neighbourhood: {resident.home_zone}. You commute to {resident.work_place} "
        f"(about {resident.distance_km:.0f} km each way). You have {_INCOME_WORDS.get(band, 'a household income')} "
        f"and {'a car available' if resident.has_car else 'no car available'}.",
        f"Your nearest bus stop is about {resident.nearest_stop_walk_min:.0f} minutes walk; "
        f"the nearest GO station about {resident.nearest_go_walk_min:.0f} minutes away.",
        f"Before this policy you would most likely commute by {before_mode}.",
    ]
    if policy and policy.levers:
        lines.append(f'The proposed policy is "{policy.title}": {policy.summary}')
        if shifted:
            lines.append(
                f"Under it the model says you would now most likely switch to {after_mode}. "
                "Speak as someone who finds that switch worthwhile and say why in your own words.")
        else:
            lines.append(
                f"Under it you would most likely still commute by {after_mode}. "
                "Speak honestly about whether it helps you, costs you, or changes little.")
    else:
        lines.append("No policy is applied yet; talk about your current commute.")
    lines.append(
        "Rules: first person, 1 to 3 short sentences, natural and specific like a real person at a "
        "town meeting. Never invent statistics. Never contradict the mode facts above. No emojis.")
    return "\n".join(lines)


async def stream_resident_reply(resident: Resident, policy: Optional[Policy],
                                before: dict[str, float], after: dict[str, float],
                                messages: list[dict]) -> AsyncIterator[str]:
    system = _persona(resident, policy, before, after)
    convo = [{"role": m["role"], "content": m["content"]} for m in (messages or [])]
    if not convo or convo[-1].get("role") != "user":
        convo.append({"role": "user",
                      "content": "Tell me how you get to work and what you think of this plan."})
    ptag = policy.title if policy else "baseline"
    async for delta in stream_text(system, convo, max_tokens=240,
                                   cache_tag=f"chat-{resident.id}-{ptag}-{len(convo)}"):
        yield delta
