# MODESHIFT — REAL_PLAN.md

Synthesis of three research reports (`research/photoreal-tiles.md`, `research/real-transit.md`, `research/road-traffic.md`) into one decisive, copy-ready build plan. $0 budget (ion token + free tiers only, no card). Hard stop **4:00 PM EST**. Decisions are final — do not re-litigate; build in the order in §4.

Stack confirmed on disk: `frontend/src/components/{MapView,Boot,CommandBar,...}.tsx`, `backend/app/routers/{sim,policy,chat,townhall,autopilot,comfy}.py`, raw GTFS at `data/raw/gtfs_oakville/*.txt`, simplified `data/gtfs_oakville.json` (no stop_times — insufficient), `data/routes_oakville.json` (osmnx), `data/go_stations.json`, `data/census_oakville.json`.

---

## Decision summary (read this first)

| Concern | Decision | Why |
|---|---|---|
| Photoreal world | Google Photorealistic 3D Tiles via **Cesium ion asset 2275207**, authed by the existing `CESIUM_ION_TOKEN`. No Google key, no card. | $0, token already present. |
| Render architecture | Standalone `<DeckGL>` + `MapView` (NO MapLibre under it). `Tile3DLayer{operation:'terrain+draw'}` first, vehicle layers after. | Correct building occlusion via depth. |
| Fallback | Keep `MapView.tsx` (MapLibre/OpenFreeMap). `Scene.tsx` switches on `/api/tiles-token.enabled`. | Demo never dies if ion unreachable/offline. |
| Transit | **Scheduled positions** from re-parsed raw GTFS. NO live feed (see below). Label "Scheduled". GO live path stubbed behind `METROLINX_API_KEY`. | No free same-day RT feed exists for either agency. |
| Road traffic | Arc-length metres + IDM-lite car-following + right-lane offset on existing osmnx routes. | Real separation/queues/no-teleport; standard physics. |
| Vehicle layers | One-time layer creation, `data:{length}` + mutated typed arrays, dot-LOD + viewport cull. | 60 fps with ~1000–1500 glTF instances over heavy tiles. |

**Honesty contract:** tiles show Google attribution (mandatory). Transit is labeled **"Scheduled (from published GTFS timetables) — not GPS."** Only a real GO GTFS-RT path may ever say "Live". Traffic physics = deterministic IDM (say so); AI = policy compiler / residents / autopilot.

---

## 1. Photoreal tiles integration (copy-ready)

### 1a. Packages — verify only (already installed, versions must match)
```bash
cd frontend
npm ls @deck.gl/geo-layers @loaders.gl/3d-tiles @loaders.gl/tiles
# expect: @deck.gl/geo-layers 9.4.2, @loaders.gl/3d-tiles 4.5.5, @loaders.gl/tiles 4.5.5
# if drifted: npm i @deck.gl/geo-layers@9.4.2 @loaders.gl/3d-tiles@4.5.5 @loaders.gl/tiles@4.5.5
```
Mixing loaders.gl majors → `type cmpt` render errors. Keep MapLibre installed (fallback needs it).

### 1b. Backend token endpoint — `backend/app/routers/tiles.py`
```python
import os
from fastapi import APIRouter

router = APIRouter()

@router.get("/api/tiles-token")
def tiles_token():
    tok = os.environ.get("CESIUM_ION_TOKEN", "")
    return {"token": tok, "assetId": 2275207, "enabled": bool(tok)}
```
Register in `backend/app/main.py` (or wherever routers mount): `app.include_router(tiles.router)`. `enabled:false` → frontend auto-falls back.

### 1c. Photoreal scene — `frontend/src/components/PhotorealMap.tsx`
```tsx
import { useCallback, useMemo, useRef, useState } from 'react';
import DeckGL from '@deck.gl/react';
import { MapView, AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { CesiumIonLoader } from '@loaders.gl/3d-tiles';

const INITIAL_VIEW_STATE = {
  longitude: -79.672, latitude: 43.447, zoom: 16.5,
  pitch: 62, bearing: -22, minZoom: 2, maxZoom: 24,
};
const GOOGLE_3D_TILES_ASSET = 2275207;
const ION_TILESET_URL = `https://assets.cesium.com/${GOOGLE_3D_TILES_ASSET}/tileset.json`;

const lighting = new LightingEffect({
  ambient: new AmbientLight({ color: [255, 250, 244], intensity: 1.3 }),
  sun: new DirectionalLight({ color: [255, 240, 220], intensity: 1.6, direction: [1, 0.4, -0.85] }),
});

export default function PhotorealMap({ token }: { token: string }) {
  const [credits, setCredits] = useState('');
  const [viewState, setViewState] = useState(INITIAL_VIEW_STATE);
  const [sse, setSse] = useState(16);            // raise to 24 during camera flights
  const creditsRef = useRef('');

  const onTraversalComplete = useCallback((selectedTiles: any[]) => {
    const uniq = new Set<string>();
    for (const tile of selectedTiles) {
      const c = tile?.content?.gltf?.json?.asset?.copyright;
      if (c) c.split(';').forEach((s: string) => uniq.add(s.trim()));
    }
    const next = [...uniq].filter(Boolean).join('; ');
    if (next && next !== creditsRef.current) { creditsRef.current = next; setCredits(next); }
    return selectedTiles;
  }, []);

  const tiles = useMemo(() => new Tile3DLayer({
    id: 'google-photoreal',
    data: ION_TILESET_URL,
    loader: CesiumIonLoader,
    loadOptions: {
      'cesium-ion': { accessToken: token, assetId: GOOGLE_3D_TILES_ASSET },
      tileset: {
        maximumScreenSpaceError: sse,
        memoryAdjustedScreenSpaceError: true,
        maximumMemoryUsage: 400,
        onTraversalComplete,
      },
    },
    operation: 'terrain+draw',   // writes depth -> vehicles occlude correctly
  }), [token, onTraversalComplete, sse]);

  const vehicleLayers = useVehicleLayers(viewState);  // §3 — the ported step() layers

  return (
    <div className="absolute inset-0">
      <DeckGL
        views={new MapView({ id: 'main', controller: { minPitch: 0, maxPitch: 82, inertia: 500 } })}
        viewState={viewState}
        onViewStateChange={(e: any) => setViewState(e.viewState)}
        effects={[lighting]}
        layers={[tiles, ...vehicleLayers]}     // tiles FIRST, vehicles AFTER
        parameters={{ depthTest: true }}
      />
      <div style={{ position:'absolute', bottom:4, left:8, right:8, textAlign:'right',
        font:'11px/1.3 system-ui', color:'rgba(255,255,255,0.85)',
        textShadow:'0 1px 2px rgba(0,0,0,0.9)', pointerEvents:'none' }}>
        {credits || 'Data: Google'}
      </div>
    </div>
  );
}
```
Rules: tiles `operation:'terrain+draw'`; vehicles plain `draw` with `parameters:{depthTest:true}` (already set); never `operation:'terrain'` on vehicles; tiles first in array. Vehicles sit at z=0 — Oakville is near-flat so float/sink is acceptable; terrain-height sampling is optional polish, **do not spend time on it**.

### 1d. Scene switch + OSM fallback — `frontend/src/components/Scene.tsx`
```tsx
import { useEffect, useState } from 'react';
import MapView from './MapView';
import PhotorealMap from './PhotorealMap';

export default function Scene() {
  const [cfg, setCfg] = useState<{ enabled: boolean; token: string } | null>(null);
  useEffect(() => {
    fetch('/api/tiles-token').then(r => r.json())
      .then(d => setCfg({ enabled: !!d.enabled, token: d.token || '' }))
      .catch(() => setCfg({ enabled: false, token: '' }));
  }, []);
  if (!cfg) return <div className="absolute inset-0" style={{ background: '#0b0d10' }} />;
  return cfg.enabled ? <PhotorealMap token={cfg.token} /> : <MapView />;
}
```
Render `<Scene/>` where `<MapView/>` renders today. Belt-and-suspenders: in `PhotorealMap`, count `onTileError`; after ~8 consecutive ion errors, lift a callback that re-renders `<MapView/>`.

### 1e. Attribution — mandatory, do not skip
The `onTraversalComplete` copyright overlay (bottom-right) is a licence requirement regardless of auth path. Also add "Imagery © Google / Cesium ion" to the Evidence panel.

### 1f. Perf knobs
`maximumScreenSpaceError` is the master dial: 16 default (crisp-ish), bump to ~24 during boot/autopilot camera flights then ease back; `memoryAdjustedScreenSpaceError:true`; `maximumMemoryUsage` 300–500 MB; `minZoom≈2` so fly-in doesn't request the planet. If frames drop, **cut vehicle count before touching SSE** — tiles are what judges came to see.

---

## 2. Transit — Scheduled positions (chosen approach)

**No free same-day GTFS-RT exists.** Oakville Transit realtime is a closed Clever Devices vendor app (no public GTFS-RT; TransSee is an unofficial scraper — do not use). GO/Metrolinx has GTFS-RT but the key is manual approval up to 10 business days — cannot land before deadline. **Ship schedule-based positions from the real published timetable.** This is real agency data, honest, offline-capable.

### 2a. Must re-parse the raw feed
`data/gtfs_oakville.json` lacks `stop_times`/`trips`/`calendar`. Build an index from `data/raw/gtfs_oakville/` (confirmed present: trips, stop_times, shapes, calendar, calendar_dates, stops — all `.txt`). Both `stop_times.txt` and `shapes.txt` carry `shape_dist_traveled` → clean interpolation.

**Two verified gotchas handled in code:** (1) the first stop_time of each trip has a **blank** `shape_dist_traveled` → treat as `0.0`; (2) GTFS times can exceed `24:00:00` → parse as raw seconds-after-midnight (never a time lib that rejects hour 24+), and also test `now_sec + 86400` for after-midnight trips.

**Verified calendar:** window `2026-11-01 → 2026-12-26`; weekday service_id `1_merged_2780045`, Sat `2_merged_2780047`, Sun `3_merged_2780046`; apply `calendar_dates.txt` exceptions (e.g. Dec 25 removed).

### 2b. One-time index builder — `data/raw/build_realtime_schedule.py`
Emits `data/gtfs_schedule_index.json` with `{services, exceptions, trips, shapes, timetable}`. Full code is in `research/real-transit.md §2b` — copy verbatim. Run once:
```bash
python data/raw/build_realtime_schedule.py   # -> data/gtfs_schedule_index.json
```

### 2c. Runtime — `backend/app/transit/scheduled_positions.py`
Full code in `research/real-transit.md §2c`. Algorithm:
1. Active `service_id`(s) for Toronto-local now from calendar + exceptions.
2. For each trip on an active service, read real `stop_times` as `(dep_sec, dist_m)` (first = 0).
3. If now ∈ [first, last] departure, binary-search surrounding stop_times, linearly interpolate distance-by-time.
4. Map distance onto the trip's real shape (`shape_dist_traveled`) → lat/lon; bearing from the local segment.
5. Emit `source:"scheduled"`. <50 ms.

Expose `GET /api/transit/vehicles` → `vehicle_positions()`. Add router + register. Frontend polls every 1–2 s and feeds a layer (bearing→heading, color by route/mode).

### 2d. GO trains
Same method: download GO static GTFS, run the identical builder, filter to Lakeshore West (Oakville/Bronte/Clarkson GO). Same `scheduled` label. **Cut candidate** — Oakville buses alone satisfy the "real transit" story; add GO only if time remains after §4 step 5.

### 2e. Live stub (do not block on it) — `backend/app/transit/go_realtime.py`
Gated on `METROLINX_API_KEY`; returns `[]` when absent → caller uses scheduled. Full code in `research/real-transit.md §1b`. Only this path may set `source:"live"`.

### 2f. Labeling chip (rubric evidence)
Map legend: **"Vehicle positions: Scheduled (from published GTFS timetables), updated to local time. Not GPS."** Never show on-time/delayed badge in scheduled mode.

---

## 3. Realistic road traffic (copy-ready, ports into vehicle layers)

Root cause of the current fake look: `cum` is in **degrees**, `v.t += SPEED_UPS*dt` is uncalibrated "degrees/sec", zero vehicle interaction (cars on the same route key overlap exactly), and `t % total` teleports. Fix = arc-length **metres** + real `v_mps` + car-following + recycle. Full code in `research/road-traffic.md §2–7`; summary of the drop-ins:

### 3a. Build in metres (§2)
Replace the build effect so each `Vehicle` has `cumM[]`, `totalM`, `s` (metres), `vMps`, `baseMps`, `seg[].right` (lane offset), `routeKey`, `dir`. `FREEFLOW_MPS`: car 12.5, bus 9.0, go 22.0, bike 4.5, walk 1.35. Seed `s` randomly along the route (no origin clumping) and jitter `baseMps` ±15%.

### 3b. Right-lane offset (§1)
`rightUnitDeg(dLng,dLat)` → 2.4 m to the right of heading, using separate lat/lng metre scales (`M_PER_DEG_LAT=111320`, `M_PER_DEG_LNG=111320·cos43.45°`). Oncoming + same-direction traffic separate into lanes, Canada-correct. Geometric only — do not claim lane-accurate.

### 3c. `pointAt` rewrite (§3)
Binary-search segment by `cumM`, interpolate, add precomputed `seg.right` offset; heading from the **segment** (not f-interpolated delta) → kills join jitter.

### 3d. IDM-lite car-following (§4)
Per frame: group by `routeKey|dir`, sort by `s`, each vehicle `aCmd = A_MAX(1-(v/base)^4)` minus braking term from dynamic desired gap `sStar` to its leader; buses get bigger gap; end-of-route stop-line brake within 40 m. O(n log n) over tiny groups, <1 ms for 1500. Skip full intersection arbitration (visual-only is enough); the grid-node reservation model is a **cut-first** extra.

### 3e. No teleport (§6)
`wrapOrRecycle`: recycle at origin (resident home = city edge), not modulo mid-screen.

### 3f. Time-of-day (§5)
One `hour` scalar → `demand` (visibleCount, twin peaks 8/17.5), `todFactor` (congestion slows free-flow), `reverseShare` (AM/PM direction). Flip `dir` only at band change and set `v.s = v.totalM - v.s` so no jump. Auto-advance `hour` for a cinematic loop during the pitch.

### 3g. 60 fps (§7) — the three levers that matter
1. Create the 3 mesh `ScenegraphLayer`s **once**; never `new` them per frame.
2. Feed `data:{length:count}` + **mutated `Float64Array` positions / `Float32Array` yaw / `Uint8Array` color**, accessors by `index`; bump one integer `updateTriggers` epoch. Kills per-frame GC of 1500 row objects.
3. Dot-LOD: `ScatterplotLayer` when `zoom < 15.3`, meshes when closer; viewport-cull offscreen vehicles (still integrate `s`, just don't render).

This is the body of `useVehicleLayers(viewState)` referenced by `PhotorealMap`. Same logic feeds the MapLibre fallback (the layers are overlay-agnostic — just the mount differs: standalone DeckGL vs MapboxOverlay).

---

## 4. Build order — HARD STOP 4:00 PM

Commit + push after every step. Each step ends with a working demo.

| # | Time box | Step | Done = |
|---|---|---|---|
| 1 | now–+30m | Backend `tiles.py` + register; `Scene.tsx`; swap `<MapView/>`→`<Scene/>`. | Photoreal Oakville renders; no-token path shows old MapLibre scene. |
| 2 | +30–+55m | `PhotorealMap.tsx` with tiles + attribution + perf knobs. Confirm occlusion w/ a couple test cars. | Buildings occlude cars; Google credit visible; 60 fps empty. |
| 3 | +55m–+1h45 | Traffic rewrite §3a–3e into `useVehicleLayers` (arc-length, lane offset, IDM, recycle). Works in BOTH Photoreal + fallback. | Lanes, platoons, queues, zero overlap, no teleport. |
| 4 | +1h45–+2h15 | Perf pass §3g (once-layers, typed arrays, dot-LOD + cull). | Steady 60 fps with ~1000–1500 vehicles over tiles. |
| 5 | +2h15–+3h00 | Transit: run `build_realtime_schedule.py`; add `scheduled_positions.py` + `/api/transit/vehicles`; frontend poll + bus layer + legend chip. | Real Oakville buses moving on real routes, labeled "Scheduled". |
| 6 | +3h00–+3h30 | Time-of-day §3f (hour scalar, demand/congestion/direction) wired to a clock/slider. | Rush-hour density + reverse flow reads on screen. |
| 7 | +3h30–+4h00 | Integration + polish: camera fly-in bumps SSE to 24; demo-cache any new API calls; screenshot + ruthless critique; bug-fix. | Full scripted demo runs start→finish, offline-safe. |

### Cut order if behind (first to go at top)
1. GO train scheduled positions (§2d) — Oakville buses alone carry the transit story.
2. Grid-node intersection reservation (§3d option 2) — visual-only following is enough.
3. Terrain-height z-sampling for vehicles (§1c) — Oakville is flat.
4. Time-of-day direction reversal (§3f) — keep AM-only density if needed.
5. Dot-LOD/cull (§3g.3) — only if frames already hold; otherwise it's a keep.

### Never cut
Photoreal tiles + fallback switch; vehicles-on-top with correct occlusion; arc-length car-following (steps 3–4); scheduled Oakville buses + "Scheduled/not GPS" label + Google attribution.

---

## 5. Honesty / pitch notes (rubric)
- Tiles: "Google Photorealistic 3D Tiles via Cesium ion" — real imagery, Google attribution shown (requirement + evidence).
- Transit: real published Oakville Transit GTFS, interpolated schedule positions, explicitly **not GPS** — defensible and shows correct real-data use.
- Traffic: real osmnx drivable shortest paths (why cars never clip buildings/water) + standard IDM car-following (Treiber/Hennecke/Helbing 2000) = deterministic physics = the "complexity" point. Lane offset is geometric — don't overclaim lane-accuracy.
- "What's AI vs math": traffic + schedule = deterministic math; AI = policy compiler, resident chat, Town Hall, Autopilot.
- $0 intact: ion token (free tier), OSM/osmnx, published GTFS — no paid API, no card.
