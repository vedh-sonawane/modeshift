"""Resident chat route (SSE). Streams a resident's reply grounded in their data."""
from __future__ import annotations
import json
from typing import Optional
from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..schemas import Policy
from ..ai.resident_chat import stream_resident_reply

router = APIRouter(tags=["chat"])


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatBody(BaseModel):
    policy: Optional[Policy] = None
    messages: list[ChatMessage] = []


def _sse(obj: dict) -> str:
    return f"data: {json.dumps(obj, ensure_ascii=False)}\n\n"


@router.post("/chat/{res_id}")
async def chat(res_id: int, body: ChatBody, request: Request) -> StreamingResponse:
    residents = request.app.state.residents
    r = next((x for x in residents if x.id == res_id), None)
    if r is None:
        raise HTTPException(status_code=404, detail="resident not found")

    before = dict(r.base_probs) if r.base_probs else {}
    after = dict(before)
    msgs = [m.model_dump() for m in body.messages]

    async def gen():
        async for delta in stream_resident_reply(r, body.policy, before, after, msgs):
            yield _sse({"delta": delta})
        yield _sse({"done": True})

    return StreamingResponse(gen(), media_type="text/event-stream")
