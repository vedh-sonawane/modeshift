"""
Mode-choice simulation engine for MODESHIFT.

STUB IMPLEMENTATION - produces type-correct, plausible SimResults and per-resident
mode assignments so the whole app runs end to end. The scored "real" multinomial
logit + census calibration (CLAUDE.md §5) is dropped in by the sim agent later.

Fixed contract (do not change):

    class Simulator:
        def __init__(self, bundle, residents): ...
        def calibrate(self) -> list[CalibrationRow]
        def run(self, policy: Policy | None = None) -> tuple[SimResult, list[tuple[int, str]]]
"""
from __future__ import annotations
import random

from ..schemas import (
    ALL_MODES, Mode, IncomeBand, Policy, SimResult, ZoneResult, EquityRow,
    CalibrationRow,
)

# Census baseline mode shares (local bus + GO folded into their classes for the stub).
# Real engine calibrates ASCs to these targets per CLAUDE.md §5.
_CENSUS_TARGET = {
    "car": 0.852,
    "bus": 0.040,
    "go": 0.031,
    "bike": 0.005,
    "walk": 0.037,
}
_CENSUS_SOURCE = "StatCan 2021 Census Profile, Oakville CSD (3524001), commuting main mode."

# Rough stub baseline the "model" lands on (close to census so the calibration panel reads well).
_BASELINE_SHARES = {"car": 0.84, "bus": 0.05, "go": 0.04, "bike": 0.01, "walk": 0.06}

_EMISSION_FALLBACK = {"car": 0.185, "bus": 0.075, "go": 0.045, "bike": 0.0, "walk": 0.0}
_WORKDAYS_PER_YEAR = 230
_TRIPS_PER_DAY = 2  # round trip


class Simulator:
    def __init__(self, bundle, residents):
        self.bundle = bundle
        self.residents = residents
        self._factors = (bundle.emissions or {}).get("factors_kg_per_pkm", _EMISSION_FALLBACK)
        # Deterministic per-resident base mode assignment for the baseline recolour.
        self._rng = random.Random(42)
        self._assign_base_modes()

    # -- internal helpers ----------------------------------------------------
    def _assign_base_modes(self) -> None:
        modes = list(_BASELINE_SHARES.keys())
        weights = list(_BASELINE_SHARES.values())
        for r in self.residents:
            m = self._rng.choices(modes, weights=weights)[0]
            r.base_mode = m
            r.base_probs = dict(_BASELINE_SHARES)

    def _annual_vkt_and_co2(self, shares: dict[str, float]) -> tuple[float, float]:
        """Very rough aggregate: avg commute distance * population * shares * factors."""
        n = max(len(self.residents), 1)
        avg_km = sum(r.distance_km for r in self.residents) / n
        annual_pkm = avg_km * n * _TRIPS_PER_DAY * _WORKDAYS_PER_YEAR
        vkt = annual_pkm * shares.get("car", 0.0)  # car passenger-km ~ vehicle-km (stub)
        co2_kg = sum(annual_pkm * shares.get(m, 0.0) * self._factors.get(m, 0.0)
                     for m in _BASELINE_SHARES)
        return vkt, co2_kg / 1000.0  # tonnes

    def _zone_breakdown(self, total_co2: float, base_co2: float) -> list[ZoneResult]:
        feats = (self.bundle.zones or {}).get("features", []) if isinstance(self.bundle.zones, dict) else []
        zones = [f.get("properties", {}).get("zone") for f in feats
                 if f.get("properties", {}).get("zone")]
        if not zones:
            zones = sorted({r.home_zone for r in self.residents}) or ["Oakville"]
        share = total_co2 / max(len(zones), 1)
        change = ((total_co2 - base_co2) / base_co2 * 100.0) if base_co2 else 0.0
        return [ZoneResult(zone=z, co2_tonnes=round(share, 1),
                           co2_change_pct=round(change, 1)) for z in zones]

    # -- public API ----------------------------------------------------------
    def calibrate(self) -> list[CalibrationRow]:
        """Return census-target vs model-share rows (stub values already close)."""
        return [CalibrationRow(
            mode=m,
            census_target=_CENSUS_TARGET[m],
            model_share=_BASELINE_SHARES[m],
            source=_CENSUS_SOURCE,
        ) for m in ["car", "bus", "go", "bike", "walk"]]

    def run(self, policy: Policy | None = None) -> tuple[SimResult, list[tuple[int, str]]]:
        """Run the model. policy=None => baseline. Returns (SimResult, per-resident modes)."""
        base_vkt, base_co2 = self._annual_vkt_and_co2(_BASELINE_SHARES)

        if policy is None:
            shares = dict(_BASELINE_SHARES)
            label = "baseline"
            modes = [(r.id, r.base_mode or "car") for r in self.residents]
            vkt, co2 = base_vkt, base_co2
            annual_cost = 0.0
            equity = [EquityRow(income_band=b, gen_cost_change_pct=0.0, co2_change_pct=0.0)
                      for b in IncomeBand]
            per_zone = self._zone_breakdown(co2, base_co2)
            return SimResult(
                label=label, mode_shares=shares, co2_tonnes_yr=round(co2, 1),
                co2_change_pct=0.0, vkt_km_yr=round(vkt, 1), per_zone=per_zone,
                equity=equity, annual_cost_dollars=0.0, cost_per_tonne=None,
                is_estimate=True,
            ), modes

        # --- policy run (stub): nudge share off car proportional to #levers ---
        n_levers = max(len(policy.levers), 1)
        shift = min(0.02 * n_levers, 0.12)
        shares = dict(_BASELINE_SHARES)
        shares["car"] = max(shares["car"] - shift, 0.0)
        # redistribute to bus/go/bike/walk
        for m, w in (("bus", 0.45), ("go", 0.25), ("bike", 0.15), ("walk", 0.15)):
            shares[m] += shift * w
        tot = sum(shares.values())
        shares = {m: v / tot for m, v in shares.items()}

        vkt, co2 = self._annual_vkt_and_co2(shares)
        co2_change = ((co2 - base_co2) / base_co2 * 100.0) if base_co2 else 0.0
        tonnes_saved = base_co2 - co2
        annual_cost = round(1_000_000.0 * n_levers, 0)  # stub estimate
        cost_per_tonne = round(annual_cost / tonnes_saved, 0) if tonnes_saved > 1 else None

        # per-resident reassignment: flip a deterministic subset of car users.
        rng = random.Random(1234)
        modes: list[tuple[int, str]] = []
        for r in self.residents:
            m = r.base_mode or "car"
            if m == "car" and rng.random() < shift:
                m = rng.choices(["bus", "go", "bike", "walk"], weights=[0.45, 0.25, 0.15, 0.15])[0]
            modes.append((r.id, m))

        equity = [
            EquityRow(income_band=IncomeBand.LOW, gen_cost_change_pct=round(-3.0 * n_levers, 1),
                      co2_change_pct=round(co2_change, 1)),
            EquityRow(income_band=IncomeBand.MID, gen_cost_change_pct=round(-1.5 * n_levers, 1),
                      co2_change_pct=round(co2_change, 1)),
            EquityRow(income_band=IncomeBand.HIGH, gen_cost_change_pct=round(-0.5 * n_levers, 1),
                      co2_change_pct=round(co2_change, 1)),
            EquityRow(income_band=IncomeBand.VHIGH, gen_cost_change_pct=round(0.4 * n_levers, 1),
                      co2_change_pct=round(co2_change, 1)),
        ]
        per_zone = self._zone_breakdown(co2, base_co2)

        result = SimResult(
            label=policy.title or "policy",
            mode_shares=shares,
            co2_tonnes_yr=round(co2, 1),
            co2_change_pct=round(co2_change, 1),
            vkt_km_yr=round(vkt, 1),
            per_zone=per_zone,
            equity=equity,
            annual_cost_dollars=annual_cost,
            cost_per_tonne=cost_per_tonne,
            is_estimate=True,
        )
        return result, modes
