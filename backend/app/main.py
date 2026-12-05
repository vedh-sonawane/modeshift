"""
MODESHIFT FastAPI application.

Builds the data bundle, synthetic population, and calibrated simulator once at
startup and reuses them. Exposes /api/bootstrap (everything the map + HUD need on
load) plus the feature routers, and serves the AI-painted assets at /assets.
"""
from __future__ import annotations
import json
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config
from .schemas import MODE_COLORS
from .data_loaders.loaders import load_all
from .sim.population import build_population
from .sim.engine import Simulator
from .routers import sim as sim_router
from .routers import policy as policy_router
from .routers import chat as chat_router
from .routers import townhall as townhall_router
from .routers import autopilot as autopilot_router
from .routers import comfy as comfy_router


def _curated_sources() -> list[dict]:
    """Evidence panel entries. Real datasets with their public sources + licenses."""
    return [
        {"name": "Oakville Transit GTFS", "kind": "transit",
         "url": "https://www.oakville.ca/town-hall/open-data/",
         "license": "Town of Oakville Open Data"},
        {"name": "StatCan 2021 Census Profile (Oakville CSD 3524001)", "kind": "census",
         "url": "https://www12.statcan.gc.ca/census-recensement/2021/dp-pd/prof/",
         "license": "Statistics Canada Open Licence"},
        {"name": "GO Transit / Metrolinx stations", "kind": "transit",
         "url": "https://www.gotransit.com/", "license": "Metrolinx public"},
        {"name": "Neighbourhood zones (approximate)", "kind": "geometry",
         "url": "https://www.openstreetmap.org/", "license": "ODbL (approximate shapes)"},
        {"name": "Emission factors (estimate)", "kind": "emissions",
         "url": "https://natural-resources.canada.ca/energy-efficiency/transportation",
         "license": "NRCan / ECCC derived estimate"},
        {"name": "CARTO Dark Matter basemap", "kind": "basemap",
         "url": "https://carto.com/basemaps/", "license": "CARTO (free, attribution)"},
    ]


def _load_manifest() -> dict:
    path = config.ASSETS_DIR / "manifest.json"
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    bundle = load_all()
    residents = build_population(bundle, config.N_RESIDENTS, config.RANDOM_SEED)
    simulator = Simulator(bundle, residents)
    calibration = simulator.calibrate()
    baseline, base_modes = simulator.run(None)
    app.state.bundle = bundle
    app.state.residents = residents
    app.state.simulator = simulator
    app.state.calibration = calibration
    app.state.baseline = baseline
    app.state.base_modes = dict(base_modes)
    yield


app = FastAPI(title="MODESHIFT", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"], allow_headers=["*"],
)

app.include_router(sim_router.router, prefix="/api")
app.include_router(policy_router.router, prefix="/api")
app.include_router(chat_router.router, prefix="/api")
app.include_router(townhall_router.router, prefix="/api")
app.include_router(autopilot_router.router, prefix="/api")
app.include_router(comfy_router.router, prefix="/api")


@app.get("/api/bootstrap")
async def bootstrap() -> dict:
    """Everything the map + HUD need on first paint."""
    bundle = app.state.bundle
    residents = app.state.residents
    base_modes = app.state.base_modes

    # Compact particle records; API emits [lng, lat] for deck.gl.
    particles = []
    for r in residents:
        mode = base_modes.get(r.id, r.base_mode or "car")
        particles.append({
            "id": r.id,
            "home": [r.home[1], r.home[0]],
            "work": [r.work[1], r.work[0]],
            "mode": mode,
            "route": f"{r.home_zone}||{r.work_place}",
        })

    go = [{"name": s.get("name"), "lng": s.get("lng"), "lat": s.get("lat")}
          for s in bundle.go_stations]

    return {
        "zones": bundle.zones,
        "routes": bundle.routes,
        "routePaths": bundle.routes_od,
        "goStations": go,
        "residents": particles,
        "baseline": app.state.baseline.model_dump(),
        "calibration": [c.model_dump() for c in app.state.calibration],
        "palette": MODE_COLORS,
        "sources": _curated_sources(),
        "assets": _load_manifest(),
        "cesiumToken": config.CESIUM_ION_TOKEN,
        "warnings": bundle.warnings,
    }


@app.get("/api/health")
async def health() -> dict:
    return {"ok": True, "residents": len(app.state.residents),
            "has_key": config.HAS_KEY, "demo_mode": config.DEMO_MODE}


@app.get("/api/tiles-token")
async def tiles_token() -> dict:
    """Resolve Google Photorealistic 3D Tiles (Cesium ion asset 2275207) server-side and
    hand the client the ready Google root.json URL + attributions. Our ion token stays on
    the server. enabled=false -> frontend uses the MapLibre OSM fallback."""
    tok = config.CESIUM_ION_TOKEN
    if not tok:
        return {"enabled": False}
    try:
        import httpx
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(
                f"https://api.cesium.com/v1/assets/2275207/endpoint?access_token={tok}")
            r.raise_for_status()
            d = r.json()
        url = (d.get("options") or {}).get("url") or d.get("url") or ""
        attrib = []
        for a in d.get("attributions", []):
            attrib.append(a.get("html") or a.get("text") or "")
        return {"enabled": bool(url), "url": url, "attributions": attrib}
    except Exception as e:  # pragma: no cover
        return {"enabled": False, "error": str(e)[:120]}


# Serve the AI-painted assets (and manifest) at /assets.
config.ASSETS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/assets", StaticFiles(directory=str(config.ASSETS_DIR)), name="assets")

# In production, serve the built frontend from the same origin so /api and /assets need no proxy
# or CORS. This mount is last, so the /api routes and /assets above always take precedence. The
# bundle lives under /static (vite build.assetsDir), which never collides with /assets.
FRONTEND_DIST = config.REPO_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
