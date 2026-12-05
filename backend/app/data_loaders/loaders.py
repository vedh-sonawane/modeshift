"""
Data loading layer for MODESHIFT.

STUB IMPLEMENTATION - returns a fully-formed DataBundle from the real files in
`data/` if present, otherwise degrades gracefully with a small built-in placeholder
and records what was missing in `bundle.warnings` (NEVER fabricate silently).

The real data agent replaces the body of each `_load_*` helper if needed, but the
`DataBundle` dataclass and `load_all()` signature below are the fixed contract.
"""
from __future__ import annotations
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .. import config

# ---------------------------------------------------------------------------
# DataBundle: the single typed container every downstream module consumes.
# Geometry convention:
#   - zones:        GeoJSON FeatureCollection dict (coords [lng, lat])
#   - routes:       [{id, name, color, path:[[lng,lat], ...]}]   (path is lng/lat for deck.gl)
#   - stops:        [{stop_id, name, lat, lon}]                  (lat/lon, for access distances)
#   - go_stations:  [{name, lng, lat, lines:[...]}]              (lng/lat for the API/map)
#   - census:       dict (raw StatCan profile JSON, as produced by the data agent)
#   - emissions:    dict (emission_factors.json contents)
#   - headways:     {route_id: peak_headway_min | None}
# ---------------------------------------------------------------------------
@dataclass
class DataBundle:
    zones: dict[str, Any] = field(default_factory=dict)          # GeoJSON FeatureCollection
    routes: list[dict[str, Any]] = field(default_factory=list)   # {id,name,color,path:[[lng,lat]]}
    stops: list[dict[str, Any]] = field(default_factory=list)    # {stop_id,name,lat,lon}
    go_stations: list[dict[str, Any]] = field(default_factory=list)  # {name,lng,lat,lines}
    census: dict[str, Any] = field(default_factory=dict)
    emissions: dict[str, Any] = field(default_factory=dict)
    headways: dict[str, Any] = field(default_factory=dict)       # route_id -> peak headway min
    routes_od: dict[str, Any] = field(default_factory=dict)      # "zone||dest" -> road polyline [[lng,lat]]
    warnings: list[str] = field(default_factory=list)            # graceful-degradation notes


# ---- Mode palette for drawing routes (from the shared schema) --------------
_ROUTE_COLOR = "#3CDCF0"   # local bus = cyan (MODE_COLORS["bus"])
_GO_COLOR = "#A878FF"      # GO regional = violet


def _read_json(path: Path, warnings: list[str], label: str) -> Any | None:
    if not path.exists():
        warnings.append(f"{label}: file not found at {path} (using placeholder/approximate).")
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:  # pragma: no cover - defensive
        warnings.append(f"{label}: failed to parse {path} ({e}).")
        return None


def _load_gtfs(bundle: DataBundle) -> None:
    """Parse the Oakville Transit GTFS export into routes (path=[[lng,lat]]) + stops + headways."""
    raw = _read_json(config.DATA_DIR / "gtfs_oakville.json", bundle.warnings, "GTFS")
    if not raw:
        return
    bundle.headways = raw.get("headways_peak_min", {}) or {}
    shapes = raw.get("shapes", {}) or {}
    routes_out: list[dict[str, Any]] = []
    for r in raw.get("routes", []):
        rid = r.get("route_id")
        name = r.get("long_name") or r.get("short_name") or rid
        # shapes are stored [lat, lon]; deck.gl / the API want [lng, lat].
        shp = shapes.get(rid) or []
        path = [[pt[1], pt[0]] for pt in shp if isinstance(pt, (list, tuple)) and len(pt) >= 2]
        routes_out.append({"id": rid, "name": name, "color": _ROUTE_COLOR, "path": path})
    bundle.routes = routes_out
    bundle.stops = raw.get("stops", []) or []


def _load_go(bundle: DataBundle) -> None:
    raw = _read_json(config.DATA_DIR / "go_stations.json", bundle.warnings, "GO stations")
    if not raw:
        return
    out: list[dict[str, Any]] = []
    for s in raw:
        if not isinstance(s, dict) or "_meta" in s:
            continue
        out.append({
            "name": s.get("name"),
            "lng": s.get("lon"),
            "lat": s.get("lat"),
            "lines": s.get("lines", []),
        })
    bundle.go_stations = out


def _load_zones(bundle: DataBundle) -> None:
    raw = _read_json(config.DATA_DIR / "zones_oakville.geojson", bundle.warnings, "Zones")
    if raw:
        bundle.zones = raw
        return
    # Placeholder: a couple of approximate neighbourhood rectangles so the map/sim
    # still runs. Clearly marked approximate in warnings above.
    bundle.zones = {
        "type": "FeatureCollection",
        "features": [
            _approx_zone("Glen Abbey", -79.72, -79.68, 43.40, 43.44, 18000),
            _approx_zone("Old Oakville", -79.68, -79.65, 43.43, 43.47, 15000),
            _approx_zone("River Oaks", -79.71, -79.67, 43.44, 43.48, 22000),
            _approx_zone("Bronte", -79.74, -79.70, 43.38, 43.42, 14000),
            _approx_zone("Iroquois Ridge", -79.67, -79.63, 43.46, 43.50, 20000),
            _approx_zone("Uptown Core", -79.71, -79.68, 43.46, 43.49, 17000),
        ],
    }


def _approx_zone(name: str, w: float, e: float, s: float, n: float, pop: int) -> dict:
    return {
        "type": "Feature",
        "properties": {"zone": name, "population": pop, "approximate": True},
        "geometry": {
            "type": "Polygon",
            "coordinates": [[[w, s], [e, s], [e, n], [w, n], [w, s]]],
        },
    }


def _load_census(bundle: DataBundle) -> None:
    raw = _read_json(config.DATA_DIR / "census_oakville.json", bundle.warnings, "Census")
    bundle.census = raw or {}


def _load_emissions(bundle: DataBundle) -> None:
    # Emission factors ship inside the backend package (backend/app/data/).
    path = config.BACKEND_DIR / "app" / "data" / "emission_factors.json"
    raw = _read_json(path, bundle.warnings, "Emission factors")
    bundle.emissions = raw or {"factors_kg_per_pkm": {
        "car": 0.185, "bus": 0.075, "go": 0.045, "bike": 0.0, "walk": 0.0},
        "is_estimate": True}


def _load_routes(bundle: DataBundle) -> None:
    """Road-following commute polylines keyed "zone||dest" (osmnx precompute)."""
    raw = _read_json(config.DATA_DIR / "routes_oakville.json", bundle.warnings, "Road routes")
    bundle.routes_od = (raw or {}).get("routes", {}) if isinstance(raw, dict) else {}


def load_all() -> DataBundle:
    """Load every dataset into a typed DataBundle. Degrades gracefully; records
    anything missing/approximate in `bundle.warnings` instead of fabricating data."""
    bundle = DataBundle()
    _load_gtfs(bundle)
    _load_go(bundle)
    _load_zones(bundle)
    _load_census(bundle)
    _load_emissions(bundle)
    _load_routes(bundle)
    return bundle
