# MODESHIFT — Transport Model Realism & Calibration

**Purpose:** fix a credibility bug. A "make driving more expensive" policy produced **-46% CO2** with **45% of commuters switching mode** (car share 88% -> 45%). That is wildly unrealistic. This doc gives real-world elasticities and value-of-time (VOT) numbers so we can (a) set a defensible `b_cost` / `b_ivt` ratio, (b) know the plausible mode-shift magnitude for each policy lever, and (c) flag impossible results.

> **Headline fix:** A single transport policy realistically moves citywide mode share by **a few percentage points — rarely more than ~10-15 points even for aggressive pricing.** An 88% -> 45% car-share collapse from one policy is off by roughly an order of magnitude and should be hard-capped.

---

## 1. Value of Time (VOT) — the anchor for `b_cost` vs `b_ivt`

VOT is what the model implies a traveller will pay to save an hour. It equals `b_time / b_cost`. In a logit utility `U = ... + b_ivt·IVT(min) + b_cost·cost($)`, with IVT in **minutes** and cost in **dollars**:

```
VOT ($/hour) = (b_ivt per minute / b_cost per dollar) × 60
=> b_ivt / b_cost = VOT($/hr) / 60
```

### Empirical commuter VOT ranges

| Source | VOT (commuter, local) | Notes |
|---|---|---|
| USDOT BCA Guidance (2024/2025) | **50% of average wage rate** for local personal/commute travel | The standard government anchor |
| Steimetz & Brownstone (mixed logit, revealed pref.) | **~$21.46/hr (median) ≈ 93% of wage** | Peak commuters value time near full wage |
| Litman review of logit studies | **~$9-21/hr** spread across studies | Varies by income, mode, data |
| Transport Canada | business time −25% if productive en route | affects business, not commute |
| USDOT air personal (context only) | $47.70/hr | long-distance, NOT applicable to local commute |

**For a mid-income Oakville commuter (~$35-45/hr gross wage), 50% of wage => VOT ≈ $17-22/hr.** Use **VOT ≈ $18/hr** as the central calibration target (lower-income bands lower, higher-income higher — this is exactly what income-scaling the cost term already does).

### Recommended coefficient ratio

With VOT = $18/hr:

```
b_ivt / b_cost = 18 / 60 = 0.30   (IVT in minutes, cost in dollars)
```

Concretely, pick a literature-plausible IVT coefficient and derive cost:

| Target VOT | b_ivt (per min) | implied b_cost (per $) |
|---|---|---|
| $12/hr (low-income band) | −0.030 | **−0.150** |
| **$18/hr (central)** | **−0.030** | **−0.100** |
| $30/hr (high-income band) | −0.030 | **−0.060** |

> **Diagnosis of the bug:** an 88% -> 45% shift almost certainly means `b_cost` is far too large relative to `b_ivt` (VOT implied is only a few $/hr, so a $10 charge dominates the utility). Check your current implied VOT: `VOT = (b_ivt/b_cost)×60`. If it is below ~$8/hr or above ~$35/hr for the central band, it is out of range. Target **$15-22/hr** for the central income band.

Standard literature coefficient signs/magnitudes to sanity-check against: `b_ivt ≈ −0.02 to −0.05 /min`, `b_wait ≈ 2-2.5 × b_ivt` (waiting feels ~2x worse than in-vehicle), `b_access ≈ 2 × b_ivt`, `b_cost ≈ −0.05 to −0.15 /$` (before income scaling). Keep `b_cost` in this band and the VOT comes out right.

---

## 2. Elasticities (VTPI "Understanding Transport Demands and Elasticities", Litman)

These are the authoritative reference numbers. **Elasticity = % change in demand per 1% change in the driver.** Our logit should reproduce these when we perturb a lever.

### Transit fare elasticity (ridership wrt fare)
- Overall ≈ **−0.33 to −0.40** (short run); **−0.4 short / −0.56 medium / −1.0 long run** for bus.
- Bus short-run: large cities **−0.36**, smaller cities **−0.43**.
- Rail: **−0.30 short → −0.60 long**.
- Peak **−0.18 to −0.27** (less elastic); off-peak **−0.39 to −0.46** (more elastic).
- Discretionary/"choice" riders are more elastic than transit-dependent riders.

### Transit service / frequency elasticity (ridership wrt service)
- **Headway/frequency elasticity ≈ +0.5** (a 1% frequency increase → ~0.5% ridership).
- Service expansion (new coverage) ≈ **+0.6 to +1.0**.

### Parking price elasticity (vehicle trips wrt parking price)
- **Vehicle trips: −0.1 to −0.3** (typical). VMT long-term ≈ **−0.07**.
- Frank et al. (2011): raising parking fees ~$0.28 → $1.19/hr cut **VMT 11.5%, emissions 9.9%**.
- Shifting from **free to cost-recovery parking reduces auto commuting ~10-30%**; ~35% of auto commuters *say* they would consider another mode if made to pay.

### Fuel / vehicle-cost elasticity (VKT wrt cost)
- VKT wrt fuel price: **−0.1 to −0.3 short run, ~−0.3 long run**.
- A parking charge of **$1.50-2.00/trip ≈ same effect as that fuel-price increase**.

### Road / congestion toll elasticity
- Traffic volume wrt toll: **−0.1 to −0.45**; cordon tolls reduce volumes **12-22%** (implies **−0.2 to −0.3** elasticity).

---

## 3. Expected mode-shift magnitude per policy (the reality check)

What a **single** citywide policy actually does. Use these as both calibration targets and plausibility caps.

| Policy lever | Realistic citywide effect | Source evidence |
|---|---|---|
| **Bus frequency improvement** (e.g. double frequency on a corridor) | Transit ridership +0.5% per +1% frequency → a corridor doubling lifts *that corridor's* transit use, but **citywide transit mode share typically +1 to +4 points** at most for a major service upgrade | VTPI headway elasticity +0.5; CMAP: full service package (freq+coverage+speed) = +3.58% transit share |
| **$10/day parking charge** at a destination | Drive-alone share drops **~10-25%** *at that destination* for priced commuters; citywide car mode share moves **a few points** | VTPI: free→priced parking −10-30% auto; Washbrook table below |
| **Free transit** (fare = $0) | Ridership up via fare elasticity, but **only 10-50% of new trips come from cars** (rest are former walk/bike/new/induced trips). Net car-share reduction usually **small, a few points**; many new riders are not ex-drivers | VTPI: "10-50% of added transit trips substitute for an auto trip" |
| **Bike lanes** (corridor) | Bike mode share gains are **real but modest citywide (often <1-3 points)**; concentrated near the corridor. High modeled shares (~24%) only occur in bike-dominant contexts, not typical N. American suburbs | VTPI; JTLU bike-lane studies |
| **Congestion cordon / charge** ($5-15/day) | **Affected vehicle trips −10 to −30%**; London: cordon car traffic **−22%**, of the reduced car trips **~55-60% shifted to transit**. Citywide car *mode share* over years fell ~46%→36% (a long-run, multi-measure trajectory, not one instant jump) | TfL; VTPI |

### Gold-standard calibration table — VTPI / Washbrook, Haider & Jaccard (2006), Vancouver commuters

Drive-alone mode share under combined **road toll × parking fee** (survey-based stated preference). This is the single best realism yardstick because it is *combined aggressive pricing* and still does not collapse car share the way our bug did:

| Road toll ↓ / Parking → | Free | $1 | $3 | $6 | $9 |
|---|---|---|---|---|---|
| **$0** | 83% | 80% | 74% | 62% | 49% |
| **$1** | 78% | 75% | 68% | 55% | 42% |
| **$3** | 68% | 65% | 56% | 43% | 30% |
| **$6** | 56% | 52% | 43% | 31% | 21% |
| **$9** | 50% | 46% | 37% | 26% | 17% |

Read this carefully: a **$9/day parking charge alone** (top row, right) only drops drive-alone from **83% → 49%** — and that is a very steep, upper-bound stated-preference result. A realistic **$6 parking charge alone → ~62%** (≈ −21 points). To crush car share below ~20% you need **$9 parking AND a $9 road toll simultaneously.**

### Parking cash-out (Shoup, 8 case studies — strong real-world revealed data)
- Solo driving to work fell **~17%**; commute VMT fell **~12%** (range 5-24% across firms).
- Per 100 commuters: carpool +64%, transit +50%, walk/bike +33% — but off small bases; the *net* drive-alone drop is the ~17% figure.

---

## 4. Recommended calibration & guardrails for MODESHIFT

### Set the coefficients
1. Fix `b_ivt ≈ −0.03 /min`. Set `b_cost` so central-band **VOT = $15-22/hr** → `b_cost ≈ −0.08 to −0.12 /$` **before** income scaling. (With your income-scaled cost term, `b_cost/income_scale`, make sure the *effective* VOT per band lands ~$12/hr low-income → ~$30/hr high-income.)
2. `b_wait ≈ 2.0-2.5 × b_ivt`, `b_access ≈ 2 × b_ivt`.
3. After setting these, **verify implied VOT in code**: `VOT = (b_ivt/b_cost)*60`. Assert it is in **$8-35/hr**. If the bug persists, `b_cost` is still too strong.

### Validate against elasticities (add to the Calibration panel as "objective evidence")
Run these perturbation tests; the model should reproduce roughly:
- +10% transit fare → transit ridership **−3 to −4%** (fare elasticity ~−0.35).
- +10% frequency → transit ridership **+5%** (service elasticity ~+0.5).
- $6/day parking charge at a destination → drive-alone there **−15 to −25%**, citywide car share **−2 to −5 points**.
- A single aggressive pricing policy should **never** move citywide car mode share by more than ~**15 points**.

### Hard sanity caps (flag in UI)
- **Flag any single policy that shifts citywide mode share > ~10-15 percentage points.** Plausible single-policy range is **1-8 points**; >15 is almost certainly a coefficient error.
- **Flag CO2 reductions > ~15-20%** from one policy. Commute CO2 cuts of 2-10% are realistic for strong measures; -46% from one lever is not.
- Cross-check: the share of *new transit riders who are ex-drivers* should be **10-50%**, not ~100%. If your model converts every discouraged driver straight to transit, you are overstating car→transit and understating car→carpool/bike/walk/forgone-trip.
- Tie the particle/CO2 animation magnitude to these caps so the demo visibly moves "a believable amount," not a cartoonish collapse.

---

## 5. Sources

- VTPI — *Understanding Transport Demands and Elasticities* (Litman): https://www.vtpi.org/elasticities.pdf
- VTPI — *Transit Elasticities* / TDM Encyclopedia Transportation Elasticities: https://www.vtpi.org/tranelas.pdf , https://www.vtpi.org/tdm/tdm11.htm
- Washbrook, Haider & Jaccard (2006), Vancouver commuter pricing SP study — reported in VTPI elasticities doc (Table 23).
- Frank et al. (2011) parking-fee VMT/emissions result — via VTPI.
- Shoup / Evaluating the Effects of Parking Cash Out: Eight Case Studies: https://escholarship.org/uc/item/5nc6w2dj ; summary: https://accessmagazine.org/spring-1993/cashing-out-employer-paid-parking/
- Steimetz & Brownstone, *Estimating Commuters' Value of Time with Noisy Data* (mixed logit, ~$21/hr median): https://sites.socsci.uci.edu/~dbrownst/Steimetz.pdf
- USDOT — *Benefit-Cost Analysis Guidance* (50% of wage for local/commute VOT): https://www.transportation.gov/sites/dot.gov/files/2024-11/Benefit%20Cost%20Analysis%20Guidance%202025%20Update%20%28Final%29.pdf ; *The Value of Saving Travel Time*: https://www.transportation.gov/sites/dot.gov/files/docs/USDOT%20VOT%20Guidance_0.pdf
- TfL — London congestion charge impacts (car traffic −22%, 55-60% of reduced trips → transit): https://content.tfl.gov.uk/impacts-monitoring-report-2.pdf
- CMAP Transit Ridership Growth Study (single policy ~0.75-3.58% transit-share gains): https://cmap.illinois.gov/wp-content/uploads/Transit-Ridership-Growth-Study_final.pdf
