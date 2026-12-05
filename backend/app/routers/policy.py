"""Policy compiler route: English -> structured Policy."""
from __future__ import annotations
from fastapi import APIRouter
from pydantic import BaseModel

from ..schemas import Policy
from ..ai.policy_compiler import compile_policy

router = APIRouter(tags=["policy"])


class CompileBody(BaseModel):
    text: str


@router.post("/compile_policy", response_model=Policy)
async def compile_policy_route(body: CompileBody) -> Policy:
    return await compile_policy(body.text)
