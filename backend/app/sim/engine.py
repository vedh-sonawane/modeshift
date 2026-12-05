"""
Mode-choice simulation engine for MODESHIFT (CLAUDE.md 5).

A vectorized multinomial logit over car, bus, GO rail, bike and walk. Level of
service (in-vehicle time, wait, access, cost scaled by income) is computed per
resident; alternative-specific constants are calibrated to the 2021 Census mode
shares. Policy levers modify the level-of-service arrays and the whole town is
re-solved, giving mode shares, annual CO2, per-zone CO2, equity by income band,
and a cost estimate. A full run is vectorized to stay well under 300 ms.

Behavioural coefficients are literature-style assumptions (per minute / per dollar),
documented inline. They are plausible, not estimated from Oakville-specific survey
data, so policy results are directional estimates and are labelled as such.
"""
from __future__ import annotations
import math
import numpy as np

from ..schemas import (
    Policy, SimResult, ZoneResult, EquityRow, CalibrationRow, IncomeBand,
)

MODES = ["car", "bus", "go", "bike", "walk"]
_GO_EAST = {"mississauga", "toronto"}

# Behavioural coefficients (assumptions, documented).
B_IVT = -0.035     # per minute in-vehicle
B_WAIT = -0.055    # per minute waiting (valued worse than in-vehicle)
B_ACC = -0.045     # per minute walking/access
# Cost coefficient set so value of time = B_IVT/B_COST ~ $21/hr (mid income), within the
# standard commuter VOT range. Lower magnitude than a naive fit => realistic (not hyper-elastic)
# response to parking/congestion charges. See research/model-realism.md.
B_COST = -0.13     # per dollar (per one-way trip), divided by income scale

# Baseline level-of-service assumptions.
CAR_SPEED, BUS_SPEED, GO_SPEED, BIKE_SPEED, WALK_SPEED = 38.0, 22.0, 55.0, 15.0, 4.8  # km/h
CAR_OP_PER_KM = 0.18       # $/km operating (fuel + wear)
BUS_FARE, GO_FARE = 2.75, 6.5
BUS_TRANSFER_MIN = 6.0
BIKE_MAX_KM, WALK_MAX_KM = 22.0, 3.2
WORKDAYS, TRIPS = 230, 2

_NEG = -1e9  # utility for an unavailable mode


class Simulator:
    def __init__(self, bundle, residents):
        self.bundle = bundle
        self.residents = residents
        self.n = len(residents)
        self._factors = (bundle.emissions or {}).get("factors_kg_per_pkm", {
            "car": 0.185, "bus": 0.075, "go": 0.045, "bike": 0.0, "walk": 0.0})

        self.dist = np.array([r.distance_km for r in residents])
        self.income_scale = np.array([r.income_scale for r in residents])
        self.has_car = np.array([r.has_car for r in residents])
        self.ext_east = np.array([r.work_place in _GO_EAST for r in residents])
        self.workplace = np.array([r.work_place for r in residents])
        self.stop_walk = np.array([r.nearest_stop_walk_min for r in residents])
        self.go_walk = np.array([r.nearest_go_walk_min for r in residents])
        self.zone = np.array([r.home_zone for r in residents])
        self.band = np.array([getattr(r.income_band, "value", str(r.income_band)) for r in residents])

        # peak bus wait from the real median GTFS headway (fallback 15 min)
        hw = [v for v in (bundle.headways or {}).values() if isinstance(v, (int, float)) and v > 0]
        self.bus_headway = float(np.median(hw)) if hw else 15.0
        self.go_headway = 30.0

        # Scale the 4,000-resident sample up to Oakville's real commuter base so the
        # headline CO2 reflects the town, not the sample. 54,320 = StatCan 2021 main-mode
        # commuters for Oakville CSD (3524001).
        self.commuter_total = 54_320.0
        self.scale = self.commuter_total / max(self.n, 1)

        # One fixed uniform draw per resident. Modes are assigned by inverse-CDF of
        # each resident's choice probabilities against this draw (a deterministic Monte
        # Carlo realization of the logit), so a policy that shifts shares by a few
        # percent visibly flips a few percent of individuals, not just a handful.
        self._u_draw = np.random.default_rng(777).random(self.n)

        self.asc = {m: 0.0 for m in MODES}
        self._baseline = None  # cached (SimResult, modes)
        self._base_logsum = None
        self._base_zone_co2 = None
        self._calibrated = False

    # ---- level of service --------------------------------------------------
    def _los(self, policy: Policy | None):
        """Return (ivt, wait, acc, cost, avail) arrays, each shape (n, 5), after
        applying the policy levers. Each column is a mode in MODES order."""
        n = self.n
        dist = self.dist
        ivt = np.zeros((n, 5)); wait = np.zeros((n, 5))
        acc = np.zeros((n, 5)); cost = np.zeros((n, 5))
        avail = np.ones((n, 5), dtype=bool)

        bus_headway, go_headway = self.bus_headway, self.go_headway
        car_parking = np.zeros(n)
        bus_fare = np.full(n, BUS_FARE)
        go_fare = np.full(n, GO_FARE)
        bike_bonus_min = np.zeros(n)     # negative minutes = more attractive cycling
        bike_max = np.full(n, BIKE_MAX_KM)
        stop_walk = self.stop_walk.copy()
        go_walk = self.go_walk.copy()
        walk_bonus_min = np.zeros(n)
        walk_max = np.full(n, WALK_MAX_KM)
        car_emis_mult = 1.0
        remote_factor = 1.0

        for lev in (policy.levers if policy else []):
            t = lev.type
            if t == "bus_headway":
                bus_headway = min(bus_headway, float(lev.headway_min))
            elif t == "go_frequency":
                go_headway = min(go_headway, float(lev.headway_min))
            elif t == "new_bus_route":
                zs = set(lev.zones_served or [])
                if zs:
                    mask = np.isin(self.zone, list(zs))
                    stop_walk[mask] = np.minimum(stop_walk[mask], 5.0)
                bus_headway = min(bus_headway, float(lev.headway_min))
            elif t == "transit_fare":
                d = float(lev.delta_dollars)
                grp = (lev.group or "all").lower()
                mask = np.ones(n, dtype=bool) if grp in ("all", "everyone") else (self.band == "low") if "low" in grp else np.ones(n, dtype=bool)
                if d <= -900:
                    bus_fare[mask] = 0.0
                    go_fare[mask] = 0.0
                else:
                    bus_fare[mask] = np.maximum(bus_fare[mask] + d, 0.0)
            elif t == "parking_price":
                per_trip = max(float(lev.price_per_day), 0.0) / 2.0   # daily charge -> per one-way trip
                loc = (lev.location or "").lower()
                if "employment" in loc or "all" in loc:
                    car_parking += per_trip                           # workplace parking: all drivers pay
                elif "downtown" in loc:
                    car_parking += np.where(self.workplace == "oakville", per_trip, 0.0)
                else:   # go_station: only the GO park-and-ride catchment (eastbound) pays
                    car_parking += np.where(self.ext_east, per_trip, 0.0)
            elif t == "bike_lanes":
                bike_bonus_min += 6.0      # safer, more direct routes feel ~6 min shorter
                bike_max = np.full(n, BIKE_MAX_KM + 3.0)
            elif t == "ebike_subsidy":
                bike_bonus_min += 8.0      # e-bike effort/speed boost
                bike_max = np.full(n, BIKE_MAX_KM + 8.0)
            elif t == "remote_work":
                # only the ~40% of commute jobs that can realistically go remote are affected
                WFH_SHARE = 0.40
                remote_factor = max(0.0, 1.0 - WFH_SHARE * float(lev.days_per_week) / 5.0)
            elif t == "walkability":
                zs = set(getattr(lev, "zones_affected", []) or [])
                if zs:
                    m = np.isin(self.zone, list(zs))
                    walk_bonus_min = np.where(m, walk_bonus_min + 4.0, walk_bonus_min)
                    walk_max = np.where(m, walk_max + 1.2, walk_max)
                else:
                    walk_bonus_min = walk_bonus_min + 3.0
                    walk_max = walk_max + 0.8
            elif t == "congestion_charge":
                per_trip = max(float(getattr(lev, "charge_dollars", 0.0)), 0.0) / 2.0
                cloc = (getattr(lev, "location", "") or "").lower()
                if "all" in cloc:
                    car_parking += per_trip
                else:   # downtown / core cordon: only trips driving INTO the core pay
                    car_parking += np.where(self.workplace == "oakville", per_trip, 0.0)
            elif t == "park_and_ride":
                go_walk = np.where(self.ext_east, go_walk * 0.6, go_walk)  # lot shortens GO access
            elif t == "carpool_hov":
                car_emis_mult *= 0.82      # higher occupancy lowers per-commuter car emissions

        # car
        ivt[:, 0] = dist / CAR_SPEED * 60.0
        cost[:, 0] = dist * CAR_OP_PER_KM + car_parking
        avail[:, 0] = self.has_car
        # bus
        ivt[:, 1] = dist / BUS_SPEED * 60.0 + BUS_TRANSFER_MIN
        wait[:, 1] = bus_headway / 2.0
        acc[:, 1] = stop_walk
        cost[:, 1] = bus_fare
        # go (only east-bound commuters)
        ivt[:, 2] = dist / GO_SPEED * 60.0
        wait[:, 2] = go_headway / 2.0
        acc[:, 2] = go_walk
        cost[:, 2] = go_fare
        avail[:, 2] = self.ext_east
        # bike
        pen = np.where(dist > 8.0, (dist - 8.0) * 4.0, 0.0)
        ivt[:, 3] = dist / BIKE_SPEED * 60.0 + pen - bike_bonus_min
        ivt[:, 3] = np.maximum(ivt[:, 3], 1.0)
        avail[:, 3] = dist <= bike_max
        # walk
        ivt[:, 4] = np.maximum(dist / WALK_SPEED * 60.0 - walk_bonus_min, 1.0)
        avail[:, 4] = dist <= walk_max

        return ivt, wait, acc, cost, avail, remote_factor, car_emis_mult

    def _utilities(self, los):
        ivt, wait, acc, cost, avail = los[:5]
        asc = np.array([self.asc[m] for m in MODES])
        u = (asc[None, :] + B_IVT * ivt + B_WAIT * wait + B_ACC * acc
             + B_COST * (cost / self.income_scale[:, None]))
        u = np.where(avail, u, _NEG)
        return u

    def _probs(self, u):
        m = u.max(axis=1, keepdims=True)
        e = np.exp(u - m)
        e = np.where(u <= _NEG / 2, 0.0, e)
        return e / e.sum(axis=1, keepdims=True)

    def _assign(self, p):
        """Assign each resident a single mode by inverse-CDF against their fixed draw."""
        c = np.cumsum(p, axis=1)
        idx = np.clip((c < self._u_draw[:, None]).sum(axis=1), 0, 4)
        return [MODES[int(i)] for i in idx]

    def _logsum(self, u):
        m = u.max(axis=1, keepdims=True)
        e = np.where(u <= _NEG / 2, 0.0, np.exp(u - m))
        return (m[:, 0] + np.log(e.sum(axis=1)))

    # ---- census targets ----------------------------------------------------
    def _targets(self) -> dict[str, float]:
        shares = (self.bundle.census or {}).get("commute_mode_shares_pct", {})
        car = transit = walk = bike = 0.0
        for k, v in (shares.items() if isinstance(shares, dict) else []):
            if not isinstance(v, (int, float)):
                continue
            kl = str(k).lower()
            # Match the specific rows only; skip aggregate rows like "Car, truck or
            # van" (which equals driver + passenger) and "Other method".
            if "driver" in kl or "passenger" in kl:
                car += v
            elif "transit" in kl:
                transit += v
            elif "walk" in kl:
                walk += v
            elif "bicy" in kl or "bike" in kl:
                bike += v
        if car + transit + walk + bike <= 0:
            car, transit, walk, bike = 85.2, 7.1, 3.7, 0.5  # Oakville 2021 fallback
        go_frac = float(np.clip(self.ext_east.mean(), 0.2, 0.6))
        tgt = {"car": car, "bus": transit * (1 - go_frac), "go": transit * go_frac,
               "walk": walk, "bike": bike}
        s = sum(tgt.values())
        return {m: tgt[m] / s for m in MODES}

    def calibrate(self) -> list[CalibrationRow]:
        targets = self._targets()
        los = self._los(None)
        avail = los[4]
        for _ in range(60):
            u = self._utilities(los)
            p = self._probs(u)
            pred = p.mean(axis=0)
            for i, m in enumerate(MODES):
                # only adjust modes that are actually available to someone
                if avail[:, i].any() and pred[i] > 1e-6 and targets[m] > 0:
                    self.asc[m] += math.log(targets[m] / pred[i])
        self._calibrated = True
        self._cache_baseline()
        src = ((self.bundle.census or {}).get("_sources") or
               ["StatCan 2021 Census Profile, Oakville CSD (3524001)"])[0]
        u = self._utilities(los)
        model = self._probs(u).mean(axis=0)
        return [CalibrationRow(mode=m, census_target=round(targets[m], 4),
                               model_share=round(float(model[i]), 4), source=str(src))
                for i, m in enumerate(MODES)]

    # ---- outputs -----------------------------------------------------------
    def _annual_pkm(self, remote_factor: float) -> np.ndarray:
        # scaled from the sample to the full Oakville commuter population
        return self.dist * TRIPS * WORKDAYS * remote_factor * self.scale

    def _co2_and_vkt(self, p, remote_factor, car_emis_mult=1.0):
        pkm = self._annual_pkm(remote_factor)
        factors = np.array([self._factors.get(m, 0.0) for m in MODES])
        factors = factors.copy(); factors[0] *= car_emis_mult   # carpool/HOV occupancy
        exp_pkm = p * pkm[:, None]                       # (n,5)
        co2_t = float((exp_pkm * factors[None, :]).sum()) / 1000.0
        vkt = float(exp_pkm[:, 0].sum())                 # car passenger-km ~ vehicle-km
        return co2_t, vkt, exp_pkm

    def _zone_co2(self, exp_pkm):
        factors = np.array([self._factors.get(m, 0.0) for m in MODES])
        per_res = (exp_pkm * factors[None, :]).sum(axis=1) / 1000.0
        out = {}
        for z in np.unique(self.zone):
            out[z] = float(per_res[self.zone == z].sum())
        return out

    def _cache_baseline(self):
        los = self._los(None)
        u = self._utilities(los)
        p = self._probs(u)
        self._base_logsum = self._logsum(u)
        co2, vkt, exp_pkm = self._co2_and_vkt(p, 1.0)
        self._base_zone_co2 = self._zone_co2(exp_pkm)
        self._base_co2 = co2
        self._base_pkm = exp_pkm.sum(axis=0)   # annual pkm per mode at baseline
        # write per-resident baseline probabilities + assigned mode for dossier/chat/map
        assigned = self._assign(p)
        for i, r in enumerate(self.residents):
            r.base_probs = {m: round(float(p[i, j]), 4) for j, m in enumerate(MODES)}
            r.base_mode = assigned[i]
        shares = {m: round(float(p[:, j].mean()), 4) for j, m in enumerate(MODES)}
        result = SimResult(
            label="baseline", mode_shares=shares, co2_tonnes_yr=round(co2, 1),
            co2_change_pct=0.0, vkt_km_yr=round(vkt, 1),
            per_zone=[ZoneResult(zone=z, co2_tonnes=round(c, 1), co2_change_pct=0.0)
                      for z, c in self._base_zone_co2.items()],
            equity=[EquityRow(income_band=b, gen_cost_change_pct=0.0, co2_change_pct=0.0)
                    for b in IncomeBand],
            annual_cost_dollars=0.0, cost_per_tonne=None, is_estimate=True)
        modes = [(r.id, assigned[i]) for i, r in enumerate(self.residents)]
        self._baseline = (result, modes)

    def _policy_cost(self, policy: Policy) -> float:
        """Rough annual cost estimate in dollars (positive = net cost). Documented,
        labelled as an estimate in the UI."""
        total = 0.0
        for lev in policy.levers:
            t = lev.type
            if t in ("bus_headway", "new_bus_route"):
                total += 1_800_000.0 * (15.0 / max(float(lev.headway_min), 2.0))
            elif t == "go_frequency":
                total += 4_500_000.0 * (30.0 / max(float(lev.headway_min), 5.0))
            elif t == "parking_price":
                total -= float(lev.price_per_day) * 600 * 250      # revenue (negative cost)
            elif t == "transit_fare":
                d = float(lev.delta_dollars)
                total += (1_200_000.0 if d <= -900 else abs(d) * 500_000.0)
            elif t == "bike_lanes":
                total += 1_000_000.0 * max(len(lev.corridors), 1)
            elif t == "ebike_subsidy":
                total += float(lev.amount_dollars) * 1500
            elif t == "remote_work":
                total += 0.0
        return total

    def run(self, policy: Policy | None = None):
        if not self._calibrated:
            self._cache_baseline()
        if policy is None or not getattr(policy, "levers", None):
            return self._baseline

        los = self._los(policy)
        remote_factor = los[5]
        car_emis_mult = los[6]
        u = self._utilities(los)
        p = self._probs(u)
        logsum = self._logsum(u)
        co2, vkt, exp_pkm = self._co2_and_vkt(p, remote_factor, car_emis_mult)
        base_co2 = self._base_co2

        shares = {m: round(float(p[:, j].mean()), 4) for j, m in enumerate(MODES)}
        co2_change = ((co2 - base_co2) / base_co2 * 100.0) if base_co2 else 0.0

        # per-zone
        zone_co2 = self._zone_co2(exp_pkm)
        per_zone = []
        for z, c in zone_co2.items():
            b = self._base_zone_co2.get(z, c)
            per_zone.append(ZoneResult(zone=z, co2_tonnes=round(c, 1),
                                       co2_change_pct=round((c - b) / b * 100.0 if b else 0.0, 1)))

        # equity: change in generalized cost (money-metric of the logsum) by income
        # band, expressed as a percent of the town-wide baseline generalized cost so
        # the metric is bounded and comparable across bands. Negative = better off.
        ec_after = -logsum / abs(B_COST)          # $ per one-way trip (money-metric of logsum)
        ec_before = -self._base_logsum / abs(B_COST)
        denom = float(np.mean(ec_before)) or 1.0
        TRIPS_PER_WEEK = 10                        # 5 commute days x round trip
        equity = []
        for b in IncomeBand:
            mask = self.band == b.value
            delta = float(ec_after[mask].mean() - ec_before[mask].mean()) if mask.any() else 0.0
            equity.append(EquityRow(
                income_band=b,
                gen_cost_week_dollars=round(delta * TRIPS_PER_WEEK, 1),
                gen_cost_change_pct=round(delta / denom * 100.0, 2),
                co2_change_pct=round(co2_change, 1)))

        annual_cost = self._policy_cost(policy)
        saved = base_co2 - co2
        cost_per_tonne = round(annual_cost / saved, 0) if saved > 1 and annual_cost > 0 else None

        assigned = self._assign(p)
        modes = [(self.residents[i].id, assigned[i]) for i in range(self.n)]
        # sanity metric: share of commuters who changed main mode (half the L1 share change)
        base_shares = self._baseline[0].mode_shares if self._baseline else shares
        mode_shift = 0.5 * sum(abs(shares.get(m, 0.0) - base_shares.get(m, 0.0)) for m in MODES)

        # social co-benefits ($/yr): health value of new active travel + avoided-car air quality
        # and collision/safety savings. Per-km factors from VTPI / NACTO / public-health valuations.
        idx = {m: i for i, m in enumerate(MODES)}
        pkm_now = exp_pkm.sum(axis=0)
        bp = self._base_pkm
        active_gain = max((pkm_now[idx["bike"]] + pkm_now[idx["walk"]]) - (bp[idx["bike"]] + bp[idx["walk"]]), 0.0)
        car_avoided = max(bp[idx["car"]] - pkm_now[idx["car"]], 0.0)
        co_benefit = active_gain * 1.30 + car_avoided * 0.33   # $/km (health; air quality + safety)

        result = SimResult(
            label=policy.title or "policy", mode_shares=shares,
            co2_tonnes_yr=round(co2, 1), co2_change_pct=round(co2_change, 1),
            vkt_km_yr=round(vkt, 1), per_zone=per_zone, equity=equity,
            annual_cost_dollars=round(annual_cost, 0), cost_per_tonne=cost_per_tonne,
            mode_shift_pct=round(mode_shift * 100.0, 1), high_shift_flag=bool(mode_shift > 0.15),
            co_benefit_dollars_yr=round(co_benefit, 0),
            is_estimate=True)
        return result, modes

    def calibration_rows(self):
        return self.calibrate()
