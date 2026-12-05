"""
Policy compiler for MODESHIFT (CLAUDE.md 6.1).

Turns a mayor's plain-English transport policy into a structured `Policy` of typed
levers using Claude tool use (strict JSON via claude_client.complete_json). If the
API is unavailable or returns something unparseable, it falls back to a transparent
keyword matcher so the demo pipeline always produces a testable policy.
"""
from __future__ import annotations

from pydantic import ValidationError

from .. import config
from .claude_client import complete_json
from ..schemas import (
    Policy, BusHeadwayLever, TransitFareLever, ParkingPriceLever, BikeLanesLever,
    GoFrequencyLever, EbikeSubsidyLever, RemoteWorkLever, WalkabilityLever,
    CongestionChargeLever, ParkAndRideLever, CarpoolHovLever,
)

_LEVER_TYPES = [
    "bus_headway", "new_bus_route", "transit_fare", "parking_price",
    "bike_lanes", "go_frequency", "ebike_subsidy", "remote_work",
    "walkability", "congestion_charge", "park_and_ride", "carpool_hov",
]

_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "short title for the policy card"},
        "summary": {"type": "string", "description": "one plain-English sentence restating the policy"},
        "levers": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": _LEVER_TYPES},
                    "route_ids": {"type": "array", "items": {"type": "string"}},
                    "corridor": {"type": "string"},
                    "headway_min": {"type": "number"},
                    "zones_served": {"type": "array", "items": {"type": "string"}},
                    "delta_dollars": {"type": "number", "description": "fare change $; use -999 for free"},
                    "group": {"type": "string"},
                    "location": {"type": "string", "description": "go_station | downtown | employment"},
                    "price_per_day": {"type": "number"},
                    "corridors": {"type": "array", "items": {"type": "string"}},
                    "zones_affected": {"type": "array", "items": {"type": "string"}},
                    "line": {"type": "string"},
                    "amount_dollars": {"type": "number"},
                    "days_per_week": {"type": "number"},
                    "charge_dollars": {"type": "number"},
                    "station": {"type": "string"},
                },
                "required": ["type"],
            },
        },
    },
    "required": ["title", "summary", "levers"],
}

_SYSTEM = (
    "You are the policy compiler for MODESHIFT, a transport digital twin of Oakville, "
    "Ontario. Convert the user's plain-English transport policy into structured levers. "
    "Available lever types: bus_headway (route_ids or corridor + headway_min), "
    "new_bus_route (corridor + headway_min + zones_served), transit_fare (delta_dollars, "
    "use -999 for free, optional group like low_income or students), parking_price "
    "(location one of go_station/downtown/employment + price_per_day), bike_lanes "
    "(corridors + zones_affected), go_frequency (line + headway_min), ebike_subsidy "
    "(amount_dollars), remote_work (days_per_week), walkability (sidewalks / pedestrian "
    "upgrades, zones_affected or corridor), congestion_charge (charge_dollars, location "
    "downtown/core/all), park_and_ride (station), carpool_hov (HOV or carpool lane, "
    "corridor). Pick realistic Oakville corridors (Dundas, Trafalgar, Lakeshore, Speers, "
    "Kerr) and the Lakeshore West GO line when implied. Give a short title and a "
    "one-sentence summary. If the request is not directly supported, map it to the CLOSEST "
    "lever (sidewalks to walkability, a road toll or cordon to congestion_charge, an HOV or "
    "carpool lane to carpool_hov, a commuter lot to park_and_ride) and note that mapping in "
    "the summary. Never return an empty lever list; always model the closest intervention."
)


async def compile_policy(text: str) -> Policy:
    """Compile English -> Policy. Real Claude tool use, keyword fallback on failure."""
    if config.HAS_KEY or config.DEMO_MODE:
        try:
            data = await complete_json(_SYSTEM, text, _SCHEMA, tool_name="policy",
                                       max_tokens=900, temperature=0.1)
            data.setdefault("raw_text", text)
            return Policy.model_validate(data)
        except (ValidationError, RuntimeError, KeyError, Exception):
            # fall through to the deterministic matcher below
            pass
    return _compile_keywords(text)


def _compile_keywords(text: str) -> Policy:
    """Transparent offline fallback: light keyword matching to plausible levers."""
    t = (text or "").lower()
    levers: list = []
    if "bus" in t or "transit" in t or "headway" in t:
        levers.append(BusHeadwayLever(corridor="Dundas", headway_min=10.0))
    if "free" in t and ("transit" in t or "fare" in t or "bus" in t):
        levers.append(TransitFareLever(delta_dollars=-999.0,
                                       group="low_income" if "low" in t or "income" in t else "all"))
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
    if "sidewalk" in t or "walkab" in t or "pedestrian" in t:
        levers.append(WalkabilityLever(zones_affected=[], corridor="Old Oakville"))
    if "congestion" in t or "toll" in t or "cordon" in t or "road charge" in t or "road pricing" in t:
        levers.append(CongestionChargeLever(charge_dollars=5.0, location="downtown"))
    if "carpool" in t or "hov" in t or "car pool" in t or "ride share" in t or "rideshare" in t:
        levers.append(CarpoolHovLever(corridor="QEW"))
    if "park and ride" in t or "park-and-ride" in t or "commuter lot" in t:
        levers.append(ParkAndRideLever(station="Oakville GO"))
    if not levers:
        levers.append(BusHeadwayLever(corridor="Dundas", headway_min=10.0))
        levers.append(ParkingPriceLever(location="go_station", price_per_day=10.0))
    return Policy(
        title="Transit Priority Package" if len(levers) > 1 else "Transit Policy",
        summary=(f"Compiled {len(levers)} lever(s) from your request." if text
                 else "Default demo policy."),
        levers=levers,
        raw_text=text,
    )
