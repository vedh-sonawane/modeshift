"""
Synthetic population builder for MODESHIFT (CLAUDE.md 5).

Builds N deterministic synthetic residents from public census distributions. No
real personal data: home points are sampled inside neighbourhood polygons weighted
by zone population, work destinations are drawn from the census commuting-destination
mix, income bands from the census income distribution, and access times are computed
against the real GTFS stops and GO stations.
"""
from __future__ import annotations
import math
import numpy as np

from ..schemas import Resident, IncomeBand

_BANDS = [IncomeBand.LOW, IncomeBand.MID, IncomeBand.HIGH, IncomeBand.VHIGH]
_INCOME_SCALE = {IncomeBand.LOW: 0.6, IncomeBand.MID: 1.0,
                 IncomeBand.HIGH: 1.5, IncomeBand.VHIGH: 2.4}
_CAR_PROB = {IncomeBand.LOW: 0.70, IncomeBand.MID: 0.88,
             IncomeBand.HIGH: 0.95, IncomeBand.VHIGH: 0.98}

# Representative external job anchors (lat, lon). Straight-line from home; a road
# circuity factor is applied to get network distance.
_WORK_ANCHORS = {
    "oakville": None,  # sampled from a zone centroid below
    "mississauga": (43.589, -79.644),
    "toronto": (43.651, -79.383),
    "burlington": (43.325, -79.799),
    "other": (43.47, -79.70),
}
# GO is a realistic option for commuters heading east toward Mississauga / Toronto.
_GO_EAST = {"mississauga", "toronto"}
_CIRCUITY = 1.3


def _haversine(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlam = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dlam / 2) ** 2
    return 2 * r * np.arcsin(np.sqrt(a))


def _zone_table(bundle):
    feats = (bundle.zones or {}).get("features", []) if isinstance(bundle.zones, dict) else []
    zones = []
    for f in feats:
        props = f.get("properties", {})
        name = props.get("zone") or props.get("name")
        geom = f.get("geometry", {})
        if not name or geom.get("type") != "Polygon":
            continue
        ring = geom["coordinates"][0]  # [[lng,lat], ...]
        lngs = [p[0] for p in ring]
        lats = [p[1] for p in ring]
        zones.append({
            "name": name,
            "pop": float(props.get("population", 10000)),
            "ring": ring,
            "bbox": (min(lngs), min(lats), max(lngs), max(lats)),
            "centroid": (sum(lats) / len(lats), sum(lngs) / len(lngs)),
        })
    return zones


def _point_in_ring(lng, lat, ring) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lng < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def _sample_in_zone(rng, zone):
    w, s, e, n = zone["bbox"]
    for _ in range(40):
        lng = rng.uniform(w, e)
        lat = rng.uniform(s, n)
        if _point_in_ring(lng, lat, zone["ring"]):
            return (lat, lng)
    return (zone["centroid"][0], zone["centroid"][1])


def _dest_weights(bundle):
    """Shares of commuters by destination from the census (fallback to a sane mix)."""
    cd = (bundle.census or {}).get("commute_destination_counts", {})
    # Keys vary; map loosely by substring. Fall back to literature-style split.
    default = {"oakville": 0.47, "mississauga": 0.18, "toronto": 0.22,
               "burlington": 0.08, "other": 0.05}
    if not isinstance(cd, dict) or not cd:
        return default
    total = sum(v for v in cd.values() if isinstance(v, (int, float)))
    if total <= 0:
        return default
    buckets = {k: 0.0 for k in default}
    for k, v in cd.items():
        if not isinstance(v, (int, float)):
            continue
        kl = str(k).lower()
        if "same" in kl or "within" in kl or "subdivision" in kl or "oakville" in kl:
            buckets["oakville"] += v
        elif "toronto" in kl:
            buckets["toronto"] += v
        elif "mississauga" in kl or "peel" in kl:
            buckets["mississauga"] += v
        elif "burlington" in kl or "halton" in kl or "hamilton" in kl:
            buckets["burlington"] += v
        else:
            buckets["other"] += v
    tot = sum(buckets.values()) or 1.0
    out = {k: v / tot for k, v in buckets.items()}
    # if the mapping collapsed everything into one bucket, use the default
    return out if max(out.values()) < 0.95 else default


def _income_weights(bundle):
    inc = (bundle.census or {}).get("household_income_2020_counts", {})
    default = [0.12, 0.20, 0.20, 0.48]  # Oakville skews high income
    if not isinstance(inc, dict) or not inc:
        return default
    low = mid = high = vhigh = 0.0
    for k, v in inc.items():
        if not isinstance(v, (int, float)):
            continue
        kl = str(k).lower()
        amt = sum(int(s) for s in "".join(c if c.isdigit() else " " for c in kl).split()) or 0
        if "under" in kl or amt and amt < 50000:
            low += v
        elif amt and amt < 100000:
            mid += v
        elif amt and amt < 150000:
            high += v
        else:
            vhigh += v
    tot = low + mid + high + vhigh
    if tot <= 0:
        return default
    return [low / tot, mid / tot, high / tot, vhigh / tot]


def build_population(bundle, n: int, seed: int) -> list[Resident]:
    rng = np.random.default_rng(seed)
    zones = _zone_table(bundle)
    if not zones:
        zones = [{"name": "Oakville", "pop": 1.0, "ring": None,
                  "bbox": (-79.75, 43.38, -79.62, 43.50), "centroid": (43.46, -79.69)}]
    zpop = np.array([z["pop"] for z in zones], dtype=float)
    zprob = zpop / zpop.sum()

    dests = _dest_weights(bundle)
    dnames = list(dests.keys())
    dprob = np.array([dests[k] for k in dnames])
    dprob = dprob / dprob.sum()

    iw = _income_weights(bundle)

    stops = bundle.stops or []
    stop_lat = np.array([s.get("lat", s.get("stop_lat", 0.0)) for s in stops], dtype=float) if stops else None
    stop_lon = np.array([s.get("lon", s.get("stop_lon", 0.0)) for s in stops], dtype=float) if stops else None
    gos = bundle.go_stations or []
    go_lat = np.array([g.get("lat", 0.0) for g in gos], dtype=float) if gos else None
    go_lon = np.array([g.get("lng", 0.0) for g in gos], dtype=float) if gos else None

    residents: list[Resident] = []
    zone_idx = rng.choice(len(zones), size=n, p=zprob)
    dest_idx = rng.choice(len(dnames), size=n, p=dprob)
    band_idx = rng.choice(4, size=n, p=iw)

    for i in range(n):
        z = zones[zone_idx[i]]
        home = _sample_in_zone(rng, z) if z["ring"] else (
            rng.uniform(z["bbox"][1], z["bbox"][3]), rng.uniform(z["bbox"][0], z["bbox"][2]))
        dest = dnames[dest_idx[i]]
        if dest == "oakville":
            wz = zones[rng.choice(len(zones), p=zprob)]
            work = _sample_in_zone(rng, wz) if wz["ring"] else wz["centroid"]
        else:
            work = _WORK_ANCHORS[dest]
        dist = float(_haversine(home[0], home[1], work[0], work[1])) * _CIRCUITY
        dist = max(dist, 0.6)

        if stop_lat is not None and len(stop_lat):
            dstop = _haversine(home[0], home[1], stop_lat, stop_lon)
            stop_walk = float(np.min(dstop)) / 4.8 * 60.0
        else:
            stop_walk = 10.0
        stop_walk = min(stop_walk, 25.0)
        if go_lat is not None and len(go_lat):
            dgo = _haversine(home[0], home[1], go_lat, go_lon)
            go_walk = float(np.min(dgo)) / 20.0 * 60.0  # assume drive/bus access at 20 km/h
        else:
            go_walk = 20.0
        go_walk = min(go_walk, 45.0)

        band = _BANDS[band_idx[i]]
        residents.append(Resident(
            id=i,
            home_zone=z["name"],
            home=(round(home[0], 6), round(home[1], 6)),
            work_place=dest,
            work=(round(work[0], 6), round(work[1], 6)),
            distance_km=round(dist, 2),
            income_band=band,
            income_scale=_INCOME_SCALE[band],
            has_car=bool(rng.random() < _CAR_PROB[band]),
            depart_window=str(rng.choice(["am_peak", "midday", "pm"], p=[0.62, 0.16, 0.22])),
            nearest_stop_walk_min=round(stop_walk, 1),
            nearest_go_walk_min=round(go_walk, 1),
        ))
    return residents
