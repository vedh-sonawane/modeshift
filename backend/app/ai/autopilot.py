"""
Autopilot planning agent for MODESHIFT.

STUB IMPLEMENTATION - streams several iterations of {node: AutopilotNode} then a
final {best, done}. Each iteration actually runs the provided simulator so the
numbers are internally consistent. The real version has Claude propose/revise
levers from history + grievances (CLAUDE.md §6.4).

Fixed contract:
    async def stream_autopilot(simulator, goal, budget_annual, protect_low_income)
        -> AsyncIterator[dict]
"""
from __future__ import annotations
from typing import AsyncIterator

from ..schemas import (
    Policy, AutopilotNode, BusHeadwayLever, ParkingPriceLever, TransitFareLever,
    BikeLanesLever, GoFrequencyLever,
)

# Candidate policies the stub "searches" over, increasing ambition each iteration.
_CANDIDATES = [
    ("Bus frequency boost", [BusHeadwayLever(corridor="Dundas", headway_min=12.0)]),
    ("Frequency + parking", [BusHeadwayLever(corridor="Dundas", headway_min=10.0),
                             ParkingPriceLever(location="go_station", price_per_day=8.0)]),
    ("Frequency + parking + fare", [BusHeadwayLever(corridor="Dundas", headway_min=10.0),
                                    ParkingPriceLever(location="go_station", price_per_day=10.0),
                                    TransitFareLever(delta_dollars=-1.0, group="low_income")]),
    ("Full package", [BusHeadwayLever(corridor="Dundas", headway_min=8.0),
                      ParkingPriceLever(location="go_station", price_per_day=12.0),
                      TransitFareLever(delta_dollars=-1.5, group="low_income"),
                      BikeLanesLever(corridors=["Lakeshore", "Trafalgar"], zones_affected=[]),
                      GoFrequencyLever(line="Lakeshore West", headway_min=15.0)]),
]


def _score(result, budget_annual: float, protect_low_income: bool) -> tuple[float, float]:
    """Return (score, equity_penalty). Higher score = better."""
    co2_gain = -result.co2_change_pct                       # CO2 down is positive
    over_budget = max(result.annual_cost_dollars - budget_annual, 0.0) / max(budget_annual, 1.0)
    low = next((e for e in result.equity if e.income_band.value == "low"), None)
    equity_penalty = 0.0
    if protect_low_income and low is not None and low.gen_cost_change_pct > 0:
        equity_penalty = low.gen_cost_change_pct
    score = co2_gain - 20.0 * over_budget - 2.0 * equity_penalty
    return round(score, 2), round(equity_penalty, 2)


async def stream_autopilot(simulator, goal: str, budget_annual: float,
                           protect_low_income: bool) -> AsyncIterator[dict]:
    """Iterate candidate policies, scoring each against the goal; stream nodes."""
    best_node: AutopilotNode | None = None
    for i, (title, levers) in enumerate(_CANDIDATES):
        policy = Policy(title=title, summary=f"Autopilot iteration {i + 1} toward: {goal}",
                        levers=list(levers), raw_text=goal)
        result, _modes = simulator.run(policy)
        score, equity_penalty = _score(result, budget_annual, protect_low_income)
        node = AutopilotNode(
            iteration=i + 1,
            policy=policy,
            co2_change_pct=result.co2_change_pct,
            annual_cost_dollars=result.annual_cost_dollars,
            equity_penalty=equity_penalty,
            score=score,
            rationale=(f"Added levers to push CO2 down {abs(result.co2_change_pct):.1f}% "
                       f"at ${result.annual_cost_dollars:,.0f}/yr."),
        )
        if best_node is None or node.score > best_node.score:
            best_node = node
        yield {"node": node}

    yield {"best": best_node, "done": True}
