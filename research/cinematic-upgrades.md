# MODESHIFT - Cinematic + Data-Viz Upgrades for the 3D City

Research for making the golden-hour 3D Oakville "hella insane and unforgettable," implementable **in our actual stack**: deck.gl **v9** (`@deck.gl/core`, `/layers`, `/geo-layers`, `/mesh-layers`, `/aggregation-layers`, `/mapbox`) + **maplibre-gl v4.7** (note: package.json is 4.7, not v5) + Framer Motion + a local ComfyUI FLUX pipeline (Intel Arc) for pre-painted textures.

Everything below is grounded in the current `MapView.tsx`: OpenFreeMap Liberty style, golden-hour `setSky`/`setLight`, 3D extruded buildings (`building-3d`), `ScenegraphLayer` glTF cars/buses/trains, `ScatterplotLayer` for bike/walk + GO stations, a single `MapboxOverlay({ interleaved: true })`, `LightingEffect` with PBR, a `requestAnimationFrame` `step()` loop that rebuilds layers each frame, and a `rippleSeq` + `policy` store signal for policy-apply moments.

---

## STACK-SPECIFIC GOTCHAS (read first - they constrain several ideas)

1. **PostProcessEffect / bloom is risky on this version.** deck.gl's `PostProcessEffect` only works correctly in **interleaved mode as of deck.gl v9.2** - we are on `^9.0.0` with `interleaved: true`, so bump to `@deck.gl/core@^9.2` before relying on bloom. Also, `triangleBlur`/`tiltShift`/`zoomBlur` live in `@luma.gl/shadertools`, whose separate build can load a **second luma.gl core that throws next to deck.gl's bundled one**. The safe bloom path: import the `bloom` pass descriptor from the luma.gl version deck.gl already bundles (don't add a standalone `@luma.gl/shadertools` dep), or do bloom as a CSS/canvas composite instead (see #9). Verify with one layer before committing demo time.
2. **We rebuild all layers every frame in `step()`.** Adding Trips/Arc/Heatmap layers there is fine, but keep their `data` arrays referentially stable (build once in the `residents` effect, mutate only `currentTime`/`updateTriggers`) or GPU buffers re-upload every frame and the FPS tanks. The vehicle buckets already rebuild each frame - don't add more per-frame array allocation than necessary.
3. **`interleaved: true` is correct and load-bearing** - it's what lets deck.gl layers depth-sort against MapLibre's extruded buildings. Keep it. Bloom/post-processing interacts with this (see #1).
4. **maplibre-gl v4.7 `setSky` already exists** (we use it). v4.7 does **not** have the v5 sky model; our hand-tuned `setSky` gradient is the right tool for the day→night sweep (#5).

---

## RANKED BY WOW × EFFORT (do them top-down; stop when you run out of time)

Scoring: WOW 1-5, EFFORT 1-5 (lower=cheaper). Priority = WOW high, EFFORT low.

| # | Upgrade | WOW | EFFORT | Verdict |
|---|---------|-----|--------|---------|
| 1 | O-D arc flows on policy apply | 5 | 2 | **DO FIRST** |
| 2 | Mode-shift "wave" sweep across city | 5 | 2 | **DO FIRST** (we already have `rippleSeq`) |
| 3 | TripsLayer fading commuter trails | 5 | 3 | **DO** (brief explicitly wants this) |
| 4 | Building color/extrude by zone CO₂ + adoption | 4 | 2 | **DO** (strong rubric "objective evidence") |
| 5 | Day→night time-of-day sweep | 5 | 3 | **DO** (we own `setSky`/`setLight`) |
| 6 | CO₂ emission plumes / particle trails from cars | 4 | 3 | DO if time |
| 7 | Cinematic auto-orbit boot/idle camera path | 4 | 2 | **DO** (cheap, huge for idle/boot) |
| 8 | Heatmap bloom on policy apply | 4 | 3 | DO if time |
| 9 | Bloom / glow post-processing | 5 | 4 | STRETCH (version-gated, see gotcha #1) |
| 10 | ComfyUI FLUX pre-painted skybox + ground | 4 | 3 | DO (async, offload to Arc now) |
| 11 | ScreenGridLayer "pressure" grid pulse | 3 | 2 | OPTIONAL |

---

## 1. Origin→Destination arc flows (WOW 5 / EFFORT 2) - DO FIRST

On policy apply, draw glowing arcs from home→work for the residents who **switched mode**, colored by their new mode. Instantly communicates "the city re-decided." Highest wow-per-line in the whole doc because we already have `home`, `work`, and `switched` per resident.

- **Layer:** `ArcLayer` from `@deck.gl/layers` (add one more layer in `step()`'s `setProps`).
- **Animated flow:** two ways:
  - Cheap/robust: animate `getSourceColor`/`getTargetColor` alpha pulse, or use the built-in `ArcLayer` + a scrolling dash via `getWidth` pulse keyed on `epochRef`.
  - Fancier: a small `AnimatedArcLayer extends ArcLayer` that injects a `uniform float coef` into the vertex shader (`getShaders`/`inject`) and discards fragments past `coef` to make arcs *draw themselves* outward from the corridor. Drive `coef` from the same clock as the ripple.
- **Code hint:**
```ts
new ArcLayer({
  id: 'od-switch',
  data: switchedResidents,            // built once in residents effect, NOT per frame
  getSourcePosition: d => d.home,
  getTargetPosition: d => d.work,
  getSourceColor: d => MODE_COLORS[d.baseMode],   // amber car
  getTargetColor: d => MODE_COLORS[d.newMode],    // cyan bus / lime bike
  getHeight: 0.6, greatCircle: false,
  getWidth: d => 2 + 1.5 * Math.sin(epochRef.current * 0.08 + d.id),
  widthUnits: 'pixels',
  updateTriggers: { getWidth: epochRef.current, getSourceColor: rippleRef.current },
})
```
- **Tie to pitch:** arcs appear exactly on the CO₂-counter roll-down moment. Fade them after ~4 s (same timer that already resets the camera in the `rippleSeq` effect).

## 2. Mode-shift "wave" that sweeps the city (WOW 5 / EFFORT 2) - DO FIRST

We already have `switched`, a `rippleSeq` signal, and per-vehicle color/alpha logic in `step()`. Turn the instant recolor into a **spatial wave** radiating from the affected corridor, so judges literally watch cars turn into buses from the policy's epicenter outward.

- **Technique (no new layer):** at apply time, store `rippleStart = performance.now()` and an epicenter (centroid of the affected route/corridor, which the policy compiler already knows). In `step()`, a vehicle reveals its *new* color only once the wave front has passed it:
```ts
const front = (now - rippleStart) * WAVE_SPEED;            // meters/sec outward
const dist = haversine(pos, epicenter);
const shown = dist < front;
const m = shown ? (modes[v.id] ?? v.mode) : (base[v.id] ?? v.mode);
// extra: boost alpha / scale briefly as the front crosses (dist within ±bandwidth of front)
const hot = Math.abs(dist - front) < WAVE_BAND;
```
- **Payoff:** the recolor reads as a physical shockwave, not a toggle. Pair with a faint `ScatterplotLayer` expanding ring at the epicenter (radius = `front`, stroked, low alpha) for a literal blast-wave.
- Cost: ~20 lines, zero new deps. This is the single most "unforgettable" cheap win.

## 3. TripsLayer fading commuter trails (WOW 5 / EFFORT 3) - DO (brief wants it)

The CLAUDE.md design section explicitly calls for "deck.gl TripsLayer with fading trails, looping time." Adds luminous light-trails behind commuters - the air-traffic-control look.

- **Layer:** `TripsLayer` from `@deck.gl/geo-layers`.
- **Data:** we already build per-vehicle `pts` (polylines) + `cum` arrays in the residents effect. Convert each to `{ path: pts, timestamps: cum_scaled, color }` **once**. Don't rebuild per frame.
- **Animation:** advance a single `currentTime` with modulo looping; `trailLength` controls the fade tail; set `fadeTrail: true`.
- **Code hint:**
```ts
new TripsLayer({
  id: 'trails', data: tripData,
  getPath: d => d.path,
  getTimestamps: d => d.timestamps,
  getColor: d => MODE_COLORS[d.mode],
  currentTime: (performance.now() * 0.02) % LOOP,
  trailLength: LOOP * 0.18, fadeTrail: true,
  capRounded: true, jointRounded: true,
  widthMinPixels: 2, widthMaxPixels: 4,
  updateTriggers: { currentTime: epochRef.current },
})
```
- **Perf:** TripsLayer with 2,200 paths is fine on GPU; keep `widthMinPixels` small and trail short. Consider running trails for bike/walk/transit and keeping glTF models only for cars/buses/GO so the two systems complement rather than clutter. Mode palette stays the single source of truth (`MODE_COLORS`).

## 4. Buildings colored / extruded by zone CO₂ + adoption (WOW 4 / EFFORT 2) - DO

Turns the city itself into the chart. Baseline = warm amber city (already set). On policy apply, buildings inside improved zones cool toward cyan/teal and the dirtiest zones stay hot - data painted onto the skyline.

- **Technique:** MapLibre `fill-extrusion-color` supports `interpolate` + **feature-state** expressions. Our per-zone CO₂ already exists in sim output. Two options:
  - **Per-zone (simplest):** we have ~8-10 zone polygons. Drive the existing `building-3d` paint with a data expression keyed by a joined `zone_co2` attribute, OR add a thin extruded `FillExtrusionLayer`/`GeoJsonLayer` of the zone polygons themselves glowing by CO₂ (brief's "zones extruded subtly by CO₂ intensity with a soft glow").
  - **Per-building (fancier):** `map.setFeatureState({source,id}, {co2})` per building and read `['feature-state','co2']` in the color expression; animate the transition by stepping feature-state in the RAF loop (MapLibre interpolates paint transitions).
- **Code hint (per-zone glow layer in deck.gl, easiest with our data):**
```ts
new GeoJsonLayer({
  id: 'zones-co2', data: zoneGeojson, extruded: true,
  getElevation: f => 40 + 220 * f.properties.co2Intensity,
  getFillColor: f => lerpColor([255,150,70], [40,200,180], 1 - f.properties.co2Intensity),
  opacity: 0.35, material: false,
  updateTriggers: { getFillColor: rippleRef.current, getElevation: rippleRef.current },
})
```
- **Rubric:** this is literally "objective evidence shown" - the skyline cooling is the CO₂ result made physical. Animate the color/elevation shift with the same ripple clock so it joins the wave in #2.

## 5. Day → night time-of-day sweep (WOW 5 / EFFORT 3) - DO

We own `setSky` + `setLight`. Sweeping golden-hour → dusk → night (buildings lighting up, warm → cool sky) is a massive cinematic beat, perfect for the boot sequence and for an idle "ambient" loop.

- **Technique:** drive a `tod ∈ [0,1]` value in a RAF/interval and on each step:
  - `map.setLight({ color, intensity, position })` - rotate the sun `position` azimuth and drop `intensity` (shades the extrusions, warm→cool).
  - `map.setSky({ 'sky-color', 'horizon-color', 'fog-color' })` - interpolate our existing golden palette toward deep navy + ember horizon.
  - deck.gl `LightingEffect` sun `direction`/`intensity`/`color` lerped in parallel so glTF vehicles match the sky.
  - At "night," raise emissive/alpha on vehicle trails and GO line so the city "glows out of the dark" (matches CLAUDE.md mood).
- **Code hint:**
```ts
function applyTOD(tod: number) {
  const sky = lerpPalette(GOLDEN, NIGHT, tod);
  map.setSky(sky);
  map.setLight({ anchor:'map', color: sky.sun, intensity: 0.55*(1-0.6*tod),
                 position:[1.5, 300*(1-tod)+40, 78] });
  sun.intensity = 2.4*(1-0.6*tod); sun.color = sky.sunRGB;   // deck.gl DirectionalLight
  overlay.setProps({ effects:[new LightingEffect({ambient, sun})] });
}
```
- **Use:** run once slowly during boot fly-in; optionally a slow ambient oscillation while idle. Keep it *off* during the active policy demo so it doesn't fight the wave.

## 6. CO₂ emission plumes / trails from cars (WOW 4 / EFFORT 3) - DO IF TIME

Cars drag a short amber smoke/soot trail sized by their per-km CO₂; buses/bikes have little or none. Visually encodes *why* the policy matters, and the trails visibly thin as cars convert.

- **Technique:** a short `TripsLayer` or `PathLayer` of the last N positions per car (ring buffer), color amber with low alpha, width ∝ emission factor. OR a `ScatterplotLayer` of recently-shed "puff" points with decaying alpha/radius (cheaper, more controllable). Reduce puffs over time as fleet decarbonizes → judges see the haze lift.
- **Code hint:** maintain `puffs: {pos,age}[]`; each frame push a puff behind each car with `p(spawn) ∝ co2factor`, age all puffs, drop `age>maxAge`, render:
```ts
new ScatterplotLayer({ id:'plumes', data: puffs,
  getPosition: d=>d.pos, getRadius: d=>6+10*d.age,
  getFillColor: d=>[180,90,40, 90*(1-d.age)], radiusUnits:'meters' })
```
- **Perf:** cap total puffs (e.g. 1,500) with a ring buffer; this is the risky one for FPS - gate it behind a quality toggle.

## 7. Cinematic auto-orbit boot / idle camera (WOW 4 / EFFORT 2) - DO

A slow cinematic orbit around downtown when idle (and as the boot fly-in's final move) makes the whole thing feel like a product trailer, not a dashboard. Cheap and we already do `easeTo`/`flyTo`.

- **Technique:** MapLibre has no built-in orbit; drive `bearing` in a RAF loop while keeping center pinned. The official pattern is `map.rotateTo((timestamp/100)%360, {duration:0})` per frame, or increment our stored bearing and `jumpTo`/`easeTo` with tiny duration. Pause on user interaction (`mousedown`/`dragstart`), resume after an idle timeout.
- **Code hint:**
```ts
let orbit = true;
function spin(ts:number){
  if (orbit && !map.isMoving()) map.jumpTo({ bearing: (ts*0.004) % 360 });
  requestAnimationFrame(spin);
}
map.on('mousedown', ()=> orbit=false);
// resume: setTimeout to flip orbit=true after 8s idle
```
- **Boot:** chain `flyTo` from over Lake Ontario (low zoom, high pitch) → downtown, then hand off to the idle orbit. Honors the "camera flies in over the lake" boot spec. Skippable (brief requires skippable boot).

## 8. Heatmap bloom on policy apply (WOW 4 / EFFORT 3) - DO IF TIME

A CO₂ "pressure" heatmap that **blooms up** from corridors at baseline and visibly cools/recedes when the policy lands - the single clearest before/after visual for emissions.

- **Layer:** `HeatmapLayer` from `@deck.gl/aggregation-layers`.
- **Data:** resident positions (or home points) weighted by per-resident CO₂.
- **Props:** `radiusPixels` ~30, `colorRange` from cool→hot matching palette, `weightsTextureSize` 512, `intensity`/`threshold` to tune bloom. Animate `intensity` up on apply then settle, and recompute weights from post-policy CO₂ so the hot zones literally shrink.
- **Code hint:**
```ts
new HeatmapLayer({ id:'co2-heat', data: residents,
  getPosition: r=>r.home, getWeight: r=>co2[r.id],
  radiusPixels: 34, intensity: heatIntensity,   // animate on ripple
  colorRange: HEAT_RAMP, weightsTextureSize: 512, opacity: 0.6,
  updateTriggers: { getWeight: rippleRef.current, intensity: heatPulse } })
```
- **Note:** heatmap sits flat on ground; render it *under* vehicles. Toggle it as a dedicated "emissions view" so it doesn't fight the glTF scene during normal flow.

## 9. Bloom / glow post-processing (WOW 5 / EFFORT 4) - STRETCH, version-gated

Real bloom on the glowing trails/arcs/lights is the difference between "nice" and "trailer." But it's the riskiest item on our exact versions.

- **Blocker:** `PostProcessEffect` works in `interleaved` mode **only from deck.gl v9.2** (we're `^9.0`). And standalone `@luma.gl/shadertools` can load a second luma core that throws next to deck.gl's. **Action:** bump `@deck.gl/*` to `^9.2`, use the `bloom` pass descriptor from deck.gl's bundled luma.gl (do NOT add a separate shadertools dep), test on one layer first.
```ts
import { PostProcessEffect } from '@deck.gl/core';
const bloom = new PostProcessEffect(bloomPass, { intensity:1.0, threshold:0.3, blur:8 });
overlay.setProps({ effects:[lighting, bloom] });
```
- **Safe fallback (no version bump, no luma risk):** render deck.gl into its own canvas and apply **CSS `filter: blur()` + `mix-blend-mode: screen`** on a duplicated/brightness-thresholded copy, or a lightweight 2D-canvas additive composite. ~80% of the look for ~none of the dependency risk. Given the 5:30 deadline, **prefer the CSS composite** unless you've already confirmed v9.2 bloom works.

## 10. ComfyUI FLUX pre-painted skybox + ground textures (WOW 4 / EFFORT 3) - START NOW (async)

Offload to the Arc GPU immediately since it runs in parallel with coding. A FLUX-painted golden-hour sky dome and/or a subtle painted ground/paper texture lifts production value beyond procedural gradients.

- **Skybox:** generate a wide golden-hour → dusk panoramic sky (equirectangular-ish), use as a full-screen CSS background *behind* the transparent map canvas, OR as a large textured plane. maplibre-gl v4.7 `setSky` can't take an image, so composite the FLUX sky as a DOM layer under the map (map background already `#c7cdd4`/transparent-capable) and let the 3D city sit on it.
- **Ground/paper grain:** FLUX a tileable warm paper/linen micro-texture, overlay at very low opacity via CSS `mix-blend-mode: multiply` over the map for an expensive editorial finish (fits the Fraunces/Instrument-Serif type already installed).
- **Avatars:** the brief's Town Hall wants abstract generated avatars - FLUX can pre-bake 6 geometric/abstract portrait tiles now (cache to `frontend/public`), zero API cost at demo time.
- **Deliverable:** write PNGs to `frontend/public/textures/` and reference by path so it works offline (demo-cache principle). Kick off the FLUX jobs first thing, then keep coding the deck.gl items while the Arc renders.

## 11. ScreenGridLayer "pressure" grid pulse (WOW 3 / EFFORT 2) - OPTIONAL

A faint `ScreenGridLayer` (or `GridLayer`) aggregating commuters per cell, pulsing on apply, gives a "mission-control sensor grid" texture under the HUD. Low effort, modest wow; use only if the scene feels empty. `@deck.gl/aggregation-layers`, `cellSizePixels`, `colorRange`, animate `opacity` on ripple.

---

## SEQUENCING FOR THE DEMO (how these chain into one unforgettable beat)

1. **Boot:** FLUX sky (#10) behind map → fly-in over the lake → day→night-to-golden settle (#5) → hand off to auto-orbit (#7). Trails (#3) already looping.
2. **Idle:** slow orbit + looping trails + ambient heat glow (#8 low intensity). Trailer-grade.
3. **Policy apply (the money shot):** fire `rippleSeq` → mode-shift **wave** sweeps from the corridor (#2) → **O-D arcs** shoot home→work recoloring (#1) → **buildings/zones cool** toward cyan (#4) → **heatmap recedes** (#8) → **plumes thin** (#6) → CO₂ counter rolls down in sync. Bloom (#9) over all of it if enabled.
4. All driven by **one shared clock** (`rippleStart` / `epochRef`) so the beats land together, not as separate toggles.

## IMPLEMENTATION ORDER (protect the deadline)

Ship #2 and #1 first (cheapest, highest wow, reuse `rippleSeq`/`switched`). Then #4 (data-on-skyline, rubric points). Then #3 trails + #7 orbit (ambient polish). Start #10 FLUX jobs on the Arc in the background *now*. Treat #5, #6, #8 as "if green on time." Leave #9 bloom for last and default to the CSS-composite fallback given our v9.0 + interleaved constraint.

---

## Sources
- [deck.gl TripsLayer](https://deck.gl/docs/api-reference/geo-layers/trips-layer)
- [deck.gl ArcLayer](https://deck.gl/docs/api-reference/layers/arc-layer) · [ArcLayer point-to-point animation discussion](https://github.com/visgl/deck.gl/discussions/2531)
- [deck.gl HeatmapLayer](https://deck.gl/docs/api-reference/aggregation-layers/heatmap-layer)
- [luma.gl Bloom shader pass](https://luma.gl/docs/api-reference/shadertools/shader-passes/bloom) · [deck.gl what's-new (PostProcessEffect interleaved v9.2)](https://github.com/visgl/deck.gl/blob/master/docs/whats-new.md) · [@luma.gl/effects](https://www.npmjs.com/package/@luma.gl/effects)
- [MapLibre: Animate map camera around a point](https://maplibre.org/maplibre-gl-js/docs/examples/animate-map-camera-around-a-point/) · [MapLibre Map API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/)
- [MapLibre Style Spec - Layers (fill-extrusion, feature-state)](https://maplibre.org/maplibre-style-spec/layers/)
