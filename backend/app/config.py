"""Central configuration. One place for the model name, paths, and feature flags."""
from __future__ import annotations
import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = BACKEND_DIR.parent
load_dotenv(BACKEND_DIR / ".env")

# ---- Claude ----------------------------------------------------------------
# Single source of truth for the model (see CLAUDE.md §3). Override via env.
MODEL = os.getenv("MODESHIFT_MODEL", "claude-sonnet-5-5")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")

# ---- Demo cache ------------------------------------------------------------
# DEMO_MODE=1 replays saved Claude responses from demo_cache/ keyed by request
# hash so the scripted demo survives a Wi-Fi drop. Record mode (0) saves them.
DEMO_MODE = os.getenv("DEMO_MODE", "0") == "1"
DEMO_CACHE_DIR = REPO_DIR / "demo_cache"
DEMO_CACHE_DIR.mkdir(exist_ok=True)

# ---- Data ------------------------------------------------------------------
DATA_DIR = REPO_DIR / "data"
ASSETS_DIR = REPO_DIR / "assets" / "generated"

# ---- ComfyUI (Intel Arc GPU painting pipeline) -----------------------------
COMFY_URL = os.getenv("COMFY_URL", "http://127.0.0.1:8188")

# ---- Simulation ------------------------------------------------------------
N_RESIDENTS = int(os.getenv("MODESHIFT_N_RESIDENTS", "4000"))
RANDOM_SEED = 42  # synthetic population is deterministic for reproducible demos

HAS_KEY = bool(ANTHROPIC_API_KEY)

# ---- Cesium ion (optional): Google Photorealistic 3D Tiles basemap ---------
# Browser-side token used by deck.gl in the client. backend/.env is gitignored.
CESIUM_ION_TOKEN = os.getenv("CESIUM_ION_TOKEN", "")
