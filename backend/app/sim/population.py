"""
Synthetic population builder for MODESHIFT.

STUB IMPLEMENTATION - generates a deterministic (seed-based) synthetic population
of `n` residents whose fields are plausible and type-correct per schemas.Resident.
NO real personal data: everything is sampled from distributions.

The real sim agent replaces the body but MUST keep this signature:

    build_population(bundle, n: int, seed: int) -> list[Resident]
"""
from __future__ import annotations
import random

from ..schemas import Resident, IncomeBand

# Oakville bounding box (approx) for home/work point sampling in the stub.
_LAT_MIN, _LAT_MAX = 43.38, 43.50
_LON_MIN, _LON_MAX = -79.75, -79.62

_WORK_PLACES = ["oakville", "mississauga", "toronto", "burlington", "other"]
_WORK_WEIGHTS = [0.47, 0.18, 0.22, 0.08, 0.05]   # approx from census commute destination
_INCOME_BANDS = [IncomeBand.LOW, IncomeBand.MID, IncomeBand.HIGH, IncomeBand.VHIGH]
_INCOME_WEIGHTS = [0.12, 0.20, 0.20, 0.48]       # Oakville skews high-income
_INCOME_SCALE = {IncomeBand.LOW: 0.6, IncomeBand.MID: 1.0,
                 IncomeBand.HIGH: 1.5, IncomeBand.VHIGH: 2.4}
_DEPART = ["am_peak", "midday", "pm"]


def _zone_names(bundle) -> list[str]:
    feats = (bundle.zones or {}).get("features", []) if isinstance(bundle.zones, dict) else []
    names = [f.get("properties", {}).get("zone") for f in feats
             if f.get("properties", {}).get("zone")]
    return names or ["Oakville"]


def build_population(bundle, n: int, seed: int) -> list[Resident]:
    """Return `n` deterministic synthetic residents. Replaced later with
    census-weighted zone sampling + real network distances."""
    rng = random.Random(seed)
    zones = _zone_names(bundle)
    residents: list[Resident] = []
    for i in range(n):
        band = rng.choices(_INCOME_BANDS, weights=_INCOME_WEIGHTS)[0]
        work_place = rng.choices(_WORK_PLACES, weights=_WORK_WEIGHTS)[0]
        home = (rng.uniform(_LAT_MIN, _LAT_MAX), rng.uniform(_LON_MIN, _LON_MAX))
        work = (rng.uniform(_LAT_MIN, _LAT_MAX), rng.uniform(_LON_MIN, _LON_MAX))
        # crude distance proxy (stub); real version uses network distance.
        dist = round(rng.uniform(2.0, 28.0), 2)
        residents.append(Resident(
            id=i,
            home_zone=rng.choice(zones),
            home=home,
            work_place=work_place,
            work=work,
            distance_km=dist,
            income_band=band,
            income_scale=_INCOME_SCALE[band],
            has_car=rng.random() < 0.9,
            depart_window=rng.choices(_DEPART, weights=[0.6, 0.2, 0.2])[0],
            nearest_stop_walk_min=round(rng.uniform(2.0, 18.0), 1),
            nearest_go_walk_min=round(rng.uniform(5.0, 40.0), 1),
        ))
    return residents
