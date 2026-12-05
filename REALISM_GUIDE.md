# MODESHIFT — Realism Guide: Premium Architectural Golden-Hour City

Turn the current `frontend/src/components/MapView.tsx` (CubeGeometry boxes on the default liberty style) into an **Apple-Maps-flyover-grade architectural city model at golden hour, with real moving glTF vehicles**.

Stack (verified present): Vite + React + TS · MapLibre GL JS **v5** · deck.gl **v9** (`MapboxOverlay`, `interleaved: true`) · OpenFreeMap `liberty` style (`https://tiles.openfreemap.org/styles/liberty`, source `openmaptiles`, 3D buildings layer `building-3d`).

Three `.glb` models are already downloaded and verified in `frontend/public/models/`.

---

## 1. Vehicle models — assets, orientation, ScenegraphLayer

### 1.1 Files (verified binary glTF 2.0, in `frontend/public/models/`)

| Mode | URL | Model size (X,Y,Z) | Forward / Up | Real length | `sizeScale` | License |
|---|---|---|---|---|---|---|
| Car (SUV, Quaternius) | `/models/car.glb` | 2.11, 1.53, **4.21** | +Z / +Y, flat on Y=0 | ~4.5 m | **1.0** (→1.1 for 4.5 m) | **CC0** — no credit |
| Bus (Poly by Google) | `/models/bus.glb` | 50.1, 48.8, **157.5** | +Z / +Y, flat on Y≈0 | ~12 m | **0.076** | **CC-BY** — credit required |
| Train (Poly by Google) | `/models/train.glb` | 26.0, 41.9, **115.1** | +Z / +Y, flat on Y=0 | ~25 m (one coach) | **0.22** | **CC-BY** — credit required |

All three: **+Z forward, +Y up, rest flat on the ground plane.** Because all share this convention, one orientation formula serves all three.

**License obligation (do this now):** add to `data/SOURCES.md` and the app Evidence panel:
> *Bus and Train 3D models by "Poly by Google" via Poly Pizza (CC-BY). Car (SUV) by Quaternius (CC0).*
> Sources: car https://poly.pizza/m/xsMtZhBkxL · bus https://poly.pizza/m/4CPpvEmrMoF · train https://poly.pizza/m/7UGWg1k6Pwp

(If you want a zero-attribution fleet, swap bus/train for Quaternius CC0 packs: Cars-Bundle-FE5IWe6OMk, Modular-Train-Pack-jYEybkFVr1.)

### 1.2 Orientation — heading → deck yaw (the load-bearing formula)

`getOrientation` returns **`[pitch, yaw, roll]` in degrees**. deck yaw rotates about +Z (up), **CCW from +X (east)**. Map/compass bearing is **CW from north (+Y)**. You must convert frames AND correct for the model's nose axis.

```ts
// Map bearing: deg CW from North.  deck yaw: deg CCW from East about +Z.
//   bearing(CW-from-N) -> math angle(CCW-from-E):  θ = 90 - bearing
//   + MODEL_FORWARD_OFFSET so the glTF nose points along travel.
// Models here are +Z-forward / +Y-up laid flat -> the classic +90 correction applies.
// Tune ONCE on a known eastbound straight road, then never touch.
const MODEL_FORWARD_OFFSET = 90;

function bearingToYaw(bearingDeg: number): number {
  return 90 - bearingDeg + MODEL_FORWARD_OFFSET;
}
```

Because the models are **+Y up**, you must lay them flat with a **+90° pitch**, same as the current box layer uses (`[0, -angle, 90]`). So the orientation accessor is:

```ts
getOrientation: (d) => [0, bearingToYaw(d.heading), 90]   // pitch 90 lays Y-up model flat; yaw steers; roll 0
```

> Current code already computes a CW-from-N bearing in `pointAt`: `angle = atan2(b0-a0, b1-a1)*180/π`. That `angle` IS the bearing — feed it straight into `bearingToYaw`.

Compute bearing between consecutive lng/lat points (equirect approx, fine at city scale):

```ts
function headingBetween(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180;
  const lat = (a[1] + b[1]) / 2;
  const dx = (b[0] - a[0]) * Math.cos(lat * toRad); // scale lng by cos(lat)
  const dy = b[1] - a[1];
  return (Math.atan2(dx, dy) * 180) / Math.PI;       // atan2(east, north) = CW-from-N bearing
}
```

### 1.3 ScenegraphLayer — three layers, one per model, stable ids

ScenegraphLayer uses **one scenegraph per layer**, so render one layer per model type (3 draw calls, each GPU-instanced). **Never change a layer `id`** or the glTF re-fetches and FPS dies. Update by rebuilding the layer object with the same id + `updateTriggers`.

```ts
import { ScenegraphLayer } from '@deck.gl/mesh-layers';

const MODEL = { car: '/models/car.glb', bus: '/models/bus.glb', go: '/models/train.glb' } as const;
const SIZE  = { car: 1.0, bus: 0.076, go: 0.22 } as const;   // model units -> metres

function vehicleLayer(mode: keyof typeof MODEL, data: VehRow[], epoch: number) {
  return new ScenegraphLayer<VehRow>({
    id: `veh-${mode}`,                 // STABLE id per model -> glTF loads once
    data,
    scenegraph: MODEL[mode],
    sizeScale: SIZE[mode],
    _lighting: 'pbr',                  // PBR shading so golden LightingEffect reads on the models
    _animations: { '*': { playing: false } }, // no skeletal anim -> big perf win at 1400 instances
    getPosition: (d) => d.position,                       // [lng, lat]
    getOrientation: (d) => [0, bearingToYaw(d.heading), 90],
    getColor: (d) => d.color,                             // mode palette tint
    pickable: true,
    onClick: (info) => { if (info.object) selectResident(info.object.id); },
    updateTriggers: { getPosition: epoch, getOrientation: epoch, getColor: epoch },
    parameters: { depthTest: true },   // occluded correctly by building-3d in interleaved mode
  });
}
```

**Multiple types:** bucket `data` by mode each tick and emit 3 ScenegraphLayers. bike/walk have no glb — keep them as the existing small `SimpleMeshLayer`/`ScatterplotLayer`, or map bike→car.glb scaled tiny. Lift vehicles ~0.1 m if z-fighting the road: `getTranslation: [0,0,0.1]`.

**Perf:** mutate vehicle objects in place; bump a primitive `epoch` counter each frame to force attribute re-upload (cheaper than deep-diffing 1400 objects). Keep a **separate `colorEpoch`** that only bumps during a policy-recolour ripple so color isn't re-uploaded every frame.

---

## 2. MapLibre golden-hour setup — light, sky, de-clutter, recolor

**Call order (after `load` / `style.load`): declutter → recolor → setLight → setSky.** MapLibre v5 has **no `setFog`** — haze lives entirely inside `setSky` (`fog-color`, `*-fog-blend`). Calling `setFog` throws.

### 2.1 Light + sky (golden hour + distance haze)

```ts
// setLight position = [radial, azimuthal(deg CW from N), polar(deg)]. polar 0 = overhead, 90 = horizon.
// Low warm sun + high polar => long raking shadows.
map.setLight({
  anchor: 'map',               // sun fixed to the world -> real directional shadows on facades
  color: '#ffdfae',            // warm late-afternoon light
  intensity: 0.55,             // drop to ~0.4 if facades blow out
  position: [1.5, 300, 78],    // low NW-ish sun, polar 78 = long shadows
}, { duration: 0 });

map.setSky({
  'sky-color': '#2a5b9e',        // deep upper-sky blue
  'horizon-color': '#f6b26b',    // the warm "golden" horizon band
  'fog-color': '#e8c79a',        // warm haze distant geometry fades into
  'sky-horizon-blend': 0.6,
  'horizon-fog-blend': 0.55,     // lower = tighter golden band
  'fog-ground-blend': 0.75,      // higher = haze hugs far ground
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0, 10, 0.6, 13, 1.0],
});
```

Reads best at **pitch ≥ 45, zoom 13–16** (your default is pitch 66 / zoom 15 — good). Sweep `azimuthal` with the boot-sequence bearing to keep the sun cinematic.

> Interleaved-overlay caveat: `setLight` shades `building-3d` only, NOT deck.gl layers. Your deck vehicles are lit by the deck.gl `LightingEffect` (section 3) — match its DirectionalLight azimuth/altitude to the sky sun so both agree.

### 2.2 De-clutter predicate (liberty has 25 symbol layers; 111 total)

**Predicate:** remove iff `type === 'symbol'` and `id ∉ KEEP_SYMBOLS`.

```ts
const KEEP_SYMBOLS = new Set([
  'label_city', 'label_city_capital', 'label_town', 'label_village',
  // 'highway-name-major',  // OPTIONAL: keep names on big roads only
]);
function declutterLiberty(map: maplibregl.Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol') continue;
    if (KEEP_SYMBOLS.has(layer.id)) continue;
    if (map.getLayer(layer.id)) map.removeLayer(layer.id);
  }
}
```

- **REMOVE (verified ids):** `poi_r20`, `poi_r7`, `poi_r1`, `poi_transit`, `airport`, `highway-name-path/minor/major`, `highway-shield-non-us`, `highway-shield-us-interstate`, `road_shield_us`, `road_one_way_arrow(_opposite)`, `waterway_line_label`, `water_name_point_label`, `water_name_line_label`, `label_other`, `label_state`, `label_country_1/2/3`.
- **KEEP:** `label_city(_capital)`, `label_town`, `label_village` (liberty's closest thing to neighbourhood labels — there is no `place_suburb` layer id; keep by id, not source-layer).

### 2.3 Architectural recolor (verified liberty layer ids)

```ts
function recolorLiberty(map: maplibregl.Map) {
  const set = (id: string, prop: string, val: any) => { if (map.getLayer(id)) map.setPaintProperty(id, prop, val); };

  set('background', 'background-color', '#e9e3d6');            // warm paper-grey ground

  set('water', 'fill-color', '#1b3a6b');                       // deep architectural blue (Lake Ontario = hero)
  set('waterway_river', 'line-color', '#1b3a6b');
  set('waterway_other', 'line-color', '#244a82');
  set('waterway_tunnel', 'line-color', '#244a82');

  set('park', 'fill-color', '#b8cba0'); set('park', 'fill-opacity', 0.85);
  set('landcover_grass', 'fill-color', '#bdd1a3'); set('landcover_grass', 'fill-opacity', 0.55);
  set('landcover_wood', 'fill-color', '#a9c48a');  set('landcover_wood', 'fill-opacity', 0.6);
  set('landuse_residential', 'fill-color', '#e4ddcc'); set('landuse_residential', 'fill-opacity', 0.4);

  const ROAD_FILL = '#d7d2c7', ROAD_CASE = '#b7b0a2';
  ['road_motorway','road_trunk_primary','road_secondary_tertiary','road_minor','road_link','road_service_track','road_motorway_link']
    .forEach(id => set(id, 'line-color', ROAD_FILL));
  ['road_motorway_casing','road_trunk_primary_casing','road_secondary_tertiary_casing','road_minor_casing','road_link_casing','road_service_track_casing','road_motorway_link_casing']
    .forEach(id => set(id, 'line-color', ROAD_CASE));
  ['bridge_motorway','bridge_trunk_primary','bridge_secondary_tertiary','bridge_street','bridge_link','bridge_service_track','bridge_motorway_link']
    .forEach(id => set(id, 'line-color', ROAD_FILL));

  set('building-3d', 'fill-extrusion-color', [
    'interpolate', ['linear'], ['get', 'render_height'],
    0, '#efe7d8', 40, '#f6efe2', 120, '#fbf6ec',   // warm cream, sun-catching gradient up top
  ]);
  set('building-3d', 'fill-extrusion-opacity', 0.96);
  set('building-3d', 'fill-extrusion-vertical-gradient', true);  // ambient-occlusion-ish base darkening
  set('building', 'fill-color', '#e8dfce');                      // flat footprints before extrusions kick in
}
```

### 2.4 Policy-apply recolor (deck vehicles, not basemap)

The map stays golden-hour; the **mode-shift ripple recolors the vehicles**, not liberty. During a policy apply, set each vehicle's target color by mode palette with a per-vehicle delay keyed to distance from the affected corridor, interpolate `v.color` toward target each tick, and bump `colorEpoch` only while the ripple is in flight (your existing `rippleSeq` already drives `updateTriggers`).

---

## 3. Conversion steps — current `MapView.tsx` → premium model

The file already does ~80% right (interleaved overlay, declutter, warm recolor, sky, box vehicles with correct `[0,-angle,90]` orientation). Make these exact changes:

1. **Import ScenegraphLayer** — already importing from `@deck.gl/mesh-layers`; add `ScenegraphLayer` to that import and drop `SimpleMeshLayer` + `CubeGeometry` once boxes are gone.

2. **Upgrade the golden-hour values** (current look is pale/washed). In `styleCity`, replace the `setLight`/`setSky` calls with section 2.1 exactly (`position:[1.5,300,78]`, intensity `0.55`, the deep-blue/amber sky). Replace the flat `building-3d` color `'#e4ddcc'` with the section 2.3 height gradient and set opacity `0.96`. Optionally adopt the fuller water/park/road palette from 2.3 (current single-green `#a9bd9b` → split grass/wood/park).
   - Keep your `H = 3.0` height exaggeration and `setLayerZoomRange('building-3d',13,24)` — good for the flyover.

3. **Match the deck LightingEffect to the sky sun.** Change the `DirectionalLight` so its direction mirrors the MapLibre sun (low, warm, from the NW). e.g. `new DirectionalLight({ color:[255,223,174], intensity:2.2, direction:[-1,-0.4,-1] })` and warm the ambient slightly. This makes the glTF vehicles catch the same golden light as the buildings.

4. **Replace boxes with glTF models.** In `step()`, bucket vehicles by mode into `{car,bus,go}` arrays (bike/walk either keep as a small ScatterplotLayer or fold bike→car). Build each row as `{ position, heading, color:[r,g,b,alpha], id, switched }` where `heading` is the existing `angle` from `pointAt`. Emit three `ScenegraphLayer`s via `vehicleLayer(mode, data, epoch)` (section 1.3) plus the existing `go` station ScatterplotLayer. Delete the `SimpleMeshLayer` block and the `BOX`/`MODE_SCALE` constants (ScenegraphLayer sizing comes from `sizeScale` in `SIZE`).

5. **Add the yaw helpers** `MODEL_FORWARD_OFFSET`, `bearingToYaw` (section 1.2). `getOrientation: (d)=>[0, bearingToYaw(d.heading), 90]`. **Verify once:** put one car on a straight eastbound road; if the nose points wrong, nudge `MODEL_FORWARD_OFFSET` by ±90 until correct, then freeze it.

6. **Switch animation to dt-based motion.** Replace the fixed `v.t += SPEED` (lng/lat per frame) with real elapsed-time stepping so speed is FPS-independent and cars never teleport: track `last = performance.now()`, `dt = min((now-last)/1000, 0.05)`, advance each vehicle `speed_m/s * dt` metres along its polyline (car ~11, bus ~8, go faster, bike ~5, walk ~1.4 m/s). Convert metres→deg with `111320` / `111320·cos(lat)`. (Your `pointAt` interpolation stays; just drive `v.t`/distance from metres·dt.) Keep the per-vehicle `seed` phase offset so they don't move in lockstep.

7. **Stable ids + epoch triggers.** Bump a module `epoch` each `step()`; pass it into every `vehicleLayer`'s `updateTriggers`. Keep `rippleSeq`-driven `colorEpoch` for the recolor ripple. Never let a layer id change frame to frame.

8. **Keep `interleaved:true` + `parameters:{depthTest:true}`** on the vehicle layers so buildings occlude cars correctly. Set `getTranslation:[0,0,0.1]` only if you see road-surface z-fighting.

9. **`pickable:true` + `onClick`** carries over per layer so clicking a vehicle still calls `selectResident(id)`.

10. **License/attribution:** append the Poly-by-Google CC-BY credit (section 1.1) to `data/SOURCES.md` and the Evidence panel.

**Gotchas:** never call `map.setFog` (throws in MapLibre); run declutter/recolor after `load` and re-run on `style.load` if you hot-swap styles; keep the single mode palette (car=amber/red, bus=cyan, go=violet, bike=lime, walk=white) consistent across map, vehicles, charts, legend.

---

## Sources
- Models: poly.pizza (car `xsMtZhBkxL` CC0; bus `4CPpvEmrMoF`, train `7UGWg1k6Pwp` CC-BY "Poly by Google").
- MapLibre: Sky Style Spec (https://maplibre.org/maplibre-style-spec/sky/), Light Style Spec (https://maplibre.org/maplibre-style-spec/light/), maplibre-agent-skills terrain-rendering + mapbox-migration (no `setFog`); live fetch of `https://tiles.openfreemap.org/styles/liberty`.
- deck.gl: ScenegraphLayer API reference (https://deck.gl/docs/api-reference/mesh-layers/scenegraph-layer).
