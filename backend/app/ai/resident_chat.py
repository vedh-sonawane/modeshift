"""
Resident chat for MODESHIFT.

STUB IMPLEMENTATION - streams a short, persona-flavoured reply in chunks so the
SSE/typing animation works end to end. The real version builds a persona system
prompt from the resident record + before/after probs and uses
`claude_client.stream_text` (CLAUDE.md §6.2).

Fixed contract:
    async def stream_resident_reply(resident, policy, before, after, messages)
        -> AsyncIterator[str]
"""
from __future__ import annotations
from typing import AsyncIterator, Optional

from ..schemas import Resident, Policy


async def stream_resident_reply(
    resident: Resident,
    policy: Optional[Policy],
    before: dict[str, float],
    after: dict[str, float],
    messages: list[dict],
) -> AsyncIterator[str]:
    """Yield text deltas for one resident's reply. Stub echoes grounded facts."""
    last = ""
    for m in reversed(messages or []):
        if m.get("role") == "user":
            last = m.get("content", "")
            break

    mode = resident.base_mode or "car"
    reply = (
        f"I live in {resident.home_zone} and commute about "
        f"{resident.distance_km:.0f} km to {resident.work_place.title()}. "
        f"Right now I usually drive - I take the {mode}. "
    )
    if policy is not None:
        reply += (
            f"With \"{policy.title}\", switching modes starts to make sense for me. "
            "You asked: " + (f"'{last}'. " if last else "")
            + "Honestly it depends on whether the service is reliable enough."
        )
    else:
        reply += "Ask me about my commute and I'll tell you what would get me out of the car."

    # chunk to ~6 chars so the stream feels live (mirrors claude_client replay)
    for i in range(0, len(reply), 6):
        yield reply[i:i + 6]
