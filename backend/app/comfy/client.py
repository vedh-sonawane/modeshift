"""
ComfyUI proxy client for MODESHIFT (live Arc GPU painting - optional wow feature).

STUB IMPLEMENTATION - mirrors the HTTP contract so the comfy router runs. It builds
the same FLUX-schnell GGUF graph as tools/comfy/paint.py and talks to COMFY_URL,
but degrades gracefully (status "error") if ComfyUI is not reachable, so the demo
never hangs.

Public API (used by routers/comfy.py):
    async def paint(prompt: str, kind: str) -> dict          # -> {"job_id": ...}
    async def status(job_id: str) -> dict                    # -> {"status": ..., "file"?: ...}
"""
from __future__ import annotations
import json
import uuid
from typing import Any

import httpx

from .. import config

# Model files - kept in sync with tools/comfy/paint.py.
_UNET = "flux1-schnell-Q5_K_S.gguf"
_T5 = "t5-v1_1-xxl-encoder-Q5_K_M.gguf"
_CLIP_L = "clip_l.safetensors"
_VAE = "ae.safetensors"

_STYLE = ("cinematic, dark near-black background, volumetric haze, fine film grain, "
          "luxury data-product aesthetic, no text, no watermark, no logo")

# job_id -> {"prompt_id": str, "file": str | None, "status": str}
_JOBS: dict[str, dict[str, Any]] = {}


def _graph(prompt: str, w: int, h: int, seed: int, prefix: str) -> dict:
    return {
        "1": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": _UNET}},
        "2": {"class_type": "DualCLIPLoaderGGUF",
              "inputs": {"clip_name1": _T5, "clip_name2": _CLIP_L, "type": "flux"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": _VAE}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "6": {"class_type": "EmptyLatentImage",
              "inputs": {"width": w, "height": h, "batch_size": 1}},
        "7": {"class_type": "KSampler",
              "inputs": {"seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler",
                         "scheduler": "simple", "denoise": 1.0,
                         "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0],
                         "latent_image": ["6", 0]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SaveImage",
              "inputs": {"filename_prefix": prefix, "images": ["8", 0]}},
    }


async def paint(prompt: str, kind: str) -> dict:
    """Queue a paint job on ComfyUI. Returns {"job_id": ...}. Degrades to an
    error-status job if ComfyUI is unreachable (never raises to the caller)."""
    job_id = uuid.uuid4().hex[:12]
    full_prompt = f"{prompt}, {_STYLE}"
    seed = (abs(hash(job_id)) % 1_000_000) + 10_000
    graph = _graph(full_prompt, 1024, 1024, seed, f"ms_live_{kind}")
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(f"{config.COMFY_URL}/prompt",
                                     content=json.dumps({"prompt": graph,
                                                         "client_id": job_id}).encode(),
                                     headers={"Content-Type": "application/json"})
            resp.raise_for_status()
            pid = resp.json().get("prompt_id")
        _JOBS[job_id] = {"prompt_id": pid, "file": None, "status": "pending"}
    except Exception as e:
        _JOBS[job_id] = {"prompt_id": None, "file": None, "status": "error", "error": str(e)}
    return {"job_id": job_id}


async def status(job_id: str) -> dict:
    """Poll a paint job. Returns {"status": "pending|done|error", "file"?: ...}."""
    job = _JOBS.get(job_id)
    if job is None:
        return {"status": "error", "error": "unknown job_id"}
    if job["status"] in ("done", "error"):
        return {k: v for k, v in job.items() if k in ("status", "file", "error")}

    pid = job.get("prompt_id")
    if not pid:
        job["status"] = "error"
        return {"status": "error", "error": "no prompt_id"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{config.COMFY_URL}/history/{pid}")
            resp.raise_for_status()
            hist = resp.json()
        entry = hist.get(pid)
        if entry:
            imgs = entry.get("outputs", {}).get("9", {}).get("images", [])
            if imgs:
                job["file"] = imgs[0]["filename"]
                job["status"] = "done"
            elif entry.get("status", {}).get("status_str") == "error":
                job["status"] = "error"
    except Exception as e:
        job["status"] = "error"
        job["error"] = str(e)
    return {k: v for k, v in job.items() if k in ("status", "file", "error")}
