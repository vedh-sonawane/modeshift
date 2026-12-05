"""Simulation routes: run a policy and return the result + per-resident modes,
plus per-resident before/after probabilities for the dossier."""
from __future__ import annotations
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel

from ..schemas import Policy, SimResult

router = APIRouter(tags=["sim"])


class SimulateBody(BaseModel):
    policy: Policy


class ModeAssignment(BaseModel):
    id: int
    mode: str


class SimulateResponse(BaseModel):
    result: SimResult
    modes: list[ModeAssignment]


@router.post("/simulate", response_model=SimulateResponse)
async def simulate(body: SimulateBody, request: Request) -> SimulateResponse:
    sim = request.app.state.simulator
    result, modes = sim.run(body.policy)
    return SimulateResponse(
        result=result,
        modes=[ModeAssignment(id=rid, mode=m) for rid, m in modes],
    )


@router.get("/resident/{res_id}")
async def resident(res_id: int, request: Request) -> dict:
    residents = request.app.state.residents
    r = next((x for x in residents if x.id == res_id), None)
    if r is None:
        raise HTTPException(status_code=404, detail="resident not found")
    before = dict(r.base_probs) if r.base_probs else {}
    # No policy applied here -> after == before for the baseline dossier view.
    after = dict(before)
    return {"resident": r.model_dump(), "before": before, "after": after}
