"""Autopilot route (SSE). Streams each planning iteration, then the best plan."""
from __future__ import annotations
import json
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..ai.autopilot import stream_autopilot

router = APIRouter(tags=["autopilot"])


class AutopilotBody(BaseModel):
    goal: str
    budget_annual: float = 5_000_000.0
    protect_low_income: bool = True


def _enc(o):
    if hasattr(o, "model_dump"):
        return o.model_dump()
    raise TypeError(f"not serializable: {type(o)}")


def _sse(obj: dict) -> str:
    return f"data: {json.dumps(obj, ensure_ascii=False, default=_enc)}\n\n"


@router.post("/autopilot")
async def autopilot(body: AutopilotBody, request: Request) -> StreamingResponse:
    simulator = request.app.state.simulator

    async def gen():
        async for ev in stream_autopilot(
                simulator, body.goal, body.budget_annual, body.protect_low_income):
            yield _sse(ev)

    return StreamingResponse(gen(), media_type="text/event-stream")
