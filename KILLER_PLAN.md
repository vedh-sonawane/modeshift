# MODESHIFT — KILLER PLAN (synthesis / product-lead decision)

Date: 2026-12-05. This is the decision doc. Three research reports read
(`research/model-realism.md`, `research/killer-feature.md`, `research/cinematic-upgrades.md`)
and the live engine checked (`backend/app/sim/engine.py`). Build order is deadline-first
(submit 5:20 PM). Everything below is what we build NOW, in order.

---

## 1. THE ONE KILLER FEATURE: "Glass Box" + live Co-Benefit $ Ledger

**Name:** Glass Box — the self-explaining model with a live dollar co-benefit ledger.

### Why it wins (the whole pitch, in one feature)
Every incumbent is either dumb-but-trusted *data* (Replica), rigorous-but-opaque *models*
(PTV Visum — literally "the great Black Box of urban transport," 67% of planners distrust its
behavioural outputs), or pretty-but-shallow *games* (A/B Street, Remix). Nobody combines a
calibrated behavioural model + plain-English entry + a **self-explaining, honest, dollar-valued**
output. That intersection is our product, and this feature is the one that makes it legible.

It is a **rubric quad-hit** and it is the cheapest high-impact feature on the board because it is
~90% a presentation layer over numbers the engine already emits:
- **Innovation (15):** a model that explains its own utility deltas in English = "not a descendant of existing technology."
- **Impact (10):** monetized public-health/safety/air-quality = "industry-transforming."
- **Practical Viability (10):** the $ figure is the number a councillor votes on = "clear capitalizable profitability." This is literally the $50-150k consultant study, replaced.
- **Theme (15):** greener communities, counted in dollars.

### Two linked moves

**(a) Co-Benefit $ Ledger** — a second animated counter next to CO2.
Turns "CO2 down 12%" into **"+$4.1M/yr avoided health + safety value."**

**(b) Glass Box Explainer** — one click reads the model's actual utility deltas and writes an
auditable, plain-English "why 1,900 drivers switched," citing the model's own numbers. The literal
antidote to the black-box distrust. Reuses the resident-chat SSE + demo-cache infra, so it's cheap.

### Exact implementation steps

**Data — `data/SOURCES.md` + an `emissions`-style JSON block (`cobenefit_factors_cad_per_pkm`), all labelled `estimate`:**
- Walk health benefit **+$1.68/km** (VTPI *Active Transport Benefits*, range 1.23–2.50)
- Bike health benefit **+$1.12/km** (VTPI, range 0.82–1.67)
- Air-quality benefit per car-km removed **+$0.028/km** (VTPI)
- Collision cost: walk **−$0.24/km**, bike **−$0.37/km** (VTPI *Accident Costs*; net still strongly positive)
- Toronto *Road to Health* anchor for the pitch: walk+cycling ≈ 120 deaths/yr prevented, >$100M/yr.

**Engine — `backend/app/sim/engine.py` (~20 lines, stays <300 ms):**
- `exp_pkm` (shape `(n,5)`) is already returned by `_co2_and_vkt()`. In `_cache_baseline()`
  (the method that sets `self._base_zone_co2` around line 297), also cache `self._base_exp_pkm`.
- In `run()` after `co2, vkt, exp_pkm = self._co2_and_vkt(...)` (line ~352), compute
  `delta_pkm = exp_pkm.sum(0) - self._base_exp_pkm.sum(0)` (per-mode vector).
  Scale by `self.scale` and `WORKDAYS` to annualize (pkm are per one-way trip × TRIPS already —
  reuse the exact annualization the CO2 line uses so units match).
- `health = walk_delta*1.68 + bike_delta*1.12`; `collision = walk_delta*0.24 + bike_delta*0.37`;
  `air = max(0, -car_delta)*0.028`. All factors in one module-level `COBENEFIT` dict.
- Add fields to `SimResult`: `health_benefit_dollars_yr`, `air_quality_benefit_dollars_yr`,
  `collision_cost_dollars_yr`, `net_cobenefit_dollars_yr`, and the headline
  `social_value_dollars_yr = net_cobenefit − net_policy_cost`. All carry `is_estimate=True`.

**API:**
- Ledger: **no new endpoint** — fold the `$` fields into the existing `/simulate` + autopilot-iteration
  payloads (`backend/app/routers/sim.py`, `autopilot.py`). Autopilot then optimizes on **net social value**,
  not just CO2 → a two-number closing line.
- Glass Box: add `POST /explain` (SSE stream) in a new/`chat.py`-adjacent router, reusing the Claude
  client + demo-cache pattern. Payload = before/after mode shares + top-N utility-delta drivers
  (which lever moved which mode-cost for which income band — we have the utility arrays) + the $ ledger.
  System prompt: *"You are the model explaining itself to a city councillor. Use ONLY the numbers
  provided. 3–4 sentences, plain English, name the mechanism and who gained/lost. No hype; label
  estimates."* Cache the demo run's explanation to `demo_cache/`.

**UI (`HeroCO2.tsx` / `ResultCard.tsx` + right HUD):**
- Under the CO2 counter add a second mono roll counter **"Social value $/yr"** rolling *up* as CO2
  rolls *down*, with a thin stacked bar: health / air-quality / revenue − collision − policy cost.
  One strict colour per component.
- `ResultCard` gets an **"Explain this ▸"** affordance → slides open a panel streaming the Glass Box
  text, with the 2–3 driving utility-deltas rendered as tiny labelled tick rows (auditable, not a chat
  bubble). Say it once on stage: *"Most transport models are a black box the public is documented to
  distrust — ours explains every switch, in dollars and in English."*

**Cut order within the feature:** ship the **ledger (engine + counter)** first (~40 min, the
business-model proof). The **explainer** is the wow second and is cheap once ledger data exists.

---

## 2. REALISM RECALIBRATION (coefficients, targeting, mode-shift cap)

**Status check:** the engine was already partly fixed — `B_IVT=-0.035`, `B_WAIT=-0.055`,
`B_ACC=-0.045`, `B_COST=-0.13` → implied central VOT `=(0.035/0.13)*60 ≈ $16/hr`, which is inside
the defensible band. **Keep these.** The remaining work is guardrails + validation evidence, not a
coefficient overhaul.

### Exact coefficient values (confirm / lock)
| Coefficient | Value | Rule |
|---|---|---|
| `B_IVT` | **−0.035 /min** | keep |
| `B_WAIT` | **−0.055 /min** | ≈ 1.6× IVT (lit. says 2–2.5×; acceptable, consider −0.07 if waits read too cheap) |
| `B_ACC` | **−0.045 /min** | ≈ 1.3× IVT (lit. ~2×; fine) |
| `B_COST` | **−0.13 /$** before income scaling | keep |

**Targeting rule (assertion to ADD to engine import time):**
```python
VOT = (B_IVT / B_COST) * 60            # $/hr, central band
assert 8.0 <= VOT <= 35.0, f"implied VOT {VOT:.1f} $/hr out of defensible range"
```
Per-band effective VOT after `cost/income_scale` must land ~$12/hr low-income → ~$30/hr high-income.
If a band falls outside, it's an income-scale bug, not a coefficient bug.

### The sane mode-shift upper bound to FLAG (the headline guardrail)
A single policy realistically moves **citywide car mode share 1–8 points, rarely >15**. The gold
yardstick (VTPI/Washbrook SP table): **$9/day parking ALONE only moves drive-alone 83%→49%**; $6
alone → ~62%. Crushing car share below ~20% needs $9 parking **and** a $9 toll together.

Add two guardrails, surfaced in the UI (a small amber "plausibility" chip on the result card):
1. **Flag any single policy shifting citywide car mode share > ~12 points** (hard-review band >15).
2. **Flag CO2 reduction > ~15–20%** from one lever. (2–10% is realistic for a strong measure.)
3. **Ex-driver share check:** only **10–50%** of *new transit riders* should be ex-drivers; if the
   model routes ~100% of discouraged drivers to transit it overstates car→transit. Our deterministic
   inverse-CDF realization already spreads switchers across modes — verify this ratio and show it.

### Elasticity validation (free rubric "objective evidence" — add to the Calibration panel)
Run these perturbations at startup and display target-vs-model:
- +10% transit fare → ridership **−3 to −4%** (fare elasticity ~−0.35)
- +10% frequency → ridership **+5%** (service elasticity ~+0.5)
- $6/day destination parking → drive-alone there **−15 to −25%**, citywide car share **−2 to −5 pts**

This panel is our single strongest credibility artifact — it is nearly free and it directly answers
the "is this real / how accurate?" judge question.

---

## 3. TOP CINEMATIC UPGRADES (max wow / min risk)

All reuse the existing `MapView.tsx` (`rippleSeq`, `switched`, per-vehicle color logic, `epochRef`).
Drive everything from **one shared clock** (`rippleStart`/`epochRef`) so the policy-apply beat lands
as a single synchronized moment, not separate toggles.

**Build these three (ranked):**

1. **Mode-shift WAVE sweeping from the policy corridor** (WOW 5 / effort 2) — *the cheapest
   unforgettable win, ~20 lines, no new layer.* On apply, store `rippleStart` + epicenter (corridor
   centroid from the policy compiler). In `step()`, a vehicle reveals its *new* color only once the
   wavefront `front = (now-rippleStart)*WAVE_SPEED` passes its distance to the epicenter; boost
   alpha/scale for vehicles within ±band of the front. Add a faint expanding `ScatterplotLayer` ring
   (radius = `front`) for a literal blast-wave. Recolor reads as a physical shockwave.

2. **O-D arc flows on apply** (WOW 5 / effort 2). `ArcLayer` home→work for `switched` residents,
   source color = old mode, target color = new mode, width pulsed on `epochRef`. Build `data` ONCE in
   the residents effect (not per frame). Fire on the CO2 roll-down beat; fade after ~4 s on the
   existing ripple-reset timer. "The city re-decided," made visible.

3. **Zones colored + extruded by CO2** (WOW 4 / effort 2 — also a rubric "objective evidence" hit).
   A `GeoJsonLayer` of the ~8–10 zone polygons, `extruded`, `getElevation`/`getFillColor` driven by
   per-zone CO2 intensity (already in sim output); on apply, improved zones cool amber→cyan, dirtiest
   stay hot. Animate via the same ripple clock so it joins the wave. The skyline becomes the chart.

**If green on time (in this order):** TripsLayer fading trails (brief explicitly wants it; reuse the
`pts`/`cum` polylines, build once), then auto-orbit idle/boot camera (cheap, trailer-grade).

**Load-bearing gotchas (do not trip on these):**
- **Skip bloom / `PostProcessEffect`.** It only works interleaved from deck.gl **v9.2** (we're `^9.0`),
  and standalone `@luma.gl/shadertools` can load a second luma core that throws. If glow is wanted, use
  the **CSS composite fallback** (`filter: blur()` + `mix-blend-mode: screen`) — 80% of the look, none
  of the dependency risk. Not worth deadline time otherwise.
- `step()` rebuilds all layers every frame → new layers' `data` must be built once; mutate only
  `currentTime`/`updateTriggers`, or FPS tanks.
- Keep `interleaved: true` (depth-sorts deck layers against MapLibre buildings).
- **Kick off the ComfyUI FLUX** sky/ground/avatar renders on the Arc **now** — they run async while we
  code; write PNGs to `frontend/public/textures/` so the demo works offline.

---

## 4. BUILD ORDER (P0 = must ship / P1 = if time)

Commit + push after each P0. The demo must never die — record every Claude call to `demo_cache/`.

### P0 — ship no matter what (in order)
1. **Engine: co-benefit $ ledger** — cache `_base_exp_pkm`, compute the 5 `$` fields, add to
   `SimResult`, fold into `/simulate` + autopilot payload. (~40 min) *Business-model proof.*
2. **UI: Social-value $ counter** rolling up beside the CO2 counter, with the stacked breakdown bar.
3. **Realism guardrails** — add the `VOT` assertion; add the citywide-mode-shift + CO2 + ex-driver
   plausibility flags; surface the amber chip on `ResultCard`. (~25 min) *Credibility.*
4. **Cinematic #1 Mode-shift WAVE** + **#2 O-D arcs** on apply, both on the shared ripple clock.
   *The money shot.*
5. **Glass Box `/explain`** SSE endpoint + "Explain this ▸" panel (reuses chat/SSE/demo-cache).
   *The wow + the anti-black-box line.*
6. **Record the full scripted demo to `demo_cache/`** (compile → simulate → explain → town hall →
   autopilot) so it replays offline. *Non-negotiable.*

### P1 — add if green on the clock
7. Elasticity-validation rows in the Calibration panel (nearly free "objective evidence").
8. Cinematic #3 zones extruded by CO2.
9. TripsLayer fading trails; auto-orbit idle/boot camera.
10. Council-ready one-pager export (Claude → printable memo) — cheapest "would a town pay?" closer.
11. FLUX sky/ground/avatar textures composited in (jobs already running async on the Arc).

### Cut order if behind (never cut P0 #1, #2, #4, #6)
Drop in this order: one-pager → zones extrude → trails/orbit → Glass Box explainer text (keep the
ledger counter) → elasticity rows. The ledger counter + the wave + arcs + a working CO2 roll-down are
the irreducible demo.

### Closing pitch line (what this plan buys)
> "Autopilot converged on a plan that cuts Oakville's commute emissions **20%** and returns **$X million
> a year** in health and safety value — for under $5M, without hurting low-income residents. And it can
> tell you, in plain English, exactly which 1,900 drivers switched and why."

Two numbers judges write down, an honest glass-box model behind them, on a city that glows.
