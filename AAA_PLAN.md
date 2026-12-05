# MODESHIFT — AAA Synthesis Plan (copy-ready)

Decisive synthesis of `research/aaa-fidelity.md`, `research/traffic-realism.md`, `research/product-grade.md`, grounded against the current `frontend/src/components/MapView.tsx`. Apply Part 1 verbatim, then build Part 2 in the Part 3 order.

The two root bugs the reports agree on: (1) **scale lie** — cars rendered bigger than buildings, "fixed" by inflating `sizeScale`; real fix is true-scale models + fly closer. (2) **flat light** — near-overhead sun + ambient 2.0 washes out all contrast; golden hour needs a LOW sun + low ambient. Everything else is polish and product.

---

## PART 1 — MapView settings to apply RIGHT NOW

### 1.1 Camera / zoom / fly-in

Current `OAKVILLE.zoom=15.6` renders a 4.5 m car at ~2.4 px (a speck). That is why size was inflated. Raise the hero zoom instead.

```ts
const OAKVILLE = { center: [-79.672, 43.447] as [number, number], zoom: 16.6, pitch: 62, bearing: -22 };
const STREET   = { zoom: 17.4, pitch: 68 };   // was 17.2 / 80 — 80° smears the far field into sky
```
- Hero pitch **62** (not 63/66): below 70° keeps the far field readable; reserve 70°+ for the brief ripple push only.
- At zoom 16.6 a real car is ~3.5 px, at 17.4 ~6 px — legible without inflating geometry.

**Street fly-in (resident click / dive): three-stage eased dive, not a single flyTo.**
```ts
const easeInOutCubic = (t:number)=> t<0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
const easeOutCubic   = (t:number)=> 1-Math.pow(1-t,3);
function diveTo(map: maplibregl.Map, target:[number,number]) {
  const cur = map.getBearing();
  map.easeTo({ pitch:55, bearing:cur+10, duration:900, easing:easeInOutCubic });
  setTimeout(()=> map.flyTo({ center:target, zoom:STREET.zoom, pitch:STREET.pitch,
    bearing:cur+24, duration:2100, curve:1.42, speed:0.9, essential:true }), 850);
  setTimeout(()=> map.easeTo({ zoom:STREET.zoom-0.2, pitch:64, duration:800, easing:easeOutCubic }), 2900);
}
// return-to-hero: map.flyTo({ ...OAKVILLE, curve:1.2, duration:2600, essential:true })
```

### 1.2 Vehicle true-scale (the amateur-tell fix)

Current `SIZE = { car: 1.07, bus: 0.076, go: 0.22 }` is ALREADY close to correct — keep it, but add pixel clamps and verify on screen. These are the authoritative numbers (model units car 4.21 / bus 157 / train 115 → target 4.5 / 12 / 26 m):

```ts
const SIZE: Record<string, number> = { car: 1.069, bus: 0.0764, go: 0.2261 };
```
On the ScenegraphLayer add (solve distance with pixels, NEVER bigger meshes):
```ts
sizeMinPixels: 1.5,
sizeMaxPixels: 40,
```
Verify by eye: one car next to a ~20 m building footprint must be ~1/4 its length. If a car is longer than a house, the number is still too high. Bus must read ~2.7× a car; train ~5.8×.

**Reduce fleet, add glow.** 1700 oversized boxes read as bugs. Drop `N_VEHICLES` to ~700–900 close-camera hero vehicles; let distant ones fall to the 2-D particle layer. The two-layer philosophy (photoreal Scenegraph in real colors + abstract mode-colored particles) is itself the premium look AND the perf fallback.

### 1.3 Colour palettes (exact hex)

**Private cars — real NA distribution (iSeeCars 2024), desaturated paint, +/-6/channel jitter at spawn.** Replace the flat `CAR_COLORS` array with weighted buckets:
```ts
const CAR_PALETTE = [
  { p:0.26, rgb:[237,237,235] }, // white  #EDEDEB
  { p:0.23, rgb:[21,23,26]   }, // black  #15171A
  { p:0.23, rgb:[110,114,119]}, // gray   #6E7277
  { p:0.08, rgb:[199,203,206]}, // silver #C7CBCE
  { p:0.09, rgb:[40,65,92]   }, // blue   #28415C
  { p:0.07, rgb:[126,28,28]  }, // red    #7E1C1C
  { p:0.04, rgb:[60,74,58]   }, // other  #3C4A3A
];
function pickCarColor(){ let r=Math.random(),a=0; for(const c of CAR_PALETTE){a+=c.p; if(r<=a)return c.rgb;} return CAR_PALETTE[0].rgb; }
const jitter = (rgb:number[]) => rgb.map(c=>Math.max(0,Math.min(255,c+((Math.random()*12)|0)-6)));
// assign ONCE per vehicle at spawn (store on the Vehicle), not per frame.
```
**Transit liveries (fixed):** Oakville bus body `#F2F3F3` + teal accent `#00857C`; GO train green `#00853F` + white + dark skirt `#09622A`. If the glTF is textured, use `getColor:[255,255,255,255]` so the texture shows — verify whether bus/train models are textured before tinting.

**Two mode palettes (product-grade #6):** keep the MUTED palette for chart/HUD fills; use a HOT emissive variant only on the vehicles/trails DURING the ripple so the hero moment is the brightest event: car hot amber `#ff7a2f`, bus electric cyan `#2fd6ff`, GO violet `#8e7bc4`, bike acid lime `#b6ff3c`, walk white. Switched vehicles flare white ~400 ms before settling into the hot colour.

### 1.4 Lighting — setLight (LOW WEST sun)

Current `position:[1.5,285,80]` is nearly overhead (polar 80 ≈ flat). MapLibre polar: 0°=overhead, 90°=horizon — a low golden sun is polar ~83.
```ts
map.setLight({ anchor:'map', position:[1.5, 285, 83], color:'#ffcf8f', intensity:0.65 });
```
azimuth **285° (WSW)** glows SW faces, shades NE — the late-afternoon NH golden look.

**deck.gl lights must MATCH and ambient must DROP (biggest single win):**
```ts
const ambient = new AmbientLight({ color:[255,241,224], intensity:1.15 });   // was 2.1 — 2.0+ kills all shadow
const sun = new DirectionalLight({ color:[255,207,143], intensity:2.0, direction:[1.0,0.45,-0.85], _shadow:true });
```
Interleaved common space is Z-up; `direction` is where light travels (from WSW-low toward ENE & down → `z=-0.85`). Keep deck sun color == MapLibre `#ffcf8f` so PBR highlights agree. If `x` lights the wrong faces on screen, flip its sign to match the MapLibre building shading. If shadows tank FPS with the fleet, disable `_shadow` on vehicles and use soft contact-shadow blobs instead (see 2.3 cheap wins).

### 1.5 Sky + haze (desaturated dusk, crisp foreground)

Current sky `#3b6aa6` is too saturated and `atmosphere-blend` INCREASES with zoom (fogs the foreground — backwards).
```ts
map.setSky({
  'sky-color': '#5a7fb5',        // dusty desaturated blue (not navy)
  'horizon-color': '#f3a95e',    // warm amber sun-glow band
  'fog-color': '#ecc389',        // golden ground haze
  'sky-horizon-blend': 0.8,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.72,
  'atmosphere-blend': ['interpolate',['linear'],['zoom'], 0,0.9, 10,0.7, 13,0.55, 16,0.4],  // DECREASES w/ zoom → crisp foreground, hazy distance
});
```

### 1.6 Building colour ramp + height rule

Current `H=1.15` is fine (keep or drop to 1.0 — Oakville is low-rise). Widen the stone ramp latitude so lit/shade reads; current ramp is too uniformly bright + slightly cool at the low end.
```ts
const H = 1.0;
map.setPaintProperty('building-3d','fill-extrusion-height', ['*',H,['coalesce',['get','render_height'],8]]);
map.setPaintProperty('building-3d','fill-extrusion-base',   ['*',H,['coalesce',['get','render_min_height'],0]]);
map.setPaintProperty('building-3d','fill-extrusion-color',
  ['interpolate',['linear'],['coalesce',['get','render_height'],8],
    0,'#d9cdb6', 10,'#e6dcc6', 24,'#efe6d2', 60,'#f5eedd', 140,'#faf4e6']);  // warm NEUTRALS so the sun tint doesn't go orange
map.setPaintProperty('building-3d','fill-extrusion-opacity', 1.0);            // opaque reads more solid than 0.97
map.setPaintProperty('building-3d','fill-extrusion-vertical-gradient', true); // free base-AO
```
Ground/water (warm bed makes the stone + amber sky sing):
```ts
set('background','background-color','#ded3bd');
set('landuse_residential','fill-color','#dcd2bb');
set('water','fill-color','#2b4f78'); set('waterway_river','line-color','#2b4f78'); set('waterway_other','line-color','#355f8c');
set('park','fill-color','#aec38f'); set('landcover_grass','fill-color','#b6c893'); set('landcover_wood','fill-color','#9eb87e');
// roads: fill '#cfc9bc', casing '#b3ac9d'
```

### 1.7 Attribution placement

Keep the compact `AttributionControl` but move it `bottom-right` so it never collides with the bottom mode-bar legend / timeline dock on the left. Ensure CARTO/OpenFreeMap + OSM attribution is present (no-key basemap requirement).
```ts
map.addControl(new maplibregl.AttributionControl({ compact:true }), 'bottom-right');
```

### 1.8 Correction table (current → apply)

| Thing | Current | Apply | Why |
|---|---|---|---|
| Hero zoom | 15.6 | **16.6** | zoom 15.6 → cars ~2.4 px |
| Hero pitch | 63 | **62** | <70° keeps far field readable |
| STREET pitch | 80 | **68** | 80° smears far field into sky |
| car SIZE | 1.07 | 1.069 (+`sizeMinPixels 1.5`,`sizeMaxPixels 40`) | solve distance w/ px not mesh |
| N_VEHICLES | 1700 | **~800** + particle LOD | fewer/brighter beats a swarm |
| setLight polar | 80 (flat) | **83** (low) | golden hour = low sun contrast |
| setLight color | #ffe2b0 | **#ffcf8f** | match deck sun |
| setLight intensity | 0.5 | **0.65** | sharper lit/shade split |
| deck ambient | 2.1 | **1.15** | 2.0+ washes out all shadow |
| deck sun dir | [1,-0.5,-1] | **[1.0,0.45,-0.85]** | Z-up, matches WSW low sun |
| sky-color | #3b6aa6 | **#5a7fb5** | dusk sky is desaturated |
| atmosphere-blend | rises w/ zoom | **falls w/ zoom** | keep foreground crisp |
| water | #32597f | **#2b4f78** | warmer, catches dusk |
| building H | 1.15 | **1.0** | honest low-rise scale |
| building opacity | 0.97 | **1.0** | reads more solid |
| car colors | flat array | **weighted buckets + jitter** | kills the identical-swarm look |
| attribution | bottom-left | **bottom-right** | avoid legend/dock collision |

---

## PART 2 — Signature product moves (ranked)

### #1 — Flight Recorder (hands-free cinematic auto-demo) — BUILD FIRST
One key / "▶ Cinematic" button runs the whole scripted story autonomously off the **demo cache** (so venue Wi-Fi can't kill it): fly in over the lake → auto-type the Dundas policy → compiler card snaps in → hot recolour ripple sweeps the city → CO2 counter rolls down → `diveTo` into the Dundas corridor → one resident's dossier pins with their grounded line → autopilot timeline lights node-by-node → pull back to hero wide shot with final CO2 + Named Insight. ~45–60 s.
*Sketch:* a timed array `[{at:ms, fn}]` sequencing calls that already exist (`compilePolicy`, `simulate`, the ripple trigger, `easeTo`/`flyTo`/`diveTo`). Drives the real store so visuals are identical to live. De-risks the demo (judges' #1 killer is a demo that doesn't run) and lets the founder narrate over a guaranteed-perfect reel.

### #2 — Named Insight engine — NEARLY FREE, do SECOND
Claude returns ONE punchy falsifiable headline per sim, derived from the actual numbers, rendered huge above the result card: *"70% of the CO2 win comes from one corridor."* / *"This plan pays for itself in 3.1 years, then it's pure revenue."* During autopilot, one insight per iteration so the agent narrates its own reasoning.
*Sketch:* one extra string field in the compiler/sim JSON response + one big headline component above `ResultCard`. ~1 field end-to-end. Also wire resident chat answers to cite their own before/after numbers inline (P(bus) 14%→61%, 38→22 min) with those probabilities pinned in the dossier — converts "cute chatbot" into "defensible evidence."

### #3 — Council Brief export — FUNDABILITY CLINCHER, do if 45 min spare
One-click shareable council-ready page (and auto at autopilot convergence): policy in plain English, parsed levers, CO2 t/yr saved, $/tonne, annual cost/revenue, equity-by-income line, top 3 Town Hall grievances, map snapshot, footed with real sources (GTFS mdb-725, StatCan 2021, emission factors). Claude writes the 3-sentence exec summary. Render to `/brief` route or PNG via hidden canvas. This is the artifact that turns "cool sim" into "thing the Town of Oakville buys" — aimed straight at the municipal judges in the room.

---

## PART 3 — Build order (ROI-ordered, top-down until out of time)

1. **(10 min) Vehicle scale + pixel clamps + fewer vehicles** — stops the amateur tell. (1.2)
2. **(10 min) Lighting: setLight polar 83 + deck ambient 1.15 + matched sun** — flat → volumetric, the single biggest look upgrade. (1.4)
3. **(10 min) Sky desaturate + atmosphere-blend inversion + warm water/ground + building ramp/H + opacity 1.0.** (1.5, 1.6)
4. **(10 min) Camera: zoom 16.6/pitch 62, STREET pitch 68, three-stage `diveTo`.** (1.1)
5. **(15 min) Slow idle auto-orbit** ~2.2°/s in the existing rAF `step()`, stop on `mousedown`/`wheel`/`touchstart`, resume 4 s after last interaction — turns map into flyover. (cheap win)
6. **(15 min) Real car-color buckets + jitter at spawn; hot emissive ripple palette + white switch-flare.** (1.3)
7. **(10 min) Commit art-direction: dark-glass panels** `rgba(14,14,18,0.72)` + `backdrop-filter:blur(16px)`, kill the white pills; move attribution bottom-right. (1.7, product coherence)
8. **(20 min) Named Insight** end-to-end (Part 2 #2).
9. **(45–60 min) Flight Recorder** off demo cache (Part 2 #1).
10. **(45 min, only if time) Council Brief** (Part 2 #3).

Cheap wins to fold in while touching the above: soft contact-shadow blob under each vehicle (dark ScatterplotLayer ellipse, ~30% alpha, offset ENE away from sun) to kill the floating-model feel; verify interleaved depth occlusion (a car must disappear behind a tall building); CSS vignette + 2% grain overlay on the map container; optional lake sun-glitter streak `#ffe3b0` ~20% alpha.

On-screen verification checklist: (1) car ≈ 1/4 of a 20 m building; (2) SW faces visibly brighter than NE; (3) a car occludes behind a building; (4) idle 5 s → slow orbit, touch → stops; (5) warm amber horizon band → dusty blue up, foreground crisp; (6) ripple is the brightest event on screen.
