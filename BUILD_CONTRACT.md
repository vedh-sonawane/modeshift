# MODESHIFT — BUILD CONTRACT (read before writing any code)

This is the shared interface spec so independently-built modules integrate on the first try.
The product vision is in `CLAUDE.md` — read §7 (design) and §5 (simulation) especially.
**Design mandate: this must look like a six-figure municipal mission-control system, NOT a
student dashboard or a default Tailwind/shadcn template. Dark, cinematic, precise.**

## Repo layout
```
backend/app/
  config.py          # DONE — MODEL const, paths, DEMO_MODE, COMFY_URL, N_RESIDENTS
  schemas.py         # DONE — Mode, IncomeBand, Resident, Policy+Levers, SimResult, etc.
  ai/claude_client.py# DONE — complete_json(), stream_text(), complete_text() w/ demo cache
  data/emission_factors.json # DONE
  data_loaders/loaders.py    # load gtfs/census/zones/go/emissions -> typed python
  sim/population.py          # build_population() -> list[Resident]
  sim/engine.py              # Simulator: calibrate(), run(policy) -> SimResult + per-resident modes
  ai/policy_compiler.py      # compile_policy(text) -> Policy
  ai/resident_chat.py        # stream_resident_reply(resident, policy, history, msg)
  ai/town_hall.py            # select_participants(...), stream_townhall(...), extract_grievances(...)
  ai/autopilot.py            # stream_autopilot(goal, budget, equity_constraint)
  main.py                    # FastAPI app: registers all routers, serves /assets, comfy proxy
  routers/*.py               # one router per feature (sim, policy, chat, townhall, autopilot, comfy)
data/                        # gtfs_oakville.json, census_oakville.json, zones_oakville.geojson,
                             # go_stations.json, SOURCES.md  (produced by data agent)
frontend/
  package.json, vite.config.ts, tsconfig.json, index.html, tailwind.config.ts, postcss.config.js
  src/main.tsx, src/App.tsx, src/index.css (design tokens)
  src/lib/api.ts             # typed fetch + SSE client
  src/lib/types.ts           # TS mirror of schemas.py
  src/store.ts               # zustand store (policy, simResult, residents, selected, phase)
  src/components/*           # Map, Hud, CommandBar, PolicyCard, Dossier, Chat, TownHall, Autopilot, Boot
assets/generated/           # AI-painted PNGs + manifest.json (ComfyUI, built in background)
```

## Integration rule (avoid file conflicts)
Each module owns its own file(s). `main.py` and `App.tsx` are written by the shell/scaffold
step with imports already pointing at the fixed paths above and **stub** implementations.
Feature agents REPLACE their own stub file with the real implementation, keeping the exact
export name/signature below. Never edit another module's file, package.json, main.py or App.tsx.

## HTTP API (backend, prefix /api)
- `GET  /api/bootstrap` -> `{ zones:GeoJSON, routes:[{id,name,color,path:[[lng,lat]]}],
    goStations:[{name,lng,lat}], residents:[{id,home:[lng,lat],work:[lng,lat],mode}],
    baseline:SimResult, calibration:CalibrationRow[], palette:{mode:[r,g,b]},
    sources:[{name,url,license,kind}], assets:manifest }`
    (residents sample: send ALL N for particles but compactly; coords are [lng,lat] for deck.gl)
- `POST /api/compile_policy` body `{text}` -> `Policy`
- `POST /api/simulate` body `{policy:Policy}` -> `{ result:SimResult, modes:[{id,mode}] }`
    (modes = new per-resident mode for every resident, for the recolour ripple)
- `GET  /api/resident/{id}` -> `{ resident:Resident, before:{mode:prob}, after:{mode:prob} }`
- `POST /api/chat/{id}` (SSE, text/event-stream) body `{policy?,messages:[{role,content}]}`
    -> events `data: {"delta":"..."}` then `data: {"done":true}`
- `POST /api/townhall` (SSE) body `{policy}` -> events `{"speaker":{id,name},"delta":"..."}`,
    then `{"grievances":Grievance[]}`, then `{"done":true}`
- `POST /api/autopilot` (SSE) body `{goal,budget_annual,protect_low_income:bool}`
    -> events `{"node":AutopilotNode}` per iteration, then `{"best":AutopilotNode,"done":true}`
- `POST /api/comfy/paint` body `{prompt,kind}` -> `{job_id}` ; `GET /api/comfy/status/{job_id}`
    -> `{status:"pending|done|error", file?}` (live Arc generation; optional wow feature)
- Static: mount `assets/generated/` at `/assets`. Serve `manifest.json` too.

## Backend function signatures
```python
# data_loaders/loaders.py
def load_all() -> "DataBundle"   # dataclass: zones(geojson dict), routes(list), stops(list),
                                 # go_stations(list), census(dict), emissions(dict)
                                 # Each loader degrades gracefully if a file is missing and sets
                                 # bundle.warnings[] (NEVER fabricate; mark approximate/estimate).

# sim/population.py
def build_population(bundle, n: int, seed: int) -> list[Resident]

# sim/engine.py
class Simulator:
    def __init__(self, bundle, residents): ...
    def calibrate(self) -> list[CalibrationRow]  # adjust ASCs to census; returns target vs model
    def run(self, policy: Policy | None = None) -> tuple[SimResult, list[tuple[int,str]]]
        # returns (result, [(resident_id, chosen_mode), ...]); policy=None => baseline
    # Must be vectorized numpy; a full run() < 300 ms so autopilot can iterate fast.

# ai/policy_compiler.py
async def compile_policy(text: str) -> Policy   # uses claude_client.complete_json w/ Policy schema

# ai/resident_chat.py
async def stream_resident_reply(resident, policy, before, after, messages) -> AsyncIterator[str]

# ai/town_hall.py
def select_participants(residents, before_after) -> list[dict]  # 3 most helped + 3 most hurt, income-diverse
async def stream_townhall(participants, policy) -> AsyncIterator[dict]  # {speaker,delta} ... 
async def extract_grievances(transcript, participants) -> list[Grievance]

# ai/autopilot.py
async def stream_autopilot(simulator, goal, budget_annual, protect_low_income) -> AsyncIterator[dict]
```

## Simulation requirements (the scored "20%", make it real — CLAUDE.md §5)
- Synthetic pop N=4000, deterministic (seed=42). No real personal data anywhere.
- Multinomial logit mode choice. Utility_m = ASC_m + β_ivt·IVT + β_wait·wait + β_access·access
  + β_cost·(cost/income_scale) + mode terms. Literature-style β, documented in code as assumptions.
- Calibrate ASCs to census mode shares: `ASC_m += ln(target_m / predicted_m)` iterated to convergence.
- Outputs: mode shares, annual commute VKT + CO2 (tonnes/yr), per-zone CO2, per-income-band Δ
  generalized cost (equity), annual policy cost estimate, cost per tonne CO2 saved.
- Lever→level-of-service mapping documented per lever with a cost estimate. Label estimates.

## DESIGN TOKENS (frontend — use these EXACTLY, same palette everywhere)
```
Base bg:        #05070A (near-black, never pure #000)
Panel:          rgba(14,18,24,0.72) + backdrop-blur, 1px border rgba(255,255,255,0.08)
Panel glow:     subtle inset + faint outer cyan at 4% on active
Text primary:   #E6EDF3   secondary: #8B98A8   dim: #55606E
Mode palette (map + charts + legend, identical to schemas MODE_COLORS):
  car  #FF8A4C   bus #3CDCF0   go #A878FF   bike #B0F050   walk #E2E8F0
Positive/good: #3CDCF0 (cyan)   Warning/bad: #FF8A4C (amber)   CO2-down: lime
Fonts (bundle via @fontsource — NO external CDN, demo must work offline):
  UI:      "Space Grotesk" (@fontsource-variable/space-grotesk)
  Numbers/labels/mono: "JetBrains Mono" (@fontsource-variable/jetbrains-mono)
  Headings: tight letter-spacing (-0.02em). HUD section labels: 11px, uppercase, letter-spacing 0.12em, dim.
Numbers: ALWAYS tabular mono (font-variant-numeric: tabular-nums), animated count/roll.
Motion:  everything eases (cubic-bezier(0.22,1,0.36,1)), 180–420ms; panels slide+fade in;
         numbers roll; NO instant jumps; 60fps. framer-motion.
Map:     CARTO Dark Matter style https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json
         (free, no key). pitch ~50°, slight bearing, Lake Ontario in frame. Attribution required.
Particles: deck.gl TripsLayer, thousands of commuters along home->work, fading trails, looping time,
         coloured by mode. On policy apply: staggered recolour ripple outward from affected corridor.
NO: purple "AI" gradients, emojis, cartoonish gradients, generic card grids, default component library look.
```
Center of the map is sacred — HUD panels float at edges, never cover it.

## Frontend deps (package.json)
react, react-dom, maplibre-gl, deck.gl (@deck.gl/core @deck.gl/layers @deck.gl/react @deck.gl/geo-layers),
framer-motion, zustand, @fontsource-variable/space-grotesk, @fontsource-variable/jetbrains-mono;
dev: vite, @vitejs/plugin-react, typescript, tailwindcss@3, postcss, autoprefixer, @types/*.
Vite dev server proxies `/api` and `/assets` to http://127.0.0.1:8000.

## Offline / demo safety
- Fonts bundled (no CDN). Basemap is the only external GET (fine; has offline fallback bg color).
- AI responses cached in demo_cache/ via claude_client. Generated art baked into assets/generated/.
- If assets/generated/manifest.json lacks a key, the UI falls back to a procedural/geometric version.
