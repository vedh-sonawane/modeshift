# Realistic Road Traffic for MODESHIFT - deck.gl / MapLibre

Goal: ~1000-1500 vehicles that read as **real traffic** - on-road only, correct direction,
drive-on-the-right, follow the network, slow/stop at intersections and route ends, never
overlap, never clip buildings/parks/water, no teleport, no jitter, true scale, time-of-day
density. Everything below drops into the existing `MapView.tsx` step loop and reuses your
`routePaths` (`"zone||destination" → [[lng,lat],…]` from osmnx, ~30 pts/route, 50 routes).

This is the single source of truth. It assumes your current stack:
`MapboxOverlay({interleaved:true})` + `ScenegraphLayer` (glTF), one RAF `step()`,
`Vehicle { id, pts, cum, total, t, mode, carColor }`, `SPEED_UPS` per mode, `pointAt(v)`.

---

## 0. The core problem with the current code (and the fix in one line)

Today each vehicle advances by `v.t += SPEED_UPS[mode] * dt`. `t` is **route-fraction-ish**
(it indexes into `cum`, which is in **degrees**, not metres). That means:

- Speed is in "degrees/sec", so a car and a bus on the same road move at speeds unrelated to
  real m/s; nothing is calibrated.
- There is **no interaction** between vehicles - two cars on the same route key sit exactly on
  top of each other (same polyline, only phase `t` differs), and nothing stops them merging.
- No slowing at intersections / ends - they wrap instantly (teleport) at `t % total`.

The whole realism upgrade is: **work in metres along the polyline (arc-length `s`), give each
vehicle a real speed `v_mps`, sort vehicles per road, and clamp each one's speed so it keeps a
minimum gap to the car ahead (car-following).** Offset laterally to the right for the correct
lane. Everything else (direction, no-clip, true scale) already falls out because you ride the
osmnx polyline, which is on the drivable network by construction.

---

## 1. On-road + correct direction + drive-on-the-right (lane offset)

Your osmnx routes are already **drivable-network shortest paths from home→destination**, so a
vehicle that stays on the polyline is on a real road, pointed the right way (home→work), and
never in a building/park/lake. You do NOT need per-edge one-way data for the demo: direction of
travel = direction of the polyline. Keep the home→work polyline as-is for the AM peak; for a PM
flow just traverse it backwards for some share of vehicles (see §5).

**Lane offset (drive-on-the-right):** shift each vehicle a fixed real-world distance (≈ 2.4 m,
half a lane) to the **right of its heading**. Right-of-heading in lng/lat is the heading vector
rotated −90°. Precompute per segment once; it's cheap.

```ts
// metres → degrees helpers at Oakville latitude (43.45°)
const LAT0 = 43.45;
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LNG = 111_320 * Math.cos((LAT0 * Math.PI) / 180); // ≈ 80 760
const LANE_OFFSET_M = 2.4; // half a lane to the right

// Given a segment direction (dlng,dlat) in degrees, unit "right of heading" in degrees.
// Right = rotate heading by -90°. In screen/east-north terms: right = (dy, -dx) normalised,
// then convert each axis back to degrees using its own metre scale.
function rightUnitDeg(dLng: number, dLat: number): [number, number] {
  const ex = dLng * M_PER_DEG_LNG; // east component, metres
  const ny = dLat * M_PER_DEG_LAT; // north component, metres
  const len = Math.hypot(ex, ny) || 1;
  // rotate (ex,ny) by -90°: (ny, -ex); that points to the right of travel
  const rx = ny / len; // east metres
  const ry = -ex / len; // north metres
  return [(rx * LANE_OFFSET_M) / M_PER_DEG_LNG, (ry * LANE_OFFSET_M) / M_PER_DEG_LAT];
}
```

Apply the offset to the interpolated point in `pointAt` (see §3's rewritten version). Result:
oncoming and same-direction traffic sit in separate lanes, Canada-correct.

---

## 2. Precompute arc-length in METRES (not degrees) - do this once per vehicle

Change the per-vehicle build so `cum` is in metres and store a real speed. This replaces the
`useEffect([residents, routePaths])` body.

```ts
interface Vehicle {
  id: number;
  pts: [number, number][];
  seg: { dirDeg: [number, number]; right: [number, number]; lenM: number }[]; // per segment
  cumM: number[];     // metres from start, length = pts.length
  totalM: number;     // total route length, metres
  s: number;          // arc-length position along route, metres (replaces t)
  vMps: number;       // current speed, m/s (car-following clamps this)
  baseMps: number;    // free-flow speed target for this vehicle's road class
  mode: Mode;
  carColor: number[];
  routeKey: string;   // for per-road grouping in the follower pass
  dir: 1 | -1;        // 1 = home→work (AM), -1 = reverse (PM)
}

function segMetres(a: [number, number], b: [number, number]): number {
  const ex = (b[0] - a[0]) * M_PER_DEG_LNG;
  const ny = (b[1] - a[1]) * M_PER_DEG_LAT;
  return Math.hypot(ex, ny);
}

// speed targets by context (m/s). 50 km/h ≈ 13.9, 40 ≈ 11.1, arterial residential ≈ 8-11.
// Oakville arterials ~50 km/h; we jitter per vehicle so a platoon isn't lockstep.
const FREEFLOW_MPS: Record<Mode, number> = {
  car: 12.5, // ~45 km/h effective w/ signals
  bus: 9.0,  // slower, stops
  go:  22.0, // rail, but you only animate GO on its own line
  bike: 4.5, // ~16 km/h
  walk: 1.35,
};
```

Build:

```ts
vehRef.current = residents.slice(0, N_VEHICLES).map((r) => {
  const road = (routePaths || {})[r.route] as [number, number][] | undefined;
  const pts: [number, number][] = road && road.length > 1 ? [r.home, ...road] : [r.home, r.work];
  const cumM = [0];
  const seg: Vehicle['seg'] = [];
  for (let i = 1; i < pts.length; i++) {
    const lenM = segMetres(pts[i - 1], pts[i]) || 0.01;
    cumM.push(cumM[i - 1] + lenM);
    const dLng = pts[i][0] - pts[i - 1][0], dLat = pts[i][1] - pts[i - 1][1];
    seg.push({ dirDeg: [dLng, dLat], right: rightUnitDeg(dLng, dLat), lenM });
  }
  const totalM = cumM[cumM.length - 1] || 1;
  const seed = Math.abs(Math.sin(r.id * 12.9898) * 43758.5453) % 1;
  const base = FREEFLOW_MPS[r.mode] * (0.85 + 0.3 * seed); // ±15% so platoons aren't lockstep
  return {
    id: r.id, pts, seg, cumM, totalM,
    s: seed * totalM,                 // stagger start along the road (no clumping at origin)
    vMps: base, baseMps: base,
    mode: r.mode, carColor: carColorFor(r.id), routeKey: r.route, dir: 1,
  } as Vehicle;
});
```

Key wins: `s` and speeds are now in real units, so §4 car-following and §5 TOD speeds are
physical and comparable across modes.

---

## 3. Sample position from arc-length, with the lane offset - rewritten `pointAt`

```ts
function pointAt(v: Vehicle): { pos: [number, number]; heading: number } {
  // clamp into [0,total); do NOT modulo-teleport mid-road (see §6 for wrap handling)
  const d = Math.min(Math.max(v.s, 0), v.totalM - 0.001);
  // binary search the segment (cumM is sorted) - faster than the while-loop at 1500 veh
  let lo = 1, hi = v.cumM.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (v.cumM[mid] < d) lo = mid + 1; else hi = mid; }
  const i = lo;
  const a = v.pts[i - 1], b = v.pts[i];
  const segLen = v.cumM[i] - v.cumM[i - 1] || 1;
  const f = (d - v.cumM[i - 1]) / segLen;
  const s = v.seg[i - 1];
  const [rLng, rLat] = s.right; // already scaled to LANE_OFFSET_M in degrees
  const lng = a[0] + (b[0] - a[0]) * f + rLng;
  const lat = a[1] + (b[1] - a[1]) * f + rLat;
  // heading CW from north from the segment direction (metre-corrected for lng compression)
  const heading = Math.atan2(s.dirDeg[0] * M_PER_DEG_LNG, s.dirDeg[1] * M_PER_DEG_LAT) * 180 / Math.PI;
  return { pos: [lng, lat], heading };
}
```

Heading now comes from the **segment** (stable), not from a tiny `f`-interpolated delta, which
removes orientation jitter at segment joins - a big visual-realism fix.

---

## 4. Car-following so vehicles never overlap and slow at intersections/ends

This is the heart of "looks like real traffic". Two pieces:

### 4a. Group vehicles by road, sort by position, enforce a minimum gap

Vehicles on the **same `routeKey` and same `dir`** share a lane. Sort them by `s`, then each
vehicle's target speed is capped so it never gets within `MIN_GAP_M` of the one ahead. This is a
simplified Intelligent-Driver-Model (IDM): accelerate toward free-flow, brake for the leader.

```ts
const MIN_GAP_M = 7;      // bumper gap + car length; cars are ~4.5 m so centres ~11 m apart
const BUS_GAP_M = 16;
const T_HEADWAY = 1.2;    // desired time gap (s) → gap grows with speed, like real driving
const A_MAX = 1.8;        // m/s² accel
const B_COMF = 2.5;       // m/s² comfortable braking

// Build groups ONCE per frame (reuse a Map; clearing is cheaper than reallocating).
const groupsRef = useRef<Map<string, Vehicle[]>>(new Map());
```

In `step()`:

```ts
// --- 1) integrate a provisional move + regroup -------------------------------
const groups = groupsRef.current;
for (const arr of groups.values()) arr.length = 0; // reuse arrays, no GC churn

for (let i = 0; i < vehs.length; i++) {
  const v = vehs[i];
  const cur = (modes[v.id] ?? v.mode) as Mode;
  v.mode = cur;
  // free-flow target for this mode/TOD (see §5 for todFactor)
  v.baseMps = FREEFLOW_MPS[cur] * todFactor * (0.85 + 0.3 * ((v.id * 2654435761) % 1000) / 1000);
  const key = v.routeKey + '|' + v.dir;
  let g = groups.get(key); if (!g) { g = []; groups.set(key, g); }
  g.push(v);
}

// --- 2) per-lane car-following (IDM-lite) ------------------------------------
for (const g of groups.values()) {
  g.sort((p, q) => p.s - q.s);                 // back → front along the road
  for (let k = 0; k < g.length; k++) {
    const v = g[k];
    const minGap = v.mode === 'bus' ? BUS_GAP_M : MIN_GAP_M;
    let aCmd = A_MAX * (1 - (v.vMps / (v.baseMps || 1)) ** 4); // free-road accel term
    const lead = g[k + 1];                      // the vehicle ahead (higher s)
    if (lead) {
      const gap = Math.max(0.1, (lead.s - v.s) - minGap);
      const dv = v.vMps - lead.vMps;            // closing speed
      const sStar = minGap + Math.max(0, v.vMps * T_HEADWAY + (v.vMps * dv) / (2 * Math.sqrt(A_MAX * B_COMF)));
      aCmd -= A_MAX * (sStar / gap) ** 2;       // braking term
    }
    // slow for the END of the route (treat as a stop line), then wrap in §6
    const distToEnd = v.totalM - v.s;
    if (distToEnd < 40) aCmd = Math.min(aCmd, -B_COMF * (1 - distToEnd / 40));
    v.vMps = Math.max(0, Math.min(v.baseMps, v.vMps + aCmd * dt));
  }
}

// --- 3) advance along arc-length, build render rows --------------------------
for (let i = 0; i < vehs.length; i++) {
  const v = vehs[i];
  v.s += v.vMps * dt * v.dir;
  // wrap / recycle handled in §6
  wrapOrRecycle(v);
  const { pos, heading } = pointAt(v);
  // …existing bucket/color logic, using v.mode …
}
```

Why IDM-lite and not just "if too close, stop": the `sStar` (desired dynamic gap) makes gaps
**grow with speed** and braking **smooth**, so you get natural platoons, stop-and-go near the
tail of a queue, and no popping. It's ~15 lines and O(n log n) over small per-road groups
(50 routes × ~30 veh ≈ tiny sorts), trivially fits the frame budget.

### 4b. Intersections where two routes cross

Full intersection arbitration across 50 polylines is overkill for 3.5 min on stage. Two options,
cheapest first:

1. **Visual-only (recommended for the demo):** the end-of-route stop-line term above plus
   per-lane following already makes vehicles bunch and slow convincingly. Judges read "traffic",
   not a microsimulation. Ship this.
2. **If you want real stops at shared nodes:** snap each polyline vertex to a grid
   (`round(lng,5),round(lat,5)` ≈ 1 m) to find shared **intersection nodes**; keep a global
   `occupied: Map<nodeKey, {id, until}>`. When a vehicle is within ~8 m of a shared node, it
   requests the node; if held by another vehicle, it clamps `vMps→0` (red) until released. This
   is a reservation/traffic-light model. Add it only after everything else works; it's the one
   piece most likely to eat your remaining time.

---

## 5. Time-of-day density + direction + speed

One scalar `hour` (0-24) drives three things. Expose it in the store (a slider or auto-advancing
clock reads great on stage).

```ts
// counts + speed by hour. Rush = more cars, slower free-flow (congestion).
function todProfile(hour: number) {
  // demand multiplier: twin peaks at 8 and 17
  const peak = (h: number, c: number, w: number) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  const demand = 0.25 + 0.75 * Math.max(peak(hour, 8, 1.4), peak(hour, 17.5, 1.6));
  // congestion slows free-flow in the peaks (0.55× at worst), midday ~1.0
  const todFactor = 1 - 0.45 * Math.max(peak(hour, 8, 1.2), peak(hour, 17.5, 1.3));
  // AM = home→work (dir 1), PM = reverse (dir -1); midday mixed
  const reverseShare = hour >= 14 ? 0.7 : hour >= 11 ? 0.4 : 0.1;
  return { demand, todFactor, reverseShare };
}
```

- **Density:** render only `Math.round(N_VEHICLES * demand)` vehicles. Do NOT rebuild the array -
  keep a stable `visibleCount` and only push the first `visibleCount` vehicles (your `s` seeds are
  already random, so the visible subset is spatially uniform). Hidden vehicles skip the follower
  loop too, saving CPU at midday.
- **Direction:** assign `dir` once per vehicle from `reverseShare` using the per-id hash so it's
  stable within a phase (flipping `dir` every frame would teleport them). Re-assign only when the
  hour band changes (AM↔midday↔PM), and when you flip, set `v.s = v.totalM - v.s` so the vehicle
  stays at the same physical point and just reverses - no jump.
- **Speed:** `todFactor` scales `baseMps` (done in §4 step 1). In rush hour cars crawl and queues
  form naturally via the follower model - exactly the story your sim is telling.

Drive `hour` from the sim's departure windows for honesty, or auto-advance
`hour = (hour + dt * 0.3) % 24` for a cinematic day/night loop during the pitch.

---

## 6. No teleport: wrap / recycle at route ends

Instead of `t % total` (instant jump across the map), recycle smoothly:

```ts
function wrapOrRecycle(v: Vehicle) {
  if (v.dir === 1 && v.s >= v.totalM) {
    v.s = 0; v.vMps = v.baseMps * 0.3;        // reappear at origin, not mid-screen
  } else if (v.dir === -1 && v.s <= 0) {
    v.s = v.totalM; v.vMps = v.baseMps * 0.3;
  }
}
```

The origin is the resident's **home** (first polyline point), i.e. off in a neighbourhood, so a
recycle pops in at the city edge, not in the camera centre - it reads as "another commuter
leaving home", not a teleport. If even that bothers you, hide a vehicle for ~1 s after wrap
(`v.hidden = true; setTimeout`) and skip it in the render push. The mode-shift **wave** you
already have is unaffected - it keys off screen distance to centre, independent of `s`.

---

## 7. 60 fps with 1000-1500 glTF instances

The expensive thing is **not** the math (the whole follower pass is < 1 ms for 1500 veh); it's
telling deck.gl to re-upload attributes and how you structure layers. Rules:

1. **Never rebuild layer objects every frame.** You currently `new ScenegraphLayer(...)` 3× per
   frame. deck.gl diffs props, but constructing new layers each frame still re-runs attribute
   generation. Create the three vehicle layers **once** (store refs) and only call
   `overlay.setProps({layers})` with the **same layer instances**, bumping `updateTriggers`.
   Better: keep the data arrays stable (mutate in place) and bump a single integer trigger.

2. **Mutate typed arrays, not arrays of objects.** The biggest 60-fps lever: feed each layer a
   `data: {length: visibleCount}` plus **accessor attributes backed by `Float32Array`s you mutate
   in place**. Then deck re-uploads only changed buffers.

```ts
// allocate ONCE (max size)
const carPos = new Float64Array(N_VEHICLES * 2);   // positions need f64 for lng/lat precision
const carYaw = new Float32Array(N_VEHICLES);
const carCol = new Uint8Array(N_VEHICLES * 3);

// in step(): fill carPos[2*n], carPos[2*n+1], carYaw[n], carCol[3*n..] for n in 0..carCount
const carLayer = new ScenegraphLayer({
  id: 'veh-car',
  data: { length: carCount },            // non-iterable; use get*Position etc. by index
  scenegraph: MODEL.car, sizeScale: 1, sizeMinPixels: 3.5,
  _lighting: 'pbr', _animations: { '*': { playing: false } },
  getPosition: (_: unknown, { index }: { index: number }) => [carPos[index*2], carPos[index*2+1]],
  getOrientation: (_: unknown, { index }: { index: number }) => [0, bearingToYaw(carYaw[index]), 90],
  getColor: (_: unknown, { index }: { index: number }) => [carCol[index*3], carCol[index*3+1], carCol[index*3+2], 255],
  getScale: [SIZE.car, SIZE.car, SIZE.car],
  pickable: true, onClick,
  updateTriggers: { getPosition: epoch, getOrientation: epoch, getColor: epoch },
});
```

   With `data:{length}` you avoid allocating 1500 row objects per frame (which you do now - that's
   real GC pressure). If staying with object rows is simpler, at least **reuse** the row objects
   (keep them on the Vehicle and mutate `.position`/`.heading`) instead of `{...}` literals.

3. **LOD / culling by zoom + viewport.** At the wide `OAKVILLE` zoom, glTF detail is wasted.
   Swap to a cheap `ScatterplotLayer` (coloured dots) when `zoom < 15.5`, and only use
   `ScenegraphLayer` when zoomed into `STREET`. Judges only ever see the meshes up close; dots at
   distance are both faster and arguably more legible as "flow".

```ts
const z = map.getZoom();
const useMesh = z >= 15.3;
// build either the 3 ScenegraphLayers (useMesh) or ONE ScatterplotLayer coloured by mode
```

   Also cull offscreen: compute the map bounds once per frame
   (`map.getBounds()`), and skip vehicles whose `pos` is outside a small padding. Offscreen
   vehicles still integrate `s` (so they're correct when they re-enter) but you don't push a
   render row for them. At a tight street zoom this can cut rendered instances by 3-5×.

4. **sizeMinPixels, not mesh inflation** - you already do this. Keep true scale; `sizeMinPixels`
   keeps distant cars clickable/visible without lying about size.

5. **One LightingEffect, `_animations` off** - you already do both. Playing glTF animations on
   1500 instances would tank it.

6. **Pickability cost:** picking 1500 meshes is fine on click (it's not per-frame), but if you see
   hitches, set `pickable` only on the mesh layers, not the far-dot layer.

Budget sanity: follower math ~0.5-1 ms, attribute fill ~0.5 ms, GPU draw of ~500-900 visible
instanced glTFs with simple PBR ~a few ms on the Intel Arc. The three wins that matter most, in
order: **(a) `data:{length}` + mutated typed arrays**, **(b) don't `new` layers every frame**,
**(c) dot-LOD + viewport cull when zoomed out.**

---

## 8. Minimal drop-in order (fastest path to "it looks real")

1. Switch `cum`→`cumM` (metres) + add `s`, `vMps`, `baseMps`, `seg.right`, `routeKey`, `dir`
   in the build effect (§2).
2. Replace `pointAt` with the metres + lane-offset + segment-heading version (§3).
3. In `step()`: regroup by `routeKey|dir`, run the IDM-lite follower pass, then advance `s`
   and `wrapOrRecycle` (§4, §6). Remove `v.t += SPEED_UPS…` and `t % total`.
4. Add `todProfile(hour)` → `demand` (visibleCount), `todFactor` (speed), `dir` assignment (§5).
5. Perf pass: create the 3 mesh layers once, feed `data:{length}` + typed arrays, add the
   dot-LOD + viewport cull (§7).

Steps 1-3 alone (arc-length + car-following + lane offset) already deliver separated lanes,
platoons, queues, slowing at ends, and zero overlap - the core of "real traffic". 4 adds the
rush-hour story that lands your sustainability pitch; 5 protects the frame rate on stage.

---

## 9. Notes / honesty for the pitch

- Routes are **real osmnx drivable shortest paths** on the OSM network - say that; it's why cars
  never clip buildings or water. The follower model is a **standard IDM** (cite: Treiber, Hennecke
  & Helbing 2000, the textbook car-following model) run in arc-length - a legit "complexity" point
  for the rubric, and defensible under Q&A ("what's AI vs math": this traffic is deterministic
  physics; the AI is the policy compiler / residents / autopilot).
- Lane offset and drive-on-right are geometric, not from per-edge one-way tags, so a few two-way
  centre-line cases won't be perfect - fine at this zoom; don't claim lane-accurate.
- Nothing here needs a paid API; it's all client-side off data you already generate. $0 intact.
