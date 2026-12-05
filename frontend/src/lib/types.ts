/* ============================================================================
   MODESHIFT - TypeScript mirror of backend/app/schemas.py
   Keep in lockstep with the pydantic models. Coordinates from the API are
   [lng, lat] (deck.gl order) in the bootstrap payload; schemas.py Resident
   stores (lat, lon) internally but the API emits [lng, lat] - see BUILD_CONTRACT.
   ========================================================================== */

export type Mode = 'car' | 'bus' | 'go' | 'bike' | 'walk';
export const ALL_MODES: Mode[] = ['car', 'bus', 'go', 'bike', 'walk'];

/** Identical to schemas.py MODE_COLORS (RGB 0-255). Muted, not neon. */
export const MODE_COLORS: Record<Mode, [number, number, number]> = {
  car: [224, 138, 91],
  bus: [86, 168, 201],
  go: [142, 123, 196],
  bike: [157, 190, 99],
  walk: [201, 205, 214],
};

/** CSS hex convenience, derived from the same palette. */
export const MODE_HEX: Record<Mode, string> = {
  car: '#E08A5B',
  bus: '#56A8C9',
  go: '#8E7BC4',
  bike: '#9DBE63',
  walk: '#C9CDD6',
};

export const MODE_LABEL: Record<Mode, string> = {
  car: 'Car',
  bus: 'Bus',
  go: 'GO Rail',
  bike: 'Bike',
  walk: 'Walk',
};

export type IncomeBand = 'low' | 'mid' | 'high' | 'vhigh';

export const INCOME_LABEL: Record<IncomeBand, string> = {
  low: '< $50k',
  mid: '$50k-$100k',
  high: '$100k-$150k',
  vhigh: '> $150k',
};

/** Mirrors schemas.py Resident. Note: schemas store (lat, lon) tuples. */
export interface Resident {
  id: number;
  home_zone: string;
  home: [number, number];
  work_place: string;
  work: [number, number];
  distance_km: number;
  income_band: IncomeBand;
  income_scale: number;
  has_car: boolean;
  depart_window: string;
  nearest_stop_walk_min: number;
  nearest_go_walk_min: number;
  base_probs: Partial<Record<Mode, number>>;
  base_mode: Mode | null;
}

/* ---- Policy levers (discriminated union on `type`) ---------------------- */
export interface BusHeadwayLever {
  type: 'bus_headway';
  route_ids: string[];
  corridor: string | null;
  headway_min: number;
}
export interface NewBusRouteLever {
  type: 'new_bus_route';
  corridor: string;
  headway_min: number;
  zones_served: string[];
}
export interface TransitFareLever {
  type: 'transit_fare';
  delta_dollars: number;
  group: string | null;
}
export interface ParkingPriceLever {
  type: 'parking_price';
  location: string;
  price_per_day: number;
}
export interface BikeLanesLever {
  type: 'bike_lanes';
  corridors: string[];
  zones_affected: string[];
}
export interface GoFrequencyLever {
  type: 'go_frequency';
  line: string | null;
  headway_min: number;
}
export interface EbikeSubsidyLever {
  type: 'ebike_subsidy';
  amount_dollars: number;
}
export interface RemoteWorkLever {
  type: 'remote_work';
  days_per_week: number;
}
export interface WalkabilityLever {
  type: 'walkability';
  zones_affected: string[];
  corridor: string | null;
}
export interface CongestionChargeLever {
  type: 'congestion_charge';
  charge_dollars: number;
  location: string;
}
export interface ParkAndRideLever {
  type: 'park_and_ride';
  station: string | null;
}
export interface CarpoolHovLever {
  type: 'carpool_hov';
  corridor: string | null;
}

export type Lever =
  | BusHeadwayLever
  | NewBusRouteLever
  | TransitFareLever
  | ParkingPriceLever
  | BikeLanesLever
  | GoFrequencyLever
  | EbikeSubsidyLever
  | RemoteWorkLever
  | WalkabilityLever
  | CongestionChargeLever
  | ParkAndRideLever
  | CarpoolHovLever;

export type LeverType = Lever['type'];

export interface Policy {
  title: string;
  summary: string;
  levers: Lever[];
  raw_text: string | null;
}

/* ---- Simulation outputs ------------------------------------------------- */
export interface EquityRow {
  income_band: IncomeBand;
  gen_cost_week_dollars: number;
  gen_cost_change_pct: number;
  co2_change_pct: number;
}
export interface ZoneResult {
  zone: string;
  co2_tonnes: number;
  co2_change_pct: number;
}
export interface SimResult {
  label: string;
  mode_shares: Partial<Record<Mode, number>>;
  co2_tonnes_yr: number;
  co2_change_pct: number;
  vkt_km_yr: number;
  per_zone: ZoneResult[];
  equity: EquityRow[];
  annual_cost_dollars: number;
  cost_per_tonne: number | null;
  mode_shift_pct: number;
  high_shift_flag: boolean;
  co_benefit_dollars_yr?: number;
  is_estimate: boolean;
}

export interface CalibrationRow {
  mode: string;
  census_target: number;
  model_share: number;
  source: string;
}

/* ---- AI feature payloads ------------------------------------------------ */
export interface Grievance {
  resident_id: number;
  who: string;
  problem: string;
  requested_fix: string;
  severity: 'low' | 'medium' | 'high';
}

export interface AutopilotNode {
  iteration: number;
  policy: Policy;
  co2_change_pct: number;
  annual_cost_dollars: number;
  equity_penalty: number;
  score: number;
  rationale: string;
}

/* ---- Map / bootstrap payload (API-specific shapes) ---------------------- */
export type LngLat = [number, number];

/** GeoJSON FeatureCollection - loosely typed; the map layer narrows as needed. */
export interface GeoJSONFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry: { type: string; coordinates: unknown };
    properties: Record<string, unknown>;
  }>;
}

export interface RouteLine {
  id: string;
  name: string;
  color: string;
  path: LngLat[];
}

export interface GoStation {
  name: string;
  lng: number;
  lat: number;
}

/** Compact per-resident record used to spawn the particle trips. */
export interface ResidentParticle {
  id: number;
  home: LngLat;
  work: LngLat;
  mode: Mode;
  route: string; // key into BootstrapPayload.routePaths ("zone||destination")
}

export interface SourceRef {
  name: string;
  url: string;
  license: string;
  kind: string;
}

/** assets/generated/manifest.json - key -> relative file path (or richer). */
export type AssetManifest = Record<string, unknown>;

/** GET /api/bootstrap response. */
export interface BootstrapPayload {
  zones: GeoJSONFeatureCollection;
  routes: RouteLine[];
  routePaths: Record<string, LngLat[]>;
  goStations: GoStation[];
  residents: ResidentParticle[];
  baseline: SimResult;
  calibration: CalibrationRow[];
  palette: Record<string, [number, number, number]>;
  sources: SourceRef[];
  assets: AssetManifest;
  cesiumToken?: string;
}

/* ---- Chat ---------------------------------------------------------------- */
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** GET /api/resident/{id} response. */
export interface ResidentDetail {
  resident: Resident;
  before: Partial<Record<Mode, number>>;
  after: Partial<Record<Mode, number>>;
}

/* ---- SSE event shapes (per BUILD_CONTRACT) ------------------------------ */
export interface ChatEvent {
  delta?: string;
  done?: boolean;
}
export interface TownHallVerdict {
  sentiment: string;
  support_pct: number;
  statement: string;
  next_steps: string[];
}
export interface TownHallEvent {
  speaker?: { id: number; name: string };
  delta?: string;
  grievances?: Grievance[];
  verdict?: TownHallVerdict;
  done?: boolean;
}
export interface AutopilotEvent {
  node?: AutopilotNode;
  best?: AutopilotNode;
  done?: boolean;
}

/* ---- ComfyUI (optional wow feature) ------------------------------------- */
export interface ComfyJob {
  job_id: string;
}
export interface ComfyStatus {
  status: 'pending' | 'done' | 'error';
  file?: string;
}
