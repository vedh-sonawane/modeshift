"""
Town Hall for MODESHIFT.

STUB IMPLEMENTATION - picks participants, streams a short scripted debate, and
extracts structured grievances. The real version selects the 3 most-helped + 3
most-hurt residents (income-diverse) and streams a Claude-driven debate
(CLAUDE.md §6.3).

Fixed contract:
    def select_participants(residents, before_after) -> list[dict]
    async def stream_townhall(participants, policy) -> AsyncIterator[dict]   # {speaker, delta}
    async def extract_grievances(transcript, participants) -> list[Grievance]
"""
from __future__ import annotations
from typing import AsyncIterator, Any

from ..schemas import Policy, Grievance


def select_participants(residents, before_after) -> list[dict]:
    """Return up to 6 participants as [{id, name, income_band, ...}].

    `before_after` may be a dict {resident_id: delta} or similar; the stub just
    takes the first few residents and labels them. Real version ranks by utility
    change and enforces income diversity.
    """
    out: list[dict] = []
    for r in list(residents)[:6]:
        out.append({
            "id": r.id,
            "name": f"Resident {r.id:04d}",
            "who": f"{r.income_band.value} income, {r.home_zone}",
            "income_band": r.income_band.value,
            "home_zone": r.home_zone,
            "base_mode": r.base_mode or "car",
        })
    return out


async def stream_townhall(participants: list[dict], policy: Policy) -> AsyncIterator[dict]:
    """Stream {speaker:{id,name}, delta:str} events for a short debate."""
    title = policy.title if policy else "the policy"
    lines = [
        ("For me this finally makes the bus worth taking. ", 0),
        ("I'm worried about paying more to park at the GO station. ", 1),
        ("My street still has no safe bike route - fix that first. ", 2),
        ("If service is every 10 minutes I'd leave the car at home. ", 3),
        ("Low-income riders need the fare break more than I do. ", 4),
        ("Overall this moves us in the right direction. ", 5),
    ]
    for text, idx in lines:
        if not participants:
            break
        p = participants[idx % len(participants)]
        speaker = {"id": p["id"], "name": p["name"]}
        for i in range(0, len(text), 6):
            yield {"speaker": speaker, "delta": text[i:i + 6]}


async def extract_grievances(transcript: str, participants: list[dict]) -> list[Grievance]:
    """Extract structured grievances from the debate transcript (stub)."""
    out: list[Grievance] = []
    samples = [
        ("Parking price at GO makes my commute more expensive", "Exempt low-income permit holders", "high"),
        ("No safe cycling route on my corridor", "Build the promised bike lanes first", "medium"),
        ("Bus is still too infrequent off-peak", "Extend the 10-minute headway to midday", "medium"),
    ]
    for i, (problem, fix, sev) in enumerate(samples):
        p = participants[i % len(participants)] if participants else {"id": -1, "who": "resident"}
        out.append(Grievance(
            resident_id=p.get("id", -1),
            who=p.get("who", "resident"),
            problem=problem,
            requested_fix=fix,
            severity=sev,
        ))
    return out
