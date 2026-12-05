# MODESHIFT — AAA Apple-Maps-Flyover Fidelity Spec

Goal: make the MapLibre v5 + deck.gl v9 scene read like an **Apple Maps 3D Flyover at golden hour** and feel like a real, fundable product — not a generic dark dashboard. Every value below is copy-ready and grounded in the MapLibre Style Spec, deck.gl core docs, and Web-Mercator scale math. Where the current code (`frontend/src/components/MapView.tsx`) has a bug or a wrong number, it is called out explicitly.

Current state reference (what exists today in `MapView.tsx`):
- `OAKVILLE = { center: [-79.672, 43.447], zoom: 15.0, pitch: 66, bearing: -22 }`
- Vehicle `SIZE = { car: 12, bus: 0.42, go: 0.95 }` — **car is exaggerated ~3x; bus/train are in model units.** This is the "vehicles bigger than buildings" bug.
- `setLight({ anchor:'map', color:'#ffdfae', intensity:0.55, position:[1.5, 300, 78] })`
- deck.gl `AmbientLight intensity 2.0`, `DirectionalLight intensity 2.4, direction:[-1,-0.4,-1]`
- building height multiplier `H = 3.0` on `render_height` default 8 → **buildings are 3x too tall (fake towers). Set H = 1.0.**

---

## 0. The two root causes of "generic + wrong scale"

1. **Scale mismatch, not model size.** At the current flyover zoom (~15) a real 4.5 m car is ~1 px wide (see §1), so the instinct was to inflate `sizeScale` to 12. That makes a car ~54 m long — longer than most Oakville buildings — which instantly kills realism. The fix is **real-scale models + fly the camera closer** (zoom 16.5–18) rather than inflating geometry.
2. **Flat, even lighting.** `intensity:0.55` with a near-overhead sun (`polar 78°` is almost overhead) gives every building face the same tone → the city looks like untextured CAD. Golden hour is defined by a **low sun** (polar ~82–85°) producing a strong lit-vs-shaded contrast. That single change is what makes it look "real".

---

## 1. Camera — at what zoom are real-scale vehicles visible

Web-Mercator ground resolution: `m/px = 156543.03 * cos(lat) / 2^zoom`. Oakville lat ≈ 43.45°, so `cos = 0.726`.

| Zoom | m/px @ 43.45° | 4.5 m car width (px) | Reads as |
|------|---------------|----------------------|----------|
| 15   | 3.47          | 1.3 px               | a dot |
| 16   | 1.73          | 2.6 px               | a speck |
| 16.5 | 1.23          | 3.7 px               | a small vehicle |
| 17   | 0.87          | 5.2 px               | clearly a car |
| 17.5 | 0.61          | 7.4 px               | a crisp car |
| 18   | 0.43          | 10.4 px              | a detailed car |

**Decision: stop exaggerating. Use real-scale models and operate the hero view at zoom 16.5–17.5.**
- `SIZE = { car: 1, bus: 1, go: 1 }` with `sizeScale` chosen so the model's native units equal real metres. The models are stated as car 4.21 u, bus 157 u, train 115 u — those are NOT all metres (a 157 m bus is wrong; a city bus is ~12 m). Normalize each so one model-unit = known real length:
  - car: real 4.5 m → `sizeScale_car = 4.5 / 4.21 = 1.07`
  - bus: real 12 m  → `sizeScale_bus = 12 / 157 = 0.076`
  - train (GO coach pair/loco ~25 m body shown): real 25 m → `sizeScale_go = 25 / 115 = 0.217`
  - Use deck.gl `sizeUnits: 'meters'` on ScenegraphLayer is not available; instead keep `sizeScale` as above and rely on the layer's default metre-based common space in `MapboxOverlay` interleaved mode. Verify one car against a known 20 m building footprint on screen; tweak ±10%.
- A real 4.5 m car at zoom 17 is ~5 px — perfectly legible. **The answer to "fly closer vs exaggerate" is: fly closer.**

### Hero idle camera (the "it looks like a product" shot)
```
pitch:   62        // Apple Flyover sits 55–65°; 62 gives depth without horizon clutter
zoom:    16.6      // vehicles legible, blocks fill frame, individual buildings read
bearing: -22       // keep; off-axis bearing is what separates it from a flat top-down
maxPitch: 75
```
Do NOT sit at pitch 76 (current ripple value) for the resting shot — above ~70° the far field smears into the sky and the fog does the heavy lifting; reserve 70°+ for the brief dramatic push only.

### Slow cinematic auto-orbit for idle (the single biggest "wow" upgrade)
Apple Flyover idles by slowly rotating the bearing around a fixed center. Add a rAF driver that, when the app is idle (no user interaction for ~4 s), rotates bearing at **~2.2°/sec** (full loop ≈ 164 s — slow and premium, never dizzying):
```ts
// in the existing rAF step(), when idle:
const ORBIT_DPS = 2.2;                 // degrees / second
map.setBearing((map.getBearing() + ORBIT_DPS * dt) % 360);
// optional breathing pitch: pitch = 60 + 3*Math.sin(now/9000)  (58–63°, very subtle)
```
Kill the orbit on any `mousedown`/`wheel`/`touchstart`, resume 4 s after the last interaction. Keep zoom and center locked during orbit so it feels anchored, like Flyover.

### Fly-down-to-street choreography (for resident click / "dive in")
A three-stage eased dive beats a single `flyTo` — it reads as a camera, not a snap:
```ts
// stage 1: lift & aim (0.0–1.0s)
map.easeTo({ pitch: 55, bearing: cur+10, duration: 900, easing: easeInOutCubic });
// stage 2: descend to the target block (0.9–3.0s), overlap slightly
map.flyTo({ center: target, zoom: 17.6, pitch: 68, bearing: cur+24,
            duration: 2100, curve: 1.42, speed: 0.9, essential: true });
// stage 3: settle (3.0–3.8s)
map.easeTo({ zoom: 17.4, pitch: 64, duration: 800, easing: easeOutCubic });
```
`curve: 1.42` (MapLibre `flyTo` default is 1.42) + `speed: 0.9` gives the gentle parabolic "fly up then down" arc Apple uses. Return-to-hero is the reverse: one `flyTo` back to the idle params with `curve: 1.2, duration: 2600`.

easing helpers:
```ts
const easeInOutCubic = (t:number)=> t<0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
const easeOutCubic  = (t:number)=> 1-Math.pow(1-t,3);
```

---

## 2. Golden-hour lighting — LOW WEST sun, exact values

### MapLibre `setLight` (lights the extruded buildings)
MapLibre `position` is `[radial, azimuthal, polar]`:
- azimuthal `a`: degrees clockwise; with `anchor:'map'`, **0° = due north, 90° = east, 270° = west**.
- polar `p`: **0° = straight overhead, 90° = on the horizon.** A *low* sun is a HIGH polar near 90° (NOT 120–150°, which is below the horizon — that would light nothing). The current `78` is almost overhead = flat. 

Low **west** golden-hour sun:
```ts
map.setLight({
  anchor: 'map',
  position: [1.5, 285, 83],   // r=1.5, a=285° (WSW), p=83° (low, near horizon)
  color: '#ffcf8f',           // warm amber sunlight tint
  intensity: 0.65,            // up from 0.55 → crisper lit/shade split
});
```
Why `a=285` not `270`: a touch toward the south-west reads as late-afternoon northern-hemisphere sun and makes the SW faces of buildings glow while NE faces fall into cool shade — exactly the Apple golden-hour look. MapLibre internally clamps roof shading so roofs stay lit (good — stops roofs going grey at this low angle).

### deck.gl `LightingEffect` (must MATCH the MapLibre sun so vehicles and buildings agree)
In `MapboxOverlay` interleaved mode the common space is **Z-up**. `direction` is the direction the light **travels** (from sun toward ground), so a low sun coming from the WSW travels toward the ENE and downward:
```ts
const ambient = new AmbientLight({ color: [255, 241, 224], intensity: 1.15 });
const sun = new DirectionalLight({
  color: [255, 207, 143],      // == #ffcf8f, matches MapLibre
  intensity: 2.0,
  direction: [1.0, 0.45, -0.85], // comes from WSW-low → travels ENE & down (Z-up)
  _shadow: true,                 // enable experimental shadows
});
const effect = new LightingEffect({ ambient, sun });
```
- **Lower the ambient from 2.0 → ~1.15.** Ambient 2.0 washes out the directional contrast and is the #1 reason the vehicles look flat/plastic. Golden hour has real shadow, i.e. low fill.
- `direction` sign check: with Z-up, `z = -0.85` means light points downward (correct). The `+x,+y` horizontal component places the source behind the viewer-ish WSW; flip `x` sign if, on screen, the lit faces end up on the wrong side — verify against the MapLibre building shading and make them agree.
- Keep deck sun color == MapLibre light color so metal/car PBR highlights read as the same sun.

### Shadows (cheap realism, big payoff)
`_shadow:true` on the DirectionalLight + deck.gl `ShadowEffect` is experimental but works in v9 interleaved. If shadows flicker or tank FPS with 2200 vehicles, **do not shadow the vehicles** — only let buildings cast/receive (set `shadowEnabled` per layer). A cheaper, rock-solid alternative that still sells it: a soft **contact shadow** per vehicle — a `ScatterplotLayer` ellipse (dark, 30% alpha, radius ≈ 1.3× vehicle length) rendered flat on the ground under each car, offset slightly ENE (away from the sun). This fakes ground contact and removes the "floating models" feel at near-zero cost.

---

## 3. Building treatment — warm stone, honest heights

### Honest heights (fix the fake-tower bug)
```ts
const H = 1.0;   // was 3.0 — 3x made Oakville look like a skyline it isn't
map.setPaintProperty('building-3d','fill-extrusion-height',
  ['*', H, ['coalesce', ['get','render_height'], 8]]);   // 8 m default = ~2 storeys, correct for Oakville
map.setPaintProperty('building-3d','fill-extrusion-base',
  ['*', H, ['coalesce', ['get','render_min_height'], 0]]);
```
Oakville is low-rise; honest ~8–20 m buildings with the car at real scale is what makes the *relationship* read correctly. The towers were fighting the vehicles for "what's the scale here" and both lost.

### Warm off-white STONE ramp (not brown, not grey)
Ramp by height: shorter = slightly deeper warm stone, taller = brighter sunlit limestone. Keep it subtle (narrow value range) so it reads as material, not a heatmap:
```ts
map.setPaintProperty('building-3d','fill-extrusion-color', [
  'interpolate', ['linear'], ['coalesce', ['get','render_height'], 8],
   0,   '#d9cdb6',   // ground-hugging warm stone
   10,  '#e6dcc6',
   24,  '#efe6d2',
   60,  '#f5eedd',
   140, '#faf4e6',   // tall, catching the most sun (rare in Oakville)
]);
map.setPaintProperty('building-3d','fill-extrusion-opacity', 1.0);     // opaque reads more solid than 0.96
map.setPaintProperty('building-3d','fill-extrusion-vertical-gradient', true);  // free top-lit→base-dark AO feel
```
These hexes are deliberately **warm neutrals** (a hair of yellow/red, no blue) so the golden sun tint doesn't turn them orange and the shaded faces stay stone, not mud. The current ramp (`#efe7d8 → #fbf6ec`) is close but too uniformly bright and slightly cool at the low end — the above widens the lit/shade latitude.

### Ambient-occlusion feel
MapLibre GL JS does not expose Mapbox's `fill-extrusion-ambient-occlusion-*`. `fill-extrusion-vertical-gradient:true` already darkens wall bases — keep it on. Reinforce ground contact with a **ground-plane tint**: set `landuse_residential`/background to a warm mid value (below) so building bases sit in a soft pool rather than floating on bright grass.

---

## 4. Atmosphere — warm horizon, haze, natural lake

### Sky (`setSky`) — golden-hour gradient
`sky-horizon-blend`/`horizon-fog-blend`/`fog-ground-blend` are all 0–1. Warm low-sun sky:
```ts
map.setSky({
  'sky-color': '#5a7fb5',        // soft dusty blue up high (not navy — dusk sky is desaturated)
  'horizon-color': '#f3a95e',    // warm amber band at the horizon = the sun's glow
  'fog-color': '#ecc389',        // golden haze hugging the ground/distance
  'sky-horizon-blend': 0.8,      // wide, soft sky→horizon transition
  'horizon-fog-blend': 0.6,      // let the amber horizon bleed into the haze
  'fog-ground-blend': 0.72,      // haze starts well into the distance, foreground stays clear
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 10, 0.7, 13, 0.55, 16, 0.4],
});
```
The current sky is too saturated/blue (`#2a5b9e` sky, `#f6b26b` horizon). Dusk skies are **desaturated and lighter**; pulling the sky toward `#5a7fb5` and widening `sky-horizon-blend` is what separates "cinematic" from "cartoon sunset". `atmosphere-blend` is intentionally **reduced as you zoom in** so the foreground city stays crisp while the distance keeps its haze.

### Distance haze / depth cue
The sky `fog` only engages fully with 3D terrain. Since the scene is building-only, add a cheap depth cue by **tinting the farthest buildings toward the fog color** — or simpler, accept the sky haze band, which already gives the horizon falloff. If you add a MapLibre `terrain` with a flat/low DEM you unlock true `fog-*` ground blending; not worth the time budget for a hackathon.

### Natural lake (Lake Ontario is the signature Oakville frame)
Flat navy (`#1b3a6b`) reads as a hole. At golden hour water picks up the warm sky and darkens with depth:
```ts
set('water', 'fill-color', '#2b4f78');          // warmer, lighter navy-teal, catches dusk light
set('waterway_river', 'line-color', '#2b4f78');
set('waterway_other', 'line-color', '#355f8c');
```
Optional premium touch: a thin **sun-glitter line** — a ScatterplotLayer/LineLayer streak of warm highlight (`#ffe3b0`, ~20% alpha) along the lake edge where the low west sun would reflect. Cheap, and it's the kind of detail judges remember.

### Ground / land
```ts
set('background', 'background-color', '#ded3bd');   // warm sand, unifies with stone buildings
set('landuse_residential', 'fill-color', '#dcd2bb');
set('park', 'fill-color', '#aec38f'); set('landcover_grass', 'fill-color', '#b6c893'); set('landcover_wood', 'fill-color', '#9eb87e');
set('road_*', 'line-color', '#cfc9bc');  // warm pale asphalt (casings '#b3ac9d')
```
Warm, low-chroma ground is the bed that makes the sunlit stone + amber sky sing. The current grass greens are slightly too vivid for dusk — desaturate a touch as above.

---

## 5. Cheap scene/post tricks that raise realism most-per-minute

Ranked by payoff vs effort:

1. **Low ambient + low west sun (§2).** Single biggest change. Flat → volumetric in one edit.
2. **Honest heights `H=1` + real-scale vehicles (§1,§3).** Fixes the scale-lie that reads as "fake" instantly.
3. **Slow auto-orbit idle (§1).** Turns a static screenshot into a Flyover. ~15 lines.
4. **Soft contact shadow blobs under vehicles (§2).** Removes the floating-model tell; works even if real shadows are too costly.
5. **`antialias:true`** is already set on the Map — keep it. Also set deck.gl layers' `parameters:{ depthTest:true }` (already present) and ensure `MapboxOverlay({ interleaved:true })` (present) so vehicles correctly occlude behind buildings — that occlusion is a huge realism cue; verify a car disappears behind a tall building.
6. **Vehicle PBR + matched sun color (§2).** `_lighting:'pbr'` is on; just make the deck sun == MapLibre sun color so highlights agree.
7. **Sun-glitter streak on the lake (§4).** Memorable, ~10 lines.
8. **Desaturate/warm the whole palette (§3,§4).** Pull every blue toward warm-neutral; dusk has almost no pure blue in the lit areas.
9. **Vignette + subtle film grain** via a CSS overlay on the map container (`radial-gradient` darkened corners at ~18% + a 2% noise PNG) — classic cheap "cinematic" layer that reads as a premium product. Pure CSS, zero GPU cost.
10. **Bloom on vehicle colors**: deck.gl `PostProcessEffect` with a light bloom makes the mode-colored cars glow like Apple's night mode; use sparingly at golden hour (threshold high) or save it for a "night" toggle.

---

## 6. Copy-ready replacement block for `MapView.tsx`

```ts
const OAKVILLE = { center: [-79.672, 43.447] as [number,number], zoom: 16.6, pitch: 62, bearing: -22 };
const SIZE: Record<string, number> = { car: 1.07, bus: 0.076, go: 0.217 }; // real metres; verify vs a 20 m footprint
const H = 1.0;

// lighting (match both engines to one low WSW sun, warm #ffcf8f)
map.setLight({ anchor:'map', position:[1.5, 285, 83], color:'#ffcf8f', intensity:0.65 });
const ambient = new AmbientLight({ color:[255,241,224], intensity:1.15 });
const sun = new DirectionalLight({ color:[255,207,143], intensity:2.0, direction:[1.0,0.45,-0.85], _shadow:true });

// buildings
map.setPaintProperty('building-3d','fill-extrusion-height', ['*',H,['coalesce',['get','render_height'],8]]);
map.setPaintProperty('building-3d','fill-extrusion-color',
  ['interpolate',['linear'],['coalesce',['get','render_height'],8],
    0,'#d9cdb6',10,'#e6dcc6',24,'#efe6d2',60,'#f5eedd',140,'#faf4e6']);
map.setPaintProperty('building-3d','fill-extrusion-opacity',1.0);
map.setPaintProperty('building-3d','fill-extrusion-vertical-gradient',true);

// sky + water + ground: values in §4
```

### Verification checklist (do these on screen, ±10% tweaks expected)
1. One car next to a known ~20 m building footprint looks ~1/4 its length. If the car is longer than a house, `sizeScale` is still too high.
2. SW building faces are visibly brighter than NE faces (the low-sun contrast). If all faces match, the sun is too high (lower polar toward 84–85°) or ambient too high (drop toward 1.0).
3. A car passes *behind* a tall building and is occluded (interleaved depth working).
4. Idle for 5 s → the city slowly orbits; touch → it stops immediately.
5. Horizon shows a warm amber band fading up to a soft dusty blue, foreground crisp.

---

## 7. Key corrections vs current code (summary)

| Thing | Current | Correct | Why |
|---|---|---|---|
| Building height mult `H` | 3.0 | **1.0** | 3x = fake towers; Oakville is low-rise |
| Car `sizeScale` | 12 | **~1.07** (real m) | 12 → 54 m car, longer than buildings |
| MapLibre sun polar | 78 (near overhead) | **83** (low) | golden hour = low sun = contrast |
| MapLibre sun azimuth | 300 | **285** (WSW) | late-afternoon NH sun; glows SW faces |
| MapLibre intensity | 0.55 | **0.65** | sharper lit/shade split |
| deck ambient intensity | 2.0 | **1.15** | 2.0 washes out all shadow |
| Hero pitch | 66 | **62** | <70° keeps far field readable |
| Hero zoom | 15.0 | **16.6** | zoom 15 → cars are 1 px dots |
| Sky color | #2a5b9e (saturated blue) | **#5a7fb5** (dusty) | dusk sky is desaturated |
| Water | #1b3a6b (flat navy) | **#2b4f78** (+glitter) | catches dusk light |
| Idle camera | static | **2.2°/s orbit** | the Flyover signature |

---

## Sources
- [MapLibre Style Spec — light](https://maplibre.org/maplibre-style-spec/light/) (position `[r,a,p]`, polar 0°=overhead/90°=horizon, intensity 0–1)
- [MapLibre Style Spec — sky](https://maplibre.org/maplibre-style-spec/sky/) (sky/horizon/fog colors + blend factors, defaults)
- [MapLibre GL JS — Map API (setLight/setSky)](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/)
- [MapLibre CameraOptions (pitch 0–60/80, bearing)](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/CameraOptions/)
- [MapLibre Sky, Fog, Terrain example](https://maplibre.org/maplibre-gl-js/docs/examples/sky-fog-terrain/)
- [deck.gl LightingEffect (Ambient/Directional defaults, `_shadow`)](https://deck.gl/docs/api-reference/core/lighting-effect)
- [deck.gl DirectionalLight (direction = direction light travels, default [0,0,-1])](https://deck.gl/docs/api-reference/core/directional-light)
- [deck.gl SunLight (experimental real-sun directional)](https://deck.gl/docs/api-reference/core/sun-light)
- [deck.gl Using Effects (ShadowEffect / PostProcessEffect / bloom)](https://deck.gl/docs/developer-guide/using-effects)
- [Stadia Maps — 3D buildings with MapLibre (fill-extrusion patterns)](https://docs.stadiamaps.com/tutorials/adding-3d-buildings-to-your-maps-with-maplibre/)
- [Web-Mercator m/px: 156543.03 * cos(lat) / 2^zoom — OSM Zoom levels](https://wiki.openstreetmap.org/wiki/Zoom_levels)
- [a2z zoom→scale (m/px per zoom)](https://a2z.tools/zoom-level-map-scale-calculator)
- [Flyover (Apple Maps) — overview](https://en.wikipedia.org/wiki/Flyover_(Apple_Maps))
