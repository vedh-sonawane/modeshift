"""Town Hall route (SSE). Streams a debate between affected residents, then
emits extracted grievances, then done."""
from __future__ import annotations
import json
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..schemas import Policy
from ..ai.town_hall import (select_participants, stream_townhall, extract_grievances,
                            compute_sentiment, summarize_townhall)

router = APIRouter(tags=["townhall"])


class TownHallBody(BaseModel):
    policy: Policy


def _sse(obj: dict) -> str:
    return f"data: {json.dumps(obj, ensure_ascii=False, default=_enc)}\n\n"


def _enc(o):
    if hasattr(o, "model_dump"):
        return o.model_dump()
    raise TypeError(f"not serializable: {type(o)}")


@router.post("/townhall")
async def townhall(body: TownHallBody, request: Request) -> StreamingResponse:
    sim = request.app.state.simulator
    residents = request.app.state.residents
    # before/after by resident id so participant selection can rank impact.
    _result, modes = sim.run(body.policy)
    before_after = {rid: m for rid, m in modes}
    participants = select_participants(residents, before_after)

    async def gen():
        transcript_parts: list[str] = []
        async for ev in stream_townhall(participants, body.policy):
            transcript_parts.append(ev.get("delta", ""))
            yield _sse(ev)
        transcript = "".join(transcript_parts)
        grievances = await extract_grievances(transcript, participants)
        yield _sse({"grievances": [g.model_dump() for g in grievances]})
        stats = compute_sentiment(residents, before_after)
        verdict = await summarize_townhall(transcript, participants, body.policy, stats, grievances)
        yield _sse({"verdict": verdict})
        yield _sse({"done": True})

    return StreamingResponse(gen(), media_type="text/event-stream")
