"""
Precompute road-following commute routes for MODESHIFT.

Downloads Oakville's drive network once with osmnx, then computes a shortest path
along real streets from each neighbourhood-zone centroid to each destination anchor
(internal employment, or the QEW/403 exit toward Toronto/Mississauga/Burlington).
The result is a small table of polylines keyed "zone||destination" that the frontend
TripsLayer animates, so commuters flow along actual roads instead of straight lines.

Run:  py -3.12 tools/build_routes.py
Writes: data/routes_oakville.json  (falls back to smooth curved corridors if the
network download fails, so the build never blocks).
"""
from __future__ import annotations
import json
import math
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ZONES = REPO / "data" / "zones_oakville.geojson"
OUT = REPO / "data" / "routes_oakville.json"

# Destination anchors inside / at the edge of Oakville (lat, lon). External trips
# route to the QEW/403 exit in the right direction so they visibly leave town.
ANCHORS = {
    "oakville": (43.446, -79.662),      # downtown / employment core
    "mississauga": (43.515, -79.605),   # NE exit toward QEW east / Winston Churchill
    "toronto": (43.512, -79.608),       # NE exit toward QEW / 403 east
    "burlington": (43.392, -79.792),    # SW exit toward QEW west / Burloak
    "other": (43.468, -79.690),         # central
}


def _zone_centroids():
    data = json.loads(ZONES.read_text(encoding="utf-8"))
    out = {}
    for f in data.get("features", []):
        name = f.get("properties", {}).get("zone") or f.get("properties", {}).get("name")
        geom = f.get("geometry", {})
        if not name or geom.get("type") != "Polygon":
            continue
        ring = geom["coordinates"][0]
        lat = sum(p[1] for p in ring) / len(ring)
        lng = sum(p[0] for p in ring) / len(ring)
        out[name] = (lat, lng)
    return out


def _curve(a, b, bend=0.12, steps=16):
    """Smooth quadratic-bezier fallback between two (lat,lng) points, bent sideways
    so trips arc naturally instead of drawing a dead-straight line."""
    (alat, alng), (blat, blng) = a, b
    mlat, mlng = (alat + blat) / 2, (alng + blng) / 2
    dx, dy = blng - alng, blat - alat
    clat, clng = mlat - dx * bend, mlng + dy * bend
    pts = []
    for i in range(steps + 1):
        t = i / steps
        lat = (1 - t) ** 2 * alat + 2 * (1 - t) * t * clat + t * t * blat
        lng = (1 - t) ** 2 * alng + 2 * (1 - t) * t * clng + t * t * blng
        pts.append([round(lng, 6), round(lat, 6)])
    return pts


def build_with_osmnx(centroids):
    import osmnx as ox
    import networkx as nx
    print("[routes] downloading Oakville drive network (osmnx)...", flush=True)
    G = ox.graph_from_place("Oakville, Ontario, Canada", network_type="drive")
    print(f"[routes] graph: {len(G.nodes)} nodes, {len(G.edges)} edges", flush=True)
    routes = {}
    anchor_nodes = {d: ox.distance.nearest_nodes(G, X=ll[1], Y=ll[0]) for d, ll in ANCHORS.items()}
    for zname, (clat, clng) in centroids.items():
        onode = ox.distance.nearest_nodes(G, X=clng, Y=clat)
        for dest, dnode in anchor_nodes.items():
            try:
                path = nx.shortest_path(G, onode, dnode, weight="length")
                poly = [[round(G.nodes[n]["x"], 6), round(G.nodes[n]["y"], 6)] for n in path]
                if len(poly) < 2:
                    poly = _curve((clat, clng), ANCHORS[dest])
            except Exception:
                poly = _curve((clat, clng), ANCHORS[dest])
            # simplify to <= 40 points
            if len(poly) > 40:
                step = len(poly) / 40
                poly = [poly[int(i * step)] for i in range(40)] + [poly[-1]]
            routes[f"{zname}||{dest}"] = poly
    return routes


def build_fallback(centroids):
    print("[routes] osmnx unavailable; using smooth curved corridors", flush=True)
    routes = {}
    for zname, c in centroids.items():
        for dest, a in ANCHORS.items():
            routes[f"{zname}||{dest}"] = _curve(c, a)
    return routes


def main():
    centroids = _zone_centroids()
    try:
        routes = build_with_osmnx(centroids)
    except Exception as e:
        print(f"[routes] osmnx failed ({e}); falling back", flush=True)
        routes = build_fallback(centroids)
    OUT.write_text(json.dumps({"_method": "osmnx drive-network shortest paths (or curved fallback)",
                               "routes": routes}, separators=(",", ":")))
    print(f"[routes] wrote {len(routes)} routes to {OUT.name} "
          f"({OUT.stat().st_size // 1024} KB)", flush=True)


if __name__ == "__main__":
    main()
