# MODESHIFT — Killer Feature / Differentiation Research

Date: 2026-12-05. Goal: find the one or two features that make judges stop and remember us, matter to a real municipal customer (Town of Oakville / Halton are literally in the room), and are buildable today on our existing stack (numpy logit engine in `backend/app/sim/engine.py` + FastAPI + Claude + deck.gl 3D map).

---

## 1. What the leading real tools already do (so we don't reinvent, we out-flank)

| Tool | What it's great at | What it canNOT do (our opening) |
|---|---|---|
| **Replica HQ** | Industry-standard O-D mobility data from mobile/connected-vehicle/parcel data; calibrated multimodal trip tables. Sells trusted *data*. | It's a **data/analytics** product, not a *policy what-if* tool. You can't type "run the Dundas bus every 10 min" and watch residents re-decide. No agentic optimizer, no conversational residents. Enterprise, expensive, slow onboarding. |
| **UrbanFootprint** | Land-use scenario modeling with **full co-benefits analysis** (public health, household cost, GHG, energy). Strong equity/health data layers. | Land-use first, not transport-mode-choice first. Heavy GIS tool for professional planners; not real-time, not conversational, no live agent. Confirms co-benefits sell — but nobody makes them *live + explorable*. |
| **Remix (Via)** | Transit network drawing + **equity-first workflow** + best-in-class **public engagement** (public view, commenting, Presentation Studio). Federal-grant equity analysis. | Draw-the-network tool, not a demand model that predicts who switches modes. Equity is descriptive (who's near service), not *who gains/loses generalized cost under a priced policy*. No AI. |
| **A/B Street** | Beautiful open-source OSM micro-sim game; edit a street, see cars/bikes/peds react. Cult following, great for 15-min-city advocacy. | Micro-simulation of *traffic flow*, not **mode choice** / town-wide emissions / cost / equity. A game, not a decision tool a town buys. No calibration-to-census, no $, no AI. |
| **PTV Visum / RSG / MATSim** | The six-figure consultant-grade four-step and activity-based models. Maximum rigor. | Exactly the **black box** planners and the public distrust (see below). Weeks to set up, opaque, no natural-language entry, no live agent, hostile UI. This is the incumbent we're explicitly replacing. |
| **Google Project Green Light** | AI tunes traffic-signal timing to cut idling emissions at intersections. | Signal-level optimization only; not a policy/mode-shift planning tool. Different problem. |

### The three real, documented gaps we can own
1. **The "Black Box" trust crisis.** Transport models are literally called *"the great Black Box of urban transport."* A survey of planners found **67% agree models are poor at/ opaque about induced and behavioural effects**, and the opacity "creates distrust towards results" — proponents are even accused of hiding behind it to manipulate forecasts. No incumbent explains *why* a resident switched. (ResearchGate; GIZ/SUTP; sciencedirect survey.)
2. **Induced-demand dishonesty.** The standard justification tool for road-widening "ignores induced demand" and is called "bogus." A model that is *honest about rebound/induced effects* is a credibility weapon. (Transportation for America; Aalborg.)
3. **Co-benefits are real money but never shown live.** Active-travel health benefits are well-monetized in the literature — walking ≈ **$1.68/km**, cycling ≈ **$1.12/km** of societal benefit; Toronto walking+cycling prevents ~**120 premature deaths/yr, >$100M/yr**. UrbanFootprint proves cities buy co-benefits — but nobody makes them *roll live on a map the second you apply a policy*. (VTPI; NACTO; City of Toronto Road to Health.)

**Strategic read:** the incumbents are either dumb-but-trusted *data* (Replica), rigorous-but-opaque *models* (Visum), or beautiful-but-shallow *games/drawing tools* (A/B Street, Remix). Nobody combines a calibrated behavioural model + plain-English entry + a *self-explaining, honest, co-benefit-aware* output + a live agent. That intersection is our whole product. The killer features below each stab at one incumbent weakness.

---

## 2. Five candidate killer features (ranked by wow × feasibility)

Scoring: Wow (judge "stop and remember"), Muni value (real customer), Feasibility (buildable in 1–3 hrs on our stack today). All out of 5.

### #1 — "Glass Box": the self-explaining model + live co-benefit ledger  ·  Wow 5 / Muni 5 / Feas 5  ·  **TOP PICK**
Directly kills gaps #1 and #3 at once. Two tightly-linked moves:
- **(a) Co-benefit ledger ($):** alongside the CO2 counter, show the *dollar* public-health + safety + air-quality value the policy unlocks, computed from the exact per-km mode shifts the engine already produces (walk +$1.68/km, bike +$1.12/km, minus collision risk, plus air-quality $0.028/km). Turns "CO2 down 12%" into **"$4.1M/yr in avoided health costs"** — the number a councillor and the Town of Oakville actually vote on.
- **(b) Glass Box explainer:** one click on the result → Claude reads the *actual utility deltas* the logit computed and writes a plain-English, auditable "why": *"1,900 Toronto-bound drivers switched to GO because the $10 parking charge raised their car generalized cost above GO's; low-income residents barely moved because few drive to GO today."* It cites the model's own numbers, not vibes. This is the literal antidote to the "black box distrust" that the whole industry is documented to have.

Why it wins: it's the **Theme/Impact/Innovation/Practical-Viability quad-hit** — monetized greener outcomes (Impact + Theme), a genuinely novel interaction no competitor has (Innovation: "not a descendant of existing tech"), and the $ figure is the "would a town pay / capitalizable profitability" proof (Viability). It reuses engine data we already compute, so it's cheap. See the full build sketch in §3.

### #2 — Induced-demand / rebound honesty toggle  ·  Wow 4 / Muni 5 / Feas 4
A visible switch: "Naïve forecast" vs "MODESHIFT (induced demand on)." When on, car-capacity-freeing policies partially refill (latent trips, longer trips), and the honest CO2 number is *less rosy than the naïve one* — and we **say so on screen**. Pitch line: *"Every consultant model you've paid for ignores this and over-promises. We don't."* Enormous credibility with real planners; names the exact documented industry failure. Engine change is moderate (a rebound elasticity on freed car generalized cost). Slightly risky to explain in 3.5 min, so make it a Q&A / secondary beat, not the hero.

### #3 — Scenario A/B split-screen on the 3D map  ·  Wow 4 / Muni 4 / Feas 3
Freeze baseline on the left half of the map, policy on the right, synchronized camera; particles recolour only on the right; counters show both. Very demo-friendly ("before/after" is the universal planning ask; Remix sells on exactly this). Feasibility is the catch: deck.gl dual-viewport + duplicated particle layers is fiddly under time pressure. Great *if* time allows after #1; otherwise approximate with a baseline "ghost" overlay.

### #4 — Council-ready one-pager export  ·  Wow 3 / Muni 5 / Feas 4
One button → Claude generates a clean, branded PDF/printable memo: policy, CO2 + $ co-benefits, equity table, cost & payback, cited sources, "estimate" labels. This is the literal *deliverable* that replaces the $50–150k consultant study — the Practical-Viability money shot. Lower wow on stage (a PDF isn't cinematic) but it closes the "would a town pay?" question instantly. Cheap to build (we already have all the numbers + Claude). Strong **supporting** feature; mention/flash it, don't center the demo on it.

### #5 — "Ask the town" aggregate sentiment / grievance heatmap  ·  Wow 4 / Muni 3 / Feas 3
Extends the planned Town Hall: aggregate the structured grievances across *all* affected residents into a per-zone "political friction" heatmap on the map — where a policy is popular vs where it'll get angry delegations at council. Novel and very on-brand ("the human lens"), but it overlaps the Town Hall we're already building and adds map-layer work; treat as a stretch flourish on Town Hall, not a separate killer feature.

**Ranking:** #1 (Glass Box + co-benefit ledger) is the clear winner — highest wow, highest muni value, and *most* feasible because it's mostly a presentation layer over numbers the engine already emits. #4 is the cheapest credibility multiplier and should ship as support. #2 is the sharpest Q&A weapon. #3/#5 only if time remains.

---

## 3. Top pick — exact implementation sketch: "Glass Box + Co-Benefit Ledger"

### Data (add to `data/SOURCES.md`, all citable, all labelled "estimate")
Per-passenger-km societal co-benefit factors (VTPI / NACTO / City of Toronto *Road to Health*):
- Walk health benefit: **+$1.68/km** (range 1.23–2.50)
- Bike health benefit: **+$1.12/km** (range 0.82–1.67)
- Air-quality benefit per km shifted off car: **+$0.028/km**
- Collision/injury cost: walk **−$0.24/km**, bike **−$0.37/km** (net still strongly positive)
- Optional congestion-decongestion value per car-km removed (VTPI) — keep conservative.

Store as a JSON block `cobenefit_factors_cad_per_pkm` so it shows in the Evidence panel with sources, exactly like `emissions`.

### Engine change (`backend/app/sim/engine.py`) — small, reuses existing arrays
We already compute `exp_pkm` = expected passenger-km per resident per mode (shape `(n,5)`), and we already have baseline vs policy probabilities. Add one method that monetizes the *delta* in pkm by mode:

- In `run()`, after `co2, vkt, exp_pkm = self._co2_and_vkt(...)`, compute `base_exp_pkm` once (cache it in `_cache_baseline` next to `_base_zone_co2`).
- `delta_pkm = exp_pkm - base_exp_pkm` (per mode). Multiply by the per-km factor vector, sum walk+bike health, add air-quality value proportional to car-pkm *removed*, subtract collision cost on added active-pkm.
- Return new fields on `SimResult`: `health_benefit_dollars_yr`, `air_quality_benefit_dollars_yr`, `collision_cost_dollars_yr`, `net_cobenefit_dollars_yr`, and a headline `social_value_dollars_yr = net co-benefit − net policy cost` (so the hero number is "total annual value to Oakville"). All flagged `is_estimate=True`. ~20 lines, still well under 300 ms.

### API (`backend/app/routers/…`)
- No new endpoint needed for the ledger — fold the new `$` fields into the existing sim-result payload the `/simulate` (and autopilot-iteration) responses already return. The autopilot can then optimize on **net social value**, not just CO2 — a much stronger closing number.
- **Glass Box endpoint:** add `POST /explain` (SSE stream, same Claude client + demo-cache pattern as resident chat). Payload = the before/after mode shares, the top-N utility-delta drivers (which lever moved which mode-cost for which income band — we have `_utilities`/`_logsum` already), and the $ ledger. System prompt: *"You are the model explaining itself to a city councillor. Use ONLY the numbers provided. 3–4 sentences, plain English, name the mechanism and who gained/lost. No hype, label estimates."* Cache the demo run's explanation to `demo_cache/`.

### UI (deck.gl + right-panel HUD)
- Under the giant CO2 counter, add a second animated mono counter: **"Social value $ / yr"** (same roll animation), with a thin stacked breakdown bar: health / air quality / revenue, minus collision risk + policy cost. One strict colour per component.
- A small **"Explain this ▸"** affordance on the result card → slides open a panel that streams the Glass Box text, with the 2–3 driving utility-deltas rendered as tiny labelled tick rows (auditable, not a chatbot bubble). This is the on-screen proof that we are a *glass* box, said out loud once: *"Most transport models are a black box the public is documented to distrust — ours explains every switch, in dollars and in English."*

### Demo payoff / pitch wiring
- Hero moment stays the CO2 roll-down; the **new** beat is the $ social-value counter rolling *up* right after. Close line upgrade: autopilot converges on *"cut emissions 20% and return **$X million/yr in health and safety value** to Oakville, for under $5M."* Two numbers judges write down instead of one.
- Hits the rubric: Innovation (self-explaining honest model — "not a descendant of existing tech"), Impact ("life/industry-transforming" = monetized public health), Practical Viability ("clear capitalizable profitability" = the $ ledger + one-pager), Theme (greener communities, in dollars), Complexity (logit + monetized co-benefit ledger + LLM self-explanation, all visibly working).

### Cut order
If behind: ship the **co-benefit $ ledger** (engine + counter) first — it's ~40 min and is the business-model proof. The **Glass Box explainer** is the wow second; it reuses the chat/SSE/demo-cache infra so it's cheap once ledger data exists. Drop #3 A/B map before touching either.

---

## Sources
- [Replica HQ — Transportation Analytics Platform](https://replicahq.com/) · [Why Agencies Choose Replica](https://replicahq.com/post/why-agencies-choose-replica)
- [UrbanFootprint — co-benefits & public-health/equity data](https://urbanfootprint.com/solutions/ngos-and-nonprofits/) · [SGC: What is UrbanFootprint](https://sgc.ca.gov/tools/urban-footprint/what-is/)
- [Remix by Via — equity-first + public engagement](https://ridewithvia.com/products/remix) · [Integrating equity with Remix](https://ridewithvia.com/resources/integrating-equity-throughout-your-workflow-with-remix)
- [A/B Street (OSM traffic sim game)](https://github.com/a-b-street/abstreet) · [Zendot overview](https://zendot.org/en/posts/a-b-street-abstreet)
- [Traffic forecasts ignoring induced demand (Aalborg)](https://pdfs.semanticscholar.org/e153/c9640661ee44f921d69292560c4ad3d18d11.pdf) · [T4America: the forecast is bogus](https://t4america.org/2023/06/29/the-traffic-forecast-used-to-justify-your-road-widening-is-bogus/) · [GIZ/SUTP: Demystifying Induced Travel Demand](https://transformative-mobility.org/wp-content/uploads/2024/01/GIZ_SUTP_TD1_Demystifying-Induced-Travel-Demand_EN.pdf)
- [Experiences with transportation models — planner distrust survey (ScienceDirect)](https://www.sciencedirect.com/science/article/abs/pii/S0967070X16302888)
- [VTPI — Evaluating Active Transport Benefits and Costs (per-km $)](https://www.vtpi.org/nmt-tdm.pdf) · [VTPI — Accident Costs](https://www.vtpi.org/tca/tca0503.pdf)
- [NACTO — The Business Case for Active Transportation](https://nacto.org/wp-content/uploads/business_case_for_active_transportation_campbell.pdf)
- [City of Toronto — Road to Health (120 deaths/yr, >$100M)](https://www.toronto.ca/wp-content/uploads/2019/09/9682-Road-to-Health_ImprovingWalking_April2012.pdf)
