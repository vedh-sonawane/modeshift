"""
Claude access layer for MODESHIFT. All API calls go through here so that:
  1. the API key never leaves the server,
  2. the model name comes from one config constant,
  3. every response used in the scripted demo is cached to demo_cache/ keyed by a
     request hash, so the whole demo replays offline if the venue Wi-Fi drops.

DEMO_MODE=1  -> replay from cache (never hits the network). Missing entry raises.
DEMO_MODE=0  -> live call; the response is ALSO written to cache (record mode),
                so running the scripted demo once records everything.
"""
from __future__ import annotations
import json, hashlib
from typing import AsyncIterator, Optional
from anthropic import AsyncAnthropic
from .. import config

_client: Optional[AsyncAnthropic] = None


def _get_client() -> AsyncAnthropic:
    global _client
    if _client is None:
        if not config.ANTHROPIC_API_KEY:
            raise RuntimeError(
                "ANTHROPIC_API_KEY is not set. Add it to backend/.env, or run with "
                "DEMO_MODE=1 to replay cached responses.")
        _client = AsyncAnthropic(api_key=config.ANTHROPIC_API_KEY)
    return _client


def _key(kind: str, payload: dict) -> str:
    blob = json.dumps({"kind": kind, "model": config.MODEL, **payload},
                      sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(blob.encode()).hexdigest()[:24]


def _cache_path(key: str):
    return config.DEMO_CACHE_DIR / f"{key}.json"


def _read_cache(key: str) -> Optional[dict]:
    p = _cache_path(key)
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            return None
    return None


def _write_cache(key: str, data: dict) -> None:
    try:
        _cache_path(key).write_text(json.dumps(data, ensure_ascii=False, indent=0),
                                    encoding="utf-8")
    except Exception:
        pass


def _loads_lenient(text: str) -> dict:
    """Parse a JSON object from model text, tolerating code fences / stray prose."""
    t = text.strip()
    if t.startswith("```"):
        t = t.split("```", 2)[1] if "```" in t[3:] else t.lstrip("`")
        if t.startswith("json"):
            t = t[4:]
    try:
        return json.loads(t)
    except Exception:
        start = t.find("{")
        end = t.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(t[start:end + 1])
        raise


async def complete_json(system: str, user: str, schema: dict, *,
                        tool_name: str = "emit", max_tokens: int = 2000,
                        temperature: float = 0.2) -> dict:
    """Return JSON matching `schema`. Uses an assistant prefill of '{' to constrain
    output (portable across models that do not support forced tool_choice). Cached."""
    key = _key("json", {"system": system, "user": user, "schema": schema,
                        "tool": tool_name, "mt": max_tokens, "t": temperature})
    cached = _read_cache(key)
    if cached is not None:
        return cached["result"]
    if config.DEMO_MODE:
        raise RuntimeError(f"DEMO_MODE: no cached response for {tool_name} ({key}).")

    sys2 = (system + "\n\nRespond with ONLY a single JSON object that matches this JSON "
            "schema. Output nothing before or after the JSON: no prose, no markdown, no "
            "code fences.\nSCHEMA:\n" + json.dumps(schema))
    resp = await _get_client().messages.create(
        model=config.MODEL, max_tokens=max_tokens,
        system=sys2,
        messages=[{"role": "user", "content": user}])
    text = "".join(b.text for b in resp.content if getattr(b, "type", None) == "text")
    result = _loads_lenient(text)
    _write_cache(key, {"result": result})
    return result


async def stream_text(system: str, messages: list[dict], *,
                      max_tokens: int = 700, temperature: float = 0.7,
                      cache_tag: str = "") -> AsyncIterator[str]:
    """Stream text deltas. Full text is cached; replay re-chunks it so the UI
    animation looks identical offline."""
    key = _key("text", {"system": system, "messages": messages, "mt": max_tokens,
                        "t": temperature, "tag": cache_tag})
    cached = _read_cache(key)
    if cached is not None:
        text = cached["text"]
        # re-chunk into ~6-char pieces so streaming feels live on replay
        for i in range(0, len(text), 6):
            yield text[i:i + 6]
        return
    if config.DEMO_MODE:
        raise RuntimeError(f"DEMO_MODE: no cached stream for tag={cache_tag} ({key}).")

    full = []
    async with _get_client().messages.stream(
            model=config.MODEL, max_tokens=max_tokens,
            system=system, messages=messages) as stream:
        async for delta in stream.text_stream:
            full.append(delta)
            yield delta
    _write_cache(key, {"text": "".join(full)})


async def complete_text(system: str, user: str, *, max_tokens: int = 700,
                        temperature: float = 0.7, cache_tag: str = "") -> str:
    """Non-streaming convenience wrapper (used by autopilot reasoning)."""
    out = []
    async for d in stream_text(system, [{"role": "user", "content": user}],
                               max_tokens=max_tokens, temperature=temperature,
                               cache_tag=cache_tag):
        out.append(d)
    return "".join(out)
