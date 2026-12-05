"""
Policy compiler for MODESHIFT.

STUB IMPLEMENTATION - turns an English sentence into a structured `Policy` with
a couple of plausible levers via light keyword matching. The real version uses
`claude_client.complete_json` with the Policy JSON schema (CLAUDE.md §6.1).

Fixed contract:  async def compile_policy(text: str) -> Policy
"""
from __future__ import annotations

from ..schemas import (
    Policy, BusHeadwayLever, TransitFareLever, ParkingPriceLever, BikeLanesLever,
    GoFrequencyLever, EbikeSubsidyLever, RemoteWorkLever,
)


async def compile_policy(text: str) -> Policy:
    """Compile English -> Policy. Stub keyword matcher; replaced by Claude tool use."""
    t = (text or "").lower()
    levers: list = []

    if "bus" in t or "transit" in t or "headway" in t:
        levers.append(BusHeadwayLever(corridor="Dundas", headway_min=10.0))
    if "free" in t and ("transit" in t or "fare" in t or "bus" in t):
        levers.append(TransitFareLever(delta_dollars=-999.0, group="all"))
    elif "fare" in t or "cheaper" in t:
        levers.append(TransitFareLever(delta_dollars=-1.0, group="all"))
    if "park" in t:
        levers.append(ParkingPriceLever(location="go_station", price_per_day=10.0))
    if "bike" in t or "cycl" in t:
        levers.append(BikeLanesLever(corridors=["Lakeshore"], zones_affected=[]))
    if "go " in t or "regional" in t or "train" in t:
        levers.append(GoFrequencyLever(line="Lakeshore West", headway_min=15.0))
    if "ebike" in t or "e-bike" in t or "subsid" in t:
        levers.append(EbikeSubsidyLever(amount_dollars=600.0))
    if "remote" in t or "work from home" in t or "wfh" in t:
        levers.append(RemoteWorkLever(days_per_week=2.0))

    if not levers:
        # default demo policy so the pipeline always produces something testable
        levers.append(BusHeadwayLever(corridor="Dundas", headway_min=10.0))
        levers.append(ParkingPriceLever(location="go_station", price_per_day=10.0))

    return Policy(
        title="Transit Priority Package" if len(levers) > 1 else "Policy",
        summary=f"Compiled {len(levers)} lever(s) from: \"{text.strip()}\"." if text else
                "Default demo policy.",
        levers=levers,
        raw_text=text,
    )
