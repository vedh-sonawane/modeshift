# Traffic Realism for MODESHIFT - rendering ~800-1500 vehicles as REAL traffic

Goal: Apple-Maps-3D-flyover-at-golden-hour realism. The failure right now is a **swarm of identical upscaled toys**. Fix = true real-world scale + no overlap + realistic speed + realistic color distribution + encode mode via vehicle TYPE, not tint. Everything below is concrete and tuned to the model unit lengths you gave: **car model = 4.21 units long, bus = 157 units, train car = 115 units**, all with **+Z forward, +Y up**.

---

## 0. The single biggest fix: STOP upscaling for visibility

deck.gl `ScenegraphLayer` with `coordinateSystem: COORDINATE_SYSTEM.LNGLAT` (the default) renders the model in **meters on the ground**. `sizeScale` and `getScale` are plain multipliers on the model's native units. So the rule is:

> Set scale so the model's length in units maps to the vehicle's real length in meters. **Never** inflate it so distant cars read better - that is exactly what makes it look like toys. Instead keep true scale and solve far-away visibility with `sizeMinPixels` (a pixel floor that does NOT distort near vehicles) + camera/lighting, not by growing the mesh.

### `ScenegraphLayer` API facts (current deck.gl v9)
- `coordinateSystem` default `LNGLAT` → **1 world unit after scaling = 1 meter on the ground**.
- `sizeScale` - number, default `1`. Global multiplier applied to every instance's geometry.
- `getScale` - accessor, default `[1,1,1]`. Per-axis, per-object scale `[x,y,z]`. Multiplies on top of `sizeScale`.
- `sizeMinPixels` - default `0`. **Minimum size in pixels for one unit of the scene.** This is the far-away-visibility lever. Use it instead of upscaling the mesh.
- `sizeMaxPixels` - default `MAX_SAFE_INTEGER`. Clamp so a car doesn't balloon when you zoom way in.
- `getOrientation` - accessor, default `[0,0,0]`. **vec3 of Euler angles `[pitch, yaw, roll]` in DEGREES.** Heading along the road = `yaw`.
- `getPosition` - default `d => d.position`, `[lng, lat, z]` (z in meters).
- `getColor` - default `[0,0,0,255]`, RGBA 0-255. This TINTS the glTF. For PBR-textured liveries, prefer white/near-white so textures show; use color only for untextured/solid-paint models.
- `getTranslation` - default `[0,0,0]`, offset `[x,y,z]` in **meters** from the position. Useful to lift a model so wheels sit on the road (z) instead of clipping.
- `_lighting` - `'flat'` (default) or `'pbr'`. **Use `'pbr'`** for golden-hour realism so vehicles pick up the sun direction; set the deck.gl `LightingEffect` with a warm directional sun low on the horizon.

### Exact scale math for your models

`real_length_m = model_units × sizeScale × getScale_z`. Target real lengths: car 4.5 m, city bus 12.0 m, GO bi-level coach 26.0 m.

Use **one `sizeScale` of `1`** and put the real conversion in a per-vehicle `getScale` (cleanest, since the three models have wildly different native units). Per-axis uniform scale per vehicle type:

| Vehicle | model units (len) | target length (m) | uniform scale factor | getScale |
|---|---|---|---|---|
| Car    | 4.21  | 4.5  | 4.5 / 4.21  = **1.069** | `[1.069, 1.069, 1.069]` |
| Bus    | 157   | 12.0 | 12.0 / 157  = **0.0764** | `[0.0764, 0.0764, 0.0764]` |
| Train car | 115 | 26.0 | 26.0 / 115  = **0.2261** | `[0.2261, 0.2261, 0.2261]` |

(Uniform scale assumes each model's width/height are proportioned to a real vehicle - they are for standard car/bus/train glTF. If a model looks too tall/wide, scale axes independently, but keep length driven by the table.)

Reference-point check: average passenger car ≈ 4.5 m long / 1.8 m wide / 1.5 m tall; standard transit bus ≈ 12 m; GO bi-level coach ≈ 26 m, ~5 m tall. A bus must be ~2.7× a car's length and a train coach ~5.8×. If your current scene has buses/trains SMALLER relative to cars than that, the per-model native units differ - always drive final size from the target-meters table, never a shared `sizeScale`.

```js
const TARGET_LEN_M = { car: 4.5, bus: 12.0, train: 26.0 };
const MODEL_UNITS  = { car: 4.21, bus: 157, train: 115 };
const SCALE = Object.fromEntries(
  Object.keys(TARGET_LEN_M).map(k => {
    const s = TARGET_LEN_M[k] / MODEL_UNITS[k];
    return [k, [s, s, s]];
  })
); // car ~1.069, bus ~0.0764, train ~0.2261

new ScenegraphLayer({
  id: 'vehicles-car',
  data: cars,
  scenegraph: CAR_GLTF,
  sizeScale: 1,
  _lighting: 'pbr',
  getPosition: d => d.position,            // [lng, lat, zMeters]
  getOrientation: d => [0, d.headingDeg, 0], // [pitch, yaw, roll] degrees
  getScale: () => SCALE.car,
  getColor: d => d.rgb,                      // real-world palette, see §4
  sizeMinPixels: 1.5,                        // far cars stay ~1.5px, NOT upscaled meshes
  sizeMaxPixels: 40,
  _animations: { '*': { speed: 1 } },
})
```

Why `sizeMinPixels ≈ 1.5` and not higher: at a flyover pitch you want distant cars to fade to pixels, like real aerial footage. A floor of 1-2 px keeps them from vanishing without making the fleet cartoonish. Keep it ≤ ~2.

---

## 1. Orientation / heading (so cars face where they drive)

Model convention is +Z forward. In LNGLAT, deck.gl's `yaw` rotates about the up axis; heading = bearing of the current road segment. Compute bearing from the two polyline points the vehicle is between:

```js
function bearingDeg(a, b) { // a,b = [lng,lat]
  const φ1 = a[1]*Math.PI/180, φ2 = b[1]*Math.PI/180;
  const Δλ = (b[0]-a[0])*Math.PI/180;
  const y = Math.sin(Δλ)*Math.cos(φ2);
  const x = Math.cos(φ1)*Math.sin(φ2) - Math.sin(φ1)*Math.cos(φ2)*Math.cos(Δλ);
  return (Math.atan2(y, x)*180/Math.PI + 360) % 360; // 0=N, CW
}
// getOrientation: d => [0, 90 - d.bearing, 0]  // adjust sign/offset once empirically
```
Pin the exact `yaw` offset by eye in 30 seconds: drop one car on a straight E-W road and nudge the offset until it points down the road. Keep `pitch`/`roll` at 0 (optionally tiny roll on curves for flair, not required).

---

## 2. Realistic spacing - no overlap, no clumping

Two separate problems: (a) vehicles must not interpenetrate, (b) they must not all bunch at the same phase.

### 2a. Minimum headway along a shared polyline (1-D car-following)
Treat each road/route polyline as a 1-D track; store each vehicle's arc-length position `s` (meters from the polyline start). Enforce a **minimum gap** so bumpers never overlap:

- Real jam spacing (bumper-to-bumper, stopped) ≈ **7 m per car** (5 m car + ~2 m gap) → jam density ~142 veh/km/lane. Use this as the hard floor.
- Moving, use a **speed-dependent gap** from the ~1.6 s congested time-headway rule: `gap_m = 7 + v_mps × 1.6`. At 14 m/s (50 km/h) that's ~29 m center-to-center - realistic open-road spacing.

Minimal, cheap car-following update per tick (sort vehicles on each polyline by `s`, descending; clamp each behind its leader):

```js
// vehicles on one polyline, sorted so i-1 is the leader ahead of i
const MIN_GAP = 7;                 // m, jam spacing
for (let i = 1; i < v.length; i++) {
  const desired = v[i].s + v[i].speed * dt;
  const gap = MIN_GAP + v[i].speed * 1.6;   // speed-dependent safe gap
  const maxS = v[i-1].s - gap;              // can't pass the leader's tail
  v[i].s = Math.min(desired, maxS);
  // if blocked, bleed speed toward the leader's (simple following)
  if (v[i].s < desired) v[i].speed = Math.max(0, Math.min(v[i].speed, v[i-1].speed));
  else v[i].speed = Math.min(v[i].speed + 2*dt, v[i].vmax); // gentle accel back up
}
```
This gives emergent stop-and-go: a slow/stopped leader (red light, bus at stop) makes a queue form behind it - reads instantly as *real traffic* to a human eye, which is the whole point.

If you're using deck.gl `TripsLayer`-style precomputed timestamps instead of a live sim, bake the gaps in at generation time: lay vehicles onto each polyline at `s = startOffset + k × spacing` with `spacing ≥ MIN_GAP + vmax×1.6`, and give each a start-time offset (below) so they don't march in lockstep.

### 2b. Stagger departures / phase (kill the clump)
Even with gaps, identical start times make a visible "wave front." Randomize per vehicle:
- `startOffset` = `random() × polylineLength` (vehicles spread along the whole route at t=0).
- `phase` / departure jitter = `random() × cycleTime` so loops don't resync.
- Small `vmax` jitter: `vmax = base × (0.9 + 0.2·random())` so faster cars gradually create natural gaps and overtaking pressure (queues form, then dissolve).
Blue-noise / Poisson-disc sampling of start positions along the polyline looks better than uniform random (no accidental clumps). A cheap proxy: jittered-grid (`k×spacing + random()×spacing×0.4`).

---

## 3. Realistic speed & stop-ish behaviour (work in m/s)

Convert km/h → m/s by /3.6. Target steady speeds (then let §2a modulate them):

| Context | km/h | m/s (`vmax`) |
|---|---|---|
| Local/residential street | 40 | 11.1 |
| Arterial (Trafalgar, Dundas) | 50-60 | 13.9-16.7 |
| Highway segment (QEW/403) | 100 | 27.8 |
| Local bus cruising | 30-40 (lower w/ stops) | 8.3-11.1 |
| GO train | 90-120 | 25-33 |

Stop-ish behaviour that sells realism (cheap, high payoff):
- **Signalized intersections / corridor ends:** give each a red/green phase (e.g. 60 s cycle, 40 g / 20 r). When a vehicle's `s` is within ~15 m of a red stop-line, force `speed→0`; §2a then queues the rest automatically. Release on green with gentle accel (~2 m/s²).
- **Bus dwell:** at each GTFS stop the bus holds `speed=0` for 10-20 s. Cars behind queue - looks exactly like a real bus pulling over.
- **Accel/decel limits:** clamp `|Δspeed| ≤ 2.5 m/s² · dt`. Instant speed changes are the tell-tale of fake traffic; smooth ramps read as real.
- Keep all motion in a `requestAnimationFrame` loop with real `dt` (seconds) so speed is physically correct regardless of frame rate.

---

## 4. Realistic color distribution (the look-maker)

Identical-color fleets are the #2 reason it reads as a swarm. Use the real **North American** distribution (iSeeCars 2024, 22M vehicles) for PRIVATE CARS, with concrete paint-like hex values (not pure primaries - real car paint is desaturated):

| Color | Share | Hex (realistic paint) |
|---|---|---|
| White | 26% | `#EDEDEB` (warm off-white, not `#FFFFFF`) |
| Black | 23% | `#15171A` (near-black, slight blue) |
| Gray | 23% | `#6E7277` |
| Silver | 8% | `#C7CBCE` |
| Blue | 9% | `#28415C` (muted navy) |
| Red | 7% | `#7E1C1C` → mix with `#A32020` |
| Other (green/beige/brown/etc.) | 4% | `#3C4A3A`, `#8A7A5C` |

(Global BASF 2024 is similar: white 34 / black 22 / gray 20 / silver 11 / blue 9 / red 5. Use the NA split above - it's Oakville.) Grayscale (white+black+gray+silver) ≈ 80%, matching reality; that neutral majority with ~25% colored is precisely what makes aerial traffic look believable.

Assign once at spawn via cumulative buckets:
```js
const CAR_PALETTE = [
  { p: 0.26, rgb: [237,237,235] }, // white
  { p: 0.23, rgb: [21,23,26]    }, // black
  { p: 0.23, rgb: [110,114,119] }, // gray
  { p: 0.08, rgb: [199,203,206] }, // silver
  { p: 0.09, rgb: [40,65,92]    }, // blue
  { p: 0.07, rgb: [126,28,28]   }, // red
  { p: 0.04, rgb: [60,74,58]    }, // other
];
function pickCarColor() {
  let r = Math.random(), acc = 0;
  for (const c of CAR_PALETTE) { acc += c.p; if (r <= acc) return c.rgb; }
  return CAR_PALETTE[0].rgb;
}
// add ±6 jitter per channel so no two whites are identical:
const jitter = rgb => rgb.map(c => Math.max(0, Math.min(255, c + ((Math.random()*12)|0) - 6)));
```
**Golden-hour note:** when `_lighting:'pbr'` with a warm sun, the LightingEffect already warms the paint - so keep base hexes neutral/cool and let the sun tint them. Don't pre-bake orange into the palette or everything turns muddy.

### Transit liveries (fixed, not distributed)
- **Oakville Transit bus:** base **white** body with **teal/green** accent. Use white body `#F2F3F3` + accent `#00857C` (teal) / secondary green `#5BA846`. (Official fleet branding is predominantly white with teal-green striping; "Oakville Blue" is the route-identity accent - you can add a blue stripe `#0067B1` if the model supports a second accent zone.)
- **GO Transit train/coach:** **GO green** `#00853F` + **white**. The two-tone post-2013 scheme pairs the green with a darker green `#09622A` and white; green body `#00853F`, white band, dark-green skirt `#09622A`.

If the bus/train glTF is textured with its livery, set `getColor: [255,255,255,255]` (no tint) so the texture shows. Only use the hex liveries above when the model is untextured solid geometry.

---

## 5. Encoding mode / mode-SHIFT when cars are realistic colors

The whole tension: realistic cars can't also be "amber = car." Solution - **encode mode by vehicle TYPE (which glTF), and encode the SHIFT with a subtle highlight, never by tinting the whole fleet.**

- **Mode = geometry.** Car glTF, bus glTF, train glTF are already visually distinct. A viewer instantly reads "that's a bus, those are cars." You don't need to color cars by mode at all - their shape IS the channel. This is more realistic AND frees car color for the real-world palette.
- **Mode-shift (a resident who switched car→transit/bike after a policy):** don't recolor the car. Instead:
  1. **Swap the geometry** for that agent (car mesh → bus/bike mesh) in a staggered ripple - the *change in shape* is the story. This is the headline visual: ambers thinning as cyan buses thicken.
  2. Add a **subtle highlight only on switchers** for the few seconds of the ripple: a thin emissive ground ring / halo under the vehicle (a separate `ScatterplotLayer` or `ColumnLayer` of glowing discs keyed to switcher positions), or a brief brightness bump via `getColor` alpha/emissive - then it fades. Highlight the *event*, not the steady state.
  3. Keep your **strict mode palette** (car amber, bus cyan, GO violet, bike lime, walk white) for the HUD - charts, legend, mode-share bars, particle TripsLayer. The glowing 2-D particle trails can stay mode-colored (that's your abstract data layer); the 3-D ScenegraphLayer vehicles stay realistically colored (that's the "real city" layer). Two layers, two jobs: **abstract = color-coded, literal = photoreal.** That contrast itself looks premium.

Concrete switcher-highlight sketch:
```js
// transient layer, only switchers, fades over ~2.5s after policy applies
new ScatterplotLayer({
  id: 'switch-halo',
  data: switchers,                 // [{position, tSwitch}]
  getPosition: d => d.position,
  getRadius: 6,                    // meters
  radiusMinPixels: 2,
  getFillColor: d => {
    const age = (now - d.tSwitch) / 2500;      // 0..1
    const a = Math.max(0, 1 - age) * 180;
    return [120, 255, 170, a];     // acid-lime pulse = "just switched"
  },
  updateTriggers: { getFillColor: now },
})
```

---

## 6. Performance for 800-1500 vehicles
- `ScenegraphLayer` is instanced - 1500 instances per model is fine on the Intel Arc at 60 fps, as long as you **don't recreate layers each frame**. Update by mutating the data array + bumping `updateTriggers` (or use `TripsLayer` for the trail particles and Scenegraph only for the hero vehicles near camera).
- If frame rate dips: render full-detail glTF only for vehicles within N meters of the camera; beyond that, drop them to the 2-D mode-colored particle (TripsLayer). Keeps the close-up photoreal and the distance abstract - same two-layer philosophy as §5.
- `_animations` wheels/doors are cheap but cap to on-screen vehicles if needed.
- Use `sizeMinPixels` (not bigger meshes) and LOD, never upscaling, to manage distance - restates §0.

---

## 7. Checklist to go from "swarm of toys" → "real traffic at golden hour"
1. ✅ True scale from the meters table (car 4.5 m via getScale ~1.069, bus 12 m via ~0.0764, train 26 m via ~0.2261); `sizeScale:1`. **No upscaling.**
2. ✅ `sizeMinPixels: 1.5`, `sizeMaxPixels: 40` for distance, not mesh growth.
3. ✅ `_lighting:'pbr'` + warm low directional sun (golden hour); neutral base paint.
4. ✅ Real NA car-color distribution (26/23/23/8/9/7/4) with desaturated paint hexes + per-channel jitter.
5. ✅ Transit liveries fixed: Oakville bus white+teal `#00857C`, GO train green `#00853F`+white.
6. ✅ Min 7 m jam gap + speed-dependent gap (`7 + v·1.6`), 1-D car-following so queues form.
7. ✅ Staggered start offsets + phase jitter + ±10% vmax jitter → no clumping.
8. ✅ Speeds in m/s from the table; red-light/bus-dwell stops; accel clamp 2.5 m/s².
9. ✅ Mode = geometry (don't tint cars by mode); mode-SHIFT = geometry swap + transient lime halo.
10. ✅ Two layers: photoreal Scenegraph (real colors) + abstract mode-colored particles/HUD.

---

## Sources
- [deck.gl ScenegraphLayer API](https://deck.gl/docs/api-reference/mesh-layers/scenegraph-layer) - sizeScale, sizeMinPixels/MaxPixels, getScale, getOrientation `[pitch,yaw,roll]` degrees, getPosition/getColor/getTranslation, `_lighting` pbr, LNGLAT = meters.
- [iSeeCars - Most Popular Car Colors in America 2024](https://www.iseecars.com/most-popular-car-colors-study) - NA distribution (white 25.7 / black 23.4 / gray 22.9 / blue 9.1 / silver 8.4 / red 7.0), grayscale 80.4%.
- [BASF 2024 Automotive Color Report](https://www.basf.com/dam/jcr:0ddf377c-779e-4e49-9afb-d96186b54f05/basf/www/global/documents/en/news-and-media/news-releases/2025/01/20250109_BASF_ColorReport_2024_Global_Press_Kit_EN.pdf) - global white 34 / black 22 / gray 20 / silver 11 / blue 9 / red 5, ~80% achromatic.
- [Car colour popularity - Wikipedia](https://en.wikipedia.org/wiki/Car_colour_popularity) - regional splits, achromatic trend.
- [MIT/NCSU Flow, Speed & Density](https://lost-contact.mit.edu/afs/eos.ncsu.edu/info/ce400_info/www2/flow1.html) and [FHWA weather-empirical model](https://ops.fhwa.dot.gov/publications/weatherempirical/app_b.htm) - jam density ~142 veh/km/lane, ~7 m per vehicle, ~1.6 s congested time-headway, critical density ~25 veh/km/lane.
- [Oakville Transit - Wikipedia](https://en.wikipedia.org/wiki/Oakville_Transit) and [CPTDB Oakville Transit fleet wiki](https://cptdb.ca/wiki/index.php/Oakville_Transit) - white body + teal/green livery, "Oakville Blue" route identity.
- [GO green #00853f - encycolorpedia](https://encycolorpedia.com/00853f) and [GO Transit - Wikipedia](https://en.wikipedia.org/wiki/GO_Transit) - GO green `#00853F`, two-tone post-2013 scheme with white + dark green `#09622A`.
