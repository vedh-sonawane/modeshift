"""
Autopilot planning agent for MODESHIFT (CLAUDE.md 6.4).

An agent loop: Claude proposes a policy toward the goal given the full history of
attempts and their scored results; the simulation engine scores it (CO2 cut vs cost
vs equity penalty); Claude sees the outcome and revises. Each iteration streams to the
timeline. If Claude is unavailable it falls back to a deterministic candidate search so
the loop always converges.
"""
from __future__ import annotations
from typing import AsyncIterator

from .. import config
from .claude_client import complete_json
from ..schemas import (
    Policy, AutopilotNode, BusHeadwayLever, ParkingPriceLever, TransitFareLever,
    BikeLanesLever, GoFrequencyLever,
)

_ITERATIONS = 6

# Deterministic fallback candidates (increasing ambition) if Claude is unavailable.
_FALLBACK = [
    ("Bus frequency boost", [BusHeadwayLever(corridor="Dundas", headway_min=12.0)]),
    ("Frequency + GO parking", [BusHeadwayLever(corridor="Dundas", headway_min=10.0),
                                ParkingPriceLever(location="go_station", price_per_day=8.0)]),
    ("Frequency + parking + fare", [BusHeadwayLever(corridor="Dundas", headway_min=10.0),
                                    ParkingPriceLever(location="go_station", price_per_day=10.0),
                                    TransitFareLever(delta_dollars=-1.0, group="low_income")]),
    ("Add bike network", [BusHeadwayLever(corridor="Dundas", headway_min=10.0),
                          ParkingPriceLever(location="go_station", price_per_day=10.0),
                          BikeLanesLever(corridors=["Lakeshore", "Trafalgar"], zones_affected=[])]),
    ("Add GO frequency", [BusHeadwayLever(corridor="Dundas", headway_min=8.0),
                          ParkingPriceLever(location="go_station", price_per_day=12.0),
                          GoFrequencyLever(line="Lakeshore West", headway_min=15.0),
                          TransitFareLever(delta_dollars=-1.5, group="low_income")]),
    ("Full package", [BusHeadwayLever(corridor="Dundas", headway_min=8.0),
                      ParkingPriceLever(location="go_station", price_per_day=12.0),
                      TransitFareLever(delta_dollars=-999.0, group="low_income"),
                      BikeLanesLever(corridors=["Lakeshore", "Trafalgar", "Speers"], zones_affected=[]),
                      GoFrequencyLever(line="Lakeshore West", headway_min=15.0)]),
]

_PROPOSAL_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "summary": {"type": "string"},
        "rationale": {"type": "string", "description": "one sentence on why this should beat the last attempt"},
        "levers": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": ["bus_headway", "new_bus_route",
                             "transit_fare", "parking_price", "bike_lanes", "go_frequency",
                             "ebike_subsidy", "remote_work"]},
                    "corridor": {"type": "string"}, "headway_min": {"type": "number"},
                    "zones_served": {"type": "array", "items": {"type": "string"}},
                    "delta_dollars": {"type": "number"}, "group": {"type": "string"},
                    "location": {"type": "string"}, "price_per_day": {"type": "number"},
                    "corridors": {"type": "array", "items": {"type": "string"}},
                    "zones_affected": {"type": "array", "items": {"type": "string"}},
                    "line": {"type": "string"}, "amount_dollars": {"type": "number"},
                    "days_per_week": {"type": "number"},
                },
                "required": ["type"],
            },
        },
    },
    "required": ["title", "summary", "rationale", "levers"],
}


def _score(result, budget_annual: float, protect_low_income: bool) -> tuple[float, float]:
    co2_gain = -result.co2_change_pct                       # CO2 down is positive
    over_budget = max(result.annual_cost_dollars - budget_annual, 0.0) / max(budget_annual, 1.0)
    low = next((e for e in result.equity if e.income_band.value == "low"), None)
    equity_penalty = 0.0
    if protect_low_income and low is not None and low.gen_cost_change_pct > 0:
        equity_penalty = low.gen_cost_change_pct
    score = co2_gain - 25.0 * over_budget - 0.15 * equity_penalty
    return round(score, 2), round(equity_penalty, 2)


async def _propose(goal: str, budget: float, protect: bool, history: list[dict],
                   tag: str) -> Policy | None:
    system = (
        "You are the Autopilot transport planner for MODESHIFT, optimising policy for Oakville. "
        "Propose ONE policy made of levers (bus_headway, new_bus_route, transit_fare with "
        "delta_dollars where -999 means free and an optional group like low_income, parking_price "
        "with location go_station/downtown/employment and price_per_day, bike_lanes with corridors, "
        "go_frequency with line and headway_min, ebike_subsidy with amount_dollars, remote_work with "
        "days_per_week). Learn from the attempt history: push CO2 down further while staying under the "
        "budget and, if asked, not raising generalized cost for low-income residents. Prefer a new "
        "combination that beats the best score so far.")
    hist_txt = "\n".join(
        f"- {h['title']}: CO2 {h['co2']:+.1f}%, cost ${h['cost']:,.0f}, low-income cost change "
        f"{h['low']:+.1f}%, score {h['score']}" for h in history) or "(no attempts yet)"
    user = (f"Goal: {goal}\nAnnual budget: ${budget:,.0f}\nProtect low-income: {protect}\n\n"
            f"Attempt history:\n{hist_txt}\n\nPropose the next policy.")
    try:
        data = await complete_json(system, user, _PROPOSAL_SCHEMA, tool_name="plan",
                                   max_tokens=700)
        data.setdefault("raw_text", goal)
        return Policy.model_validate(data)
    except Exception:
        return None


async def stream_autopilot(simulator, goal: str, budget_annual: float,
                           protect_low_income: bool) -> AsyncIterator[dict]:
    history: list[dict] = []
    best_node: AutopilotNode | None = None

    for i in range(_ITERATIONS):
        policy = None
        if config.HAS_KEY or config.DEMO_MODE:
            policy = await _propose(goal, budget_annual, protect_low_income, history,
                                    tag=f"autopilot-{goal[:40]}-{i}")
        if policy is None:
            title, levers = _FALLBACK[i % len(_FALLBACK)]
            policy = Policy(title=title, summary=f"Autopilot iteration {i + 1}",
                            levers=list(levers), raw_text=goal)

        result, _modes = simulator.run(policy)
        score, equity_penalty = _score(result, budget_annual, protect_low_income)
        low = next((e for e in result.equity if e.income_band.value == "low"), None)
        node = AutopilotNode(
            iteration=i + 1, policy=policy, co2_change_pct=result.co2_change_pct,
            annual_cost_dollars=result.annual_cost_dollars, equity_penalty=equity_penalty,
            score=score,
            rationale=(f"{abs(result.co2_change_pct):.1f}% CO2 cut at "
                       f"${result.annual_cost_dollars/1e6:.1f}M/yr."))
        history.append({"title": policy.title, "co2": result.co2_change_pct,
                        "cost": result.annual_cost_dollars,
                        "low": (low.gen_cost_change_pct if low else 0.0), "score": score})
        if best_node is None or node.score > best_node.score:
            best_node = node
        yield {"node": node}

    yield {"best": best_node, "done": True}
