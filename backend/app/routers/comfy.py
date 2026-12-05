"""ComfyUI proxy routes: queue a live Arc GPU paint job and poll its status."""
from __future__ import annotations
from fastapi import APIRouter
from pydantic import BaseModel

from ..comfy import client

router = APIRouter(tags=["comfy"])


class PaintBody(BaseModel):
    prompt: str
    kind: str = "concept"


@router.post("/comfy/paint")
async def paint(body: PaintBody) -> dict:
    return await client.paint(body.prompt, body.kind)


@router.get("/comfy/status/{job_id}")
async def status(job_id: str) -> dict:
    return await client.status(job_id)
