"""
Shared data contracts for MODESHIFT. Every module - sim engine, AI features,
API layer, and (mirrored in TS) the frontend - speaks these types.

Mode palette (used EVERYWHERE: map, charts, legend):
  car = warm amber/red | bus = cyan | go = violet | bike = acid lime | walk = soft white
"""
from __future__ import annotations
from enum import Enum
from typing import Literal, Optional, Union, Annotated
from pydantic import BaseModel, Field


# ---- Enums -----------------------------------------------------------------
class Mode(str, Enum):
    CAR = "car"      # amber/red
    BUS = "bus"      # cyan   (local Oakville Transit)
    GO = "go"        # violet (GO regional rail)
    BIKE = "bike"    # acid lime
    WALK = "walk"    # soft white


ALL_MODES: list[Mode] = [Mode.CAR, Mode.BUS, Mode.GO, Mode.BIKE, Mode.WALK]

MODE_COLORS: dict[str, list[int]] = {
    "car": [224, 138, 91],    # terracotta (muted, not safety orange)
    "bus": [86, 168, 201],    # steel cyan
    "go": [142, 123, 196],    # dusty violet
    "bike": [157, 190, 99],   # olive lime (not acid)
    "walk": [201, 205, 214],  # soft warm grey
}


class IncomeBand(str, Enum):
    LOW = "low"          # < $50k household
    MID = "mid"          # $50k-$100k
    HIGH = "high"        # $100k-$150k
    VHIGH = "vhigh"      # > $150k


# ---- Synthetic resident ----------------------------------------------------
class Resident(BaseModel):
    """One synthetic commuter. No real personal data - all sampled from census
    distributions. See sim/population.py for how each field is generated."""
    id: int
    home_zone: str
    home: tuple[float, float]              # (lat, lon) sampled inside the zone polygon
    work_place: str                        # "oakville" | "mississauga" | "toronto" | "burlington" | "other"
    work: tuple[float, float]              # (lat, lon)
    distance_km: float                     # network distance home->work
    income_band: IncomeBand
    income_scale: float                    # relative cost-sensitivity divisor
    has_car: bool
    depart_window: str                     # "am_peak" | "midday" | "pm" (departure)
    nearest_stop_walk_min: float           # walk minutes to nearest GTFS stop
    nearest_go_walk_min: float             # access minutes to relevant GO station
    # filled by the engine:
    base_probs: dict[str, float] = Field(default_factory=dict)   # mode -> P before policy
    base_mode: Optional[str] = None


# ---- Policy levers (the schema Claude compiles English into) ---------------
class BusHeadwayLever(BaseModel):
    type: Literal["bus_headway"] = "bus_headway"
    route_ids: list[str] = Field(default_factory=list)   # GTFS route ids, or []
    corridor: Optional[str] = None                        # human name if no ids
    headway_min: float = Field(..., description="new peak headway in minutes")

class NewBusRouteLever(BaseModel):
    type: Literal["new_bus_route"] = "new_bus_route"
    corridor: str
    headway_min: float
    zones_served: list[str] = Field(default_factory=list)

class TransitFareLever(BaseModel):
    type: Literal["transit_fare"] = "transit_fare"
    delta_dollars: float = Field(..., description="change in one-way fare $; negative = cheaper; -999 = free")
    group: Optional[str] = None                           # e.g. "low_income", "students", "all"

class ParkingPriceLever(BaseModel):
    type: Literal["parking_price"] = "parking_price"
    location: str                                         # "go_station" | "downtown" | "employment"
    price_per_day: float

class BikeLanesLever(BaseModel):
    type: Literal["bike_lanes"] = "bike_lanes"
    corridors: list[str] = Field(default_factory=list)
    zones_affected: list[str] = Field(default_factory=list)

class GoFrequencyLever(BaseModel):
    type: Literal["go_frequency"] = "go_frequency"
    line: Optional[str] = None
    headway_min: float

class EbikeSubsidyLever(BaseModel):
    type: Literal["ebike_subsidy"] = "ebike_subsidy"
    amount_dollars: float                                 # extends viable bike distance

class RemoteWorkLever(BaseModel):
    type: Literal["remote_work"] = "remote_work"
    days_per_week: float                                  # reduces commute trips

class WalkabilityLever(BaseModel):
    type: Literal["walkability"] = "walkability"          # sidewalks / pedestrian upgrades
    zones_affected: list[str] = Field(default_factory=list)
    corridor: Optional[str] = None

class CongestionChargeLever(BaseModel):
    type: Literal["congestion_charge"] = "congestion_charge"
    charge_dollars: float                                 # $/day to drive into the priced area
    location: str = "downtown"                            # downtown | core | all

class ParkAndRideLever(BaseModel):
    type: Literal["park_and_ride"] = "park_and_ride"      # new lot improves GO access
    station: Optional[str] = None

class CarpoolHovLever(BaseModel):
    type: Literal["carpool_hov"] = "carpool_hov"          # HOV lane + higher car occupancy
    corridor: Optional[str] = None

Lever = Annotated[
    Union[BusHeadwayLever, NewBusRouteLever, TransitFareLever, ParkingPriceLever,
          BikeLanesLever, GoFrequencyLever, EbikeSubsidyLever, RemoteWorkLever,
          WalkabilityLever, CongestionChargeLever, ParkAndRideLever, CarpoolHovLever],
    Field(discriminator="type"),
]


class Policy(BaseModel):
    """A compiled policy: the structured output of the policy compiler."""
    title: str = Field(..., description="short human title for the policy card")
    summary: str = Field(..., description="one sentence plain-English restatement")
    levers: list[Lever] = Field(default_factory=list)
    raw_text: Optional[str] = None                        # the original English input


# ---- Simulation outputs ----------------------------------------------------
class EquityRow(BaseModel):
    income_band: IncomeBand
    gen_cost_week_dollars: float = 0.0   # change in weekly commute cost ($/week; +=pays more)
    gen_cost_change_pct: float = 0.0     # legacy % (kept for reference; $/week is the shown metric)
    co2_change_pct: float = 0.0

class ZoneResult(BaseModel):
    zone: str
    co2_tonnes: float
    co2_change_pct: float

class SimResult(BaseModel):
    label: str = "baseline"
    mode_shares: dict[str, float]            # mode -> share (0..1), sums to 1
    co2_tonnes_yr: float                     # total annual commute CO2 (tonnes/yr)
    co2_change_pct: float = 0.0              # vs baseline
    vkt_km_yr: float                         # annual vehicle-km travelled
    per_zone: list[ZoneResult] = Field(default_factory=list)
    equity: list[EquityRow] = Field(default_factory=list)
    annual_cost_dollars: float = 0.0         # estimated annual policy cost (negative = net revenue)
    cost_per_tonne: Optional[float] = None   # $ / tonne CO2 saved (None if no saving)
    mode_shift_pct: float = 0.0              # % of commuters who changed main mode (sanity metric)
    high_shift_flag: bool = False            # True if mode shift exceeds a realistic single-policy bound
    co_benefit_dollars_yr: float = 0.0       # annual social value: health + air quality + safety ($/yr)
    is_estimate: bool = True                 # cost/emissions are estimates - show label


class CalibrationRow(BaseModel):
    mode: str
    census_target: float     # observed share from StatCan
    model_share: float       # model baseline share after calibration
    source: str              # citation


# ---- AI feature payloads ---------------------------------------------------
class Grievance(BaseModel):
    resident_id: int
    who: str                 # short persona label
    problem: str
    requested_fix: str
    severity: Literal["low", "medium", "high"] = "medium"

class AutopilotNode(BaseModel):
    iteration: int
    policy: Policy
    co2_change_pct: float
    annual_cost_dollars: float
    equity_penalty: float
    score: float
    rationale: str
