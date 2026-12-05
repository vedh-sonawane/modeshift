# MODESHIFT — Why it still reads GENERIC, and how to make it INSANE + fundable

Brutal, specific, opinionated. Written against the actual code in `frontend/src`
(App.tsx, MapView.tsx, index.css, CommandBar.tsx, ResultCard.tsx) — not generic advice.

The one-line verdict: **you built a competent transport sim with a nice map, but it
currently presents as "a dashboard on top of a map."** Judges and VCs remember *products
with a point of view and one unforgettable moment*. Right now MODESHIFT has neither a
visual signature nor a narrative signature. Below is exactly why, and exactly what to change
in the ~2–3 hours you have left.

The grand-prize bar this year is literally a quote from an Anthropic judge about the winner:
*"This feels like a product, not a hackathon project."* ([source](https://starfieldlabs.ai/ai-articles/winning-hackathon-projects))
Everything below is in service of that one sentence.

---

## PART 1 — The specific things making MODESHIFT read as GENERIC (and the fix for each)

### A. VISUAL / "it looks like a map with widgets on it"

**1. Your design system and your scene are at war with each other.**
`index.css` is an entire "Civic Editorial" dark system — near-black `#0a0b0d` surfaces, indigo
accent, Fraunces serif hero numbers. But `App.tsx` + `MapView.tsx` render a *light golden-hour
map* with *white 72%-opacity pills* (`rgba(255,255,255,0.72)`) and dark text. So half your UI is
a premium dark product and half is translucent white Apple-Maps chrome. This split is the #1
reason it feels generic: **there is no single confident art direction.** A judge can't tell if
this is a dark mission-control tool or a light consumer map.
→ **Fix (pick ONE, commit 100%):** Go *dark-glass-over-golden-city*. Keep the warm 3D city as the
only source of colour; make every panel a dark, low-opacity glass slab (`rgba(14,14,18,0.72)`,
`backdrop-filter: blur(16px) saturate(1.1)`, 1px `rgba(255,255,255,0.08)` hairline). Kill the
white pills in App.tsx top-right entirely. The contrast of cool-dark instruments floating over a
warm-glowing city *is* the Apple-flyover-meets-Palantir look you want. Do not leave it half light,
half dark.

**2. The vehicles are the thing that's breaking the illusion, and it's a one-number bug.**
`MapView.tsx` line 17: `SIZE = { car: 12, bus: 0.42, go: 0.95 }`. The comment says "exaggerated so
traffic reads from altitude." A car at `sizeScale: 12` on a 4.21-unit glTF renders ~50 m long —
*bigger than the buildings*. This is the single most amateur-looking thing on screen; it instantly
says "student project." Real flyovers read as premium *because scale is honest.*
→ **Fix:** Make the three vehicle sizes physically consistent. A real car ≈ 4.5 m, bus ≈ 12 m,
train car ≈ 24 m. With your model base units (car 4.21, bus 157, train 115) and meter-scale
scenegraph, solve each `sizeScale` so rendered length ≈ real length, e.g. roughly
`car ≈ 1.1, bus ≈ 0.09, train ≈ 0.22` (tune on screen — the point is cars must be SMALLER than
houses). Then compensate for "can't see them from altitude" the *right* way: **fewer, brighter
vehicles with emissive trails**, not giant ones. Add a subtle deck.gl `TripsLayer` glowing trail
behind each vehicle (the brief explicitly asked for this and it's not in the code) — 40 glowing
comet-trails reads as "a living city"; 2,200 oversized box-cars reads as "a parking lot of bugs."

**3. There is no camera choreography — the camera only moves when you poke it.**
`MapView.tsx` does a fly-in on `phase==='live'` and a flyTo on ripple, then sits still. A still
3/4 map is a screenshot; a *slowly, continuously orbiting* city is a flyover. Apple's entire
"cinematic" feel is gentle perpetual motion ([source](https://www.imore.com/ios-6-preview-maps-gives-you-flyover)).
→ **Fix:** Add a very slow idle orbit — increment `bearing` by ~1.2°/sec when nothing else is
animating (pause during user interaction and policy ripples). ~15 lines in your existing rAF
`step()` loop. This alone moves you from "map" to "flyover."

**4. Golden hour is only half-lit.** You set a warm sky and warm deck lights, but buildings are
flat cream (`#efe7d8 → #fbf6ec`) with no long shadows and no sun-side/shadow-side contrast. Golden
hour is *defined* by long raking shadows and warm-highlight/cool-shadow split. iOS 27's own team
says the difference between "a map" and "the city itself" is light and shadow fidelity
([source](https://tech.yahoo.com/ai/apple-intelligence/articles/apple-maps-flyover-feature-getting-183000106.html)).
→ **Fix:** Push the `DirectionalLight` lower and warmer and add a cool ambient so facades facing
away go blue-grey; strengthen `fill-extrusion-vertical-gradient`; darken the ground plane a touch so
lit roofs pop. You want a visible warm/cool split on every building.

**5. The HUD is "widgets parked in corners," not an instrument.**
Hero CO2 top-left, pills top-right, result card top-center, mode bar on the bottom edge, dossier
floating mid-left. It's a corner-salad. Premium tools (Linear, Palantir, air-traffic control) have
*one coherent frame* — aligned baselines, a shared grid, consistent label treatment.
→ **Fix (cheap, high-impact):** Unify into two anchored rails: a left **"Instruments" rail** (CO2
hero → mode shares → equity, one column, shared 12px mono labels, hairline dividers) and a bottom
**command/timeline dock**. Align everything to an 8px grid. Even with zero new features, a single
aligned frame reads 2× more expensive than scattered cards.

**6. The mode palette is muted to the point of being forgettable.**
`index.css` deliberately mutes the modes ("not neon"): car `#e08a5b`, bus `#56a8c9`. That's correct
for *charts* but wrong for *the hero moment*. The recolour ripple — your single most impressive
visual event — uses these muted colours against a warm map, so the "cars turning into buses" wave
is barely visible. The thing that should make judges gasp is quiet.
→ **Fix:** Use two palettes: muted for chart fills (keep it), and a **hot, saturated + emissive**
variant for the vehicles/trails during the ripple (car hot amber `#ff7a2f`, bus electric cyan
`#2fd6ff`, bike acid lime `#b6ff3c`). Make switched vehicles flare bright white for 400 ms before
settling into their new hot colour. The ripple must be the brightest event in the whole demo.

### B. PRODUCT / "it's a sim, not a product"

**7. Nothing is named, nothing is remembered.** The output is percentages and dollars in a card.
Judges and VCs remember *a sentence*, not a stat block. HackWinners/judge write-ups are unanimous:
the winner gives judges "one moment worth recalling"
([source](https://blogs.reskilll.com/what-hackathon-judges-look-for-complete-judging-criteria-breakdown-2026/)).
→ **Fix:** Have Claude emit, with every sim, **one named headline insight** rendered big above the
card — e.g. *"The Dundas corridor does 70% of the work. Everything else is rounding."* This is the
"named insight" signature below. Cheap to add (one extra field in the compiler/sim response), huge
on memorability.

**8. No before/after, no "the old way."** Judges reward a side-by-side against the status quo
([source](https://starfieldlabs.ai/ai-articles/winning-hackathon-projects)). You have baseline
modes in the store (`baseModesById`) but never show "this is what a $250k, 9-month consultant study
would tell you in 9 months — MODESHIFT told you in 9 seconds." That contrast *is* the business.
→ **Fix:** A one-line framing in the UI header and pitch: *"Transport studies take 6–18 months and
cost $150k–$500k. MODESHIFT runs the same question in under a second."* (Comparable SaaS like
Asistobe sits at €100–250k ARR/city as "the digital brain of mid-sized cities" —
[source](https://ewvc.beehiiv.com/p/venture-connections-x-eit-urban-mobility) — so this framing is real, not hype.)

**9. The residents are a toy, not evidence, unless they cite their own numbers.** Resident chat +
Town Hall are your most *innovative* features, but if a resident just "talks like a person," it's a
chatbot. The judge's trust test this year is literally *"when accuracy is the job, make accuracy
visible... let judges verify every edge in one click"*
([source](https://starfieldlabs.ai/ai-articles/winning-hackathon-projects)).
→ **Fix:** Every resident answer must surface the number behind it inline ("I'd switch — the 10-min
Dundas bus cuts my trip from 38 to 22 min, my P(bus) went 14% → 61%"). Pin those exact
before/after probabilities in the dossier *next to* the chat so a judge sees the AI is grounded in
the model, not improvising. That's what converts "cute" into "defensible."

**10. No persistence of "the win."** The autopilot converges on a best plan and... it lives on a
timeline that disappears. Fundable products produce an *artifact*. See Signature Moment #2.

---

## PART 2 — Three bold signature moments (build 1–2, not all 3)

### SIGNATURE 1 — "Flight Recorder": a cinematic, hands-free auto-demo (BUILD THIS FIRST)
A single key (or a "▶ Cinematic" button) runs the *entire scripted story* autonomously: camera
flies in over the lake → types the Dundas policy itself → compiler card snaps in → the recolour
ripple sweeps the city with hot trails → CO2 counter rolls down → camera pushes into the Dundas
corridor → one resident's dossier pins and they say their grounded line → autopilot timeline lights
up node-by-node → camera pulls back to a hero wide shot with the final CO2 number and the named
insight. ~45–60 s, fully timed, driven off your **demo cache** so it *cannot* fail on the venue
Wi-Fi (the brief already mandates the cache — this reuses it).
**Why it wins:** (a) removes all live-demo risk — judges said the #1 killer is a demo that doesn't
run first try ([source](https://angelhack.com/blog/10-tips-to-help-you-rock-your-next-hackathon-demo/));
(b) it's the "cinematic film of your product" that premium demo tooling sells as the differentiator
([source](https://demodash.live/)); (c) it lets you *narrate over a guaranteed-perfect visual*
instead of fumbling a mouse. This is the highest ROI thing you can build right now — it's mostly
sequencing calls you already have (`compilePolicy`, `simulate`, `easeTo`, `flyTo`) behind a timeline.

### SIGNATURE 2 — "Council Brief": a one-click, shareable, council-ready report
At any point (and automatically at autopilot convergence), **"Export Council Brief"** generates a
single clean page: the policy in plain English, the parsed levers, CO2 tonnes/yr saved, $/tonne,
annual cost or revenue, the equity-by-income-band line, the top 3 extracted grievances from Town
Hall, and a map snapshot — footed with real data sources (GTFS feed mdb-725, StatCan 2021, your
emission factors). Have Claude write the 3-sentence executive summary. Render it to a printable
route (`/brief`) or a PNG via a hidden canvas.
**Why it wins:** it's the artifact that converts "cool sim" → "thing a town actually buys." It
directly targets the Town of Oakville + Halton judges in the room, and it's the physical proof of
the business model (you're replacing a $150k consultant deliverable with a button). Reporting-product
demos win specifically by proving *"one report can be created and shared"*, not by showing every
feature ([source](https://dashthis.com/blog/data-visualization-reports/)). A VC sees a sellable
deliverable, not a demo.

### SIGNATURE 3 — The "Named Insight" engine (smallest build, outsized memorability)
With every simulation, Claude returns **one punchy, falsifiable headline** derived from the actual
numbers, displayed huge and briefly spoken/animated: *"70% of the CO2 win comes from one corridor."*
/ *"This plan pays for itself in 3.1 years — then it's pure revenue."* / *"Every tonne you cut here
costs $41. The downtown congestion charge costs $380."* During autopilot, each iteration gets its
own one-line insight so the agent *narrates its own reasoning* as it converges.
**Why it wins:** it's the "input/output that feels like the future" judges cite as the signature
moment ([source](https://blogs.reskilll.com/what-hackathon-judges-look-for-complete-judging-criteria-breakdown-2026/)),
and it makes the AI look like a *strategist*, not a form-filler. It's ~1 new field end-to-end.

> Priority if time-boxed: **Signature 1 (Flight Recorder) → Signature 3 (Named Insight) → Signature 2
> (Council Brief).** 1 de-risks the demo, 3 is nearly free and makes you memorable, 2 is the
> fundability clincher if you have 45 spare minutes.

---

## PART 3 — Narrative / positioning: make it a product, not a toy

**The sentence to open and close with (say it verbatim):**
> "Cities spend six figures and 6–18 months on a consultant study to answer one transport question.
> MODESHIFT answers it in under a second — and you can argue with the residents who'd live it."

**Reframe the three pillars so each lands on a rubric line:**
- *The twin is real, and it's honest* → Calibration panel (census target vs model output per mode)
  is your single strongest objective-evidence exhibit. Open on it for 5 seconds: "this isn't
  vibes, it's calibrated to the 2021 Census." (Impact + Complexity + the "make accuracy visible"
  trust test.)
- *The residents make it human* → "Every number has a face. Click any commuter, argue with them;
  they can't contradict their own model." (Innovation — "not a descendant of existing tech"; nobody
  else lets you *interview* a simulation.)
- *Autopilot makes it autonomous* → "Give it a goal and a budget; it invents, tests, and refines
  policy on its own, reading the residents' complaints each round." Land the pitch on autopilot's
  final CO2 number. (Innovation + Impact + Complexity, all at once.)

**Positioning as a company (for the VC-lean-in / Practical Viability points):**
- *Who pays:* mid-size municipalities + regional transit agencies (start Oakville → Halton Region →
  Ontario's 400+ municipalities → any GTFS city on Earth, since the whole thing bootstraps from a
  public GTFS feed + census — **zero per-city data cost**, which *is* the moat and the scaling story).
- *Pricing anchor, stated out loud:* comparable urban-mobility SaaS runs ~€100–250k ARR per city as
  "the digital brain of mid-sized cities" ([source](https://ewvc.beehiiv.com/p/venture-connections-x-eit-urban-mobility)).
  You replace a $150k one-off study with a $40–80k/yr living subscription — cheaper for them,
  recurring for you.
- *Why now / why AI:* the policy compiler + resident chat + autopilot are only possible post-LLM;
  pre-2023 this was a team of consultants and a six-month modelling engagement.
- *Data-ownership angle (hits the Emkal sponsor + Workshop Implementation points):* everything is
  synthetic — no real personal data exists anywhere in the system, the population is sampled, the
  backend is Python. Say that out loud; it's a differentiator and it scores rubric points for free.

**The business-thinking line that makes you "sound like a company, not a project"**
([source](https://blocknuggets.com/news/winning-factors-hackathon-projects/)): have a crisp answer
to "what does this cost to run?" — "a full re-simulation of 4,000 residents is one vectorized numpy
pass in <300 ms; the only marginal cost is a handful of Claude calls per session, cents per
scenario." That one sentence does more for Practical Viability than any slide.

---

## The 90-minute punch list (ordered by ROI, do top-down until out of time)

1. **Fix vehicle scale** (one line, SIZE in MapView.tsx) — cars smaller than houses. *Stops it
   looking amateur.* (10 min)
2. **Pick dark-glass, kill the white pills** — one art direction everywhere. (20 min)
3. **Slow idle camera orbit** in the rAF loop — map → flyover. (15 min)
4. **Hot emissive ripple + white flare on switch** — make the hero moment the brightest event. (20 min)
5. **Named Insight field** end-to-end (Signature 3) — one sentence, huge, per sim. (20 min)
6. **Flight Recorder auto-demo** off the demo cache (Signature 1) — the de-risker. (45–60 min if time)
7. **Council Brief export** (Signature 2) — only if you still have 45 min. (45 min)

Fonts, calibration panel, and the sim engine are already good — don't touch them. The gap between
"generic" and "insane" here is **art-direction coherence + one honest scale fix + one unforgettable
moment**, not more features.

---

### Sources
- [What judges actually pick / "one moment worth recalling"](https://blogs.reskilll.com/what-hackathon-judges-look-for-complete-judging-criteria-breakdown-2026/)
- [Winning projects & "feels like a product"; make accuracy visible; side-by-side vs the old way](https://starfieldlabs.ai/ai-articles/winning-hackathon-projects)
- [Demo must run first try; narrate over guaranteed visuals](https://angelhack.com/blog/10-tips-to-help-you-rock-your-next-hackathon-demo/)
- [Key winning factors / sound like a company](https://blocknuggets.com/news/winning-factors-hackathon-projects/)
- [Cinematic flyover = gentle perpetual camera motion](https://www.imore.com/ios-6-preview-maps-gives-you-flyover)
- [Light & shadow fidelity = "the city itself" not "a map"](https://tech.yahoo.com/ai/apple-intelligence/articles/apple-maps-flyover-feature-getting-183000106.html)
- [Cinematic product film / shareable assets as the differentiator](https://demodash.live/)
- [Reporting products win by proving one report can be made & shared](https://dashthis.com/blog/data-visualization-reports/)
- [Urban-mobility SaaS ARR benchmark (€100–250k/city, "digital brain of mid-sized cities")](https://ewvc.beehiiv.com/p/venture-connections-x-eit-urban-mobility)
