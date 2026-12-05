# MODESHIFT - Build Brief for Claude Code

You are building my hackathon project from scratch, today, solo. Read this whole file before writing any code, then make a short plan and start immediately. This project has to win 1st place. Treat every decision through that lens: does it work in the live demo, does it look stunning, does it score on the rubric.

---

## 0. Hard constraints (never break these)

- **Hard deadline: 5:30 PM EST today (Dec 5, 2026).** It is ~10:15 AM now. I must submit on Devpost by 5:20 PM. No late submissions. Plan around ~6.5 hours of build time.
- **$0 budget.** The ONLY paid thing allowed is my Anthropic API key (env var `ANTHROPIC_API_KEY`). No paid map APIs, no Mapbox tokens, no paid hosting, no paid datasets, no sign-ups that need a card. If something would cost money or needs an account, stop and ask me first.
- **All code must be written today, at the event** (hackathon rule). Fresh repo. Open-source libraries are fine. Do not paste in old projects.
- **Must submit a public GitHub repo** with all code. Initialize git now, commit and push after every milestone so something is always submittable.
- **Never fake data and present it as real.** If a number is an estimate, label it as an estimate in the UI. If you cannot fetch a real dataset, tell me, use a clearly-marked placeholder, and keep going. Every real dataset gets its source recorded in `data/SOURCES.md` and shown in the app's Evidence panel.
- **The demo must never die.** Build a "demo cache": every Claude API response used in the scripted demo gets saved to disk so the whole demo can replay offline if the school Wi-Fi drops.

---

## 1. The event (context that drives every decision)

- **Hackathon:** Hack the Ridge 2026, Iroquois Ridge High School, Oakville, Ontario. High school hackathon, ~12 hours.
- **Theme (exact):** "City Sustainability: Build something that creates a greener future for our communities."
- **Sponsors in the room:** Town of Oakville, Halton Environmental Network, Emkal (cloud/data-ownership security company), Shopify, TMU, Geotab, Deloitte, University of Waterloo. A tool that helps the Town of Oakville plan greener transport is directly on-theme for the people judging.
- **Judging format:** Project Fair in the gym, 6:10-7:00 PM. I get **3.5 minutes to present + 1.5 minutes of judge Q&A**. Judges only award points for **objective evidence shown**, so everything impressive must be visible and working in the demo.
- **Official rubric (100 pts):**
  - Completeness 20 - top band = "ready for commercial product launch". Polish matters.
  - Innovation 15 - top band = "not a descendant of existing technology".
  - Theme Adjacency 15 - top band = "theme incorporated in all aspects of the project".
  - Impact 10 - top band = "life or industry-transforming".
  - Practical Viability 10 - top band = "clear capitalizable profitability".
  - Complexity 10 - top band = "super complex".
  - Pitch 10
  - Workshop Attendance 5, Workshop Implementation 5 (one workshop must be visibly implemented: the backend is in **Python**, which covers the "Intro to Python" workshop; keeping everything synthetic/local with no personal data also ties to Emkal's data-ownership talk - mention this in the README).
- **Design principle for judges:** they should clearly understand ~80% (AI simulates Oakville, you see pollution drop) and be amazed by ~20% they can't fully follow (calibrated discrete-choice model, LLM policy compiler, self-improving planning agent). The 20% must still be visibly working, never hand-waved.

---

## 2. What MODESHIFT is

"Mode shift" is the real transport-planning term for people switching from cars to transit, bikes or walking. MODESHIFT is **an AI digital twin of Oakville's commuters that lets you test a city policy before spending a dollar on it.**

The demo flow (build everything to serve this exact sequence):

1. **Boot:** app opens on a dark, cinematic 3D map. Camera flies in over Lake Ontario into Oakville. Thousands of commuter particles spawn and start flowing across the town, colour-coded by how they travel. A big live counter shows Oakville's annual commute CO₂.
2. **Type a policy in plain English** into a command bar, e.g. "Run the Dundas bus every 10 minutes and charge $10/day to park at Oakville GO."
3. **Policy compiler:** Claude converts the sentence into structured model parameters (shown briefly on screen as a parsed "policy card", the judges see the AI understood it).
4. **Simulation runs:** every simulated resident re-decides how to commute. Particles recolour on the map in a staggered wave (cars turning into buses/bikes). The CO₂ counter rolls down. Mode-share bars morph. Equity panel shows who benefits by income band. Cost + payback estimate appears.
5. **Click any particle → talk to that resident.** Each resident is a live AI character grounded in their simulated data (home, job, commute, income band, before/after choice probabilities). The judge can ask them questions. Their answers must stay consistent with the model's numbers.
6. **Town Hall:** the 6 residents most affected (most helped + most hurt) debate the policy live, streamed. Their complaints are extracted as structured grievances.
7. **Autopilot:** I give a goal ("cut commute emissions 20% for under $5M a year, without hurting low-income residents"). An agent loop proposes a policy → runs the simulation → reads results + grievances → revises → repeats 6-8 times, live on a timeline. It converges on the best plan. Final CO₂ number is the closing line of my pitch.

---

## 3. Architecture

- **Backend: Python 3.11+, FastAPI, numpy (pandas ok).** Owns the simulation engine, data loading, and all Claude API calls (API key stays server-side, never in the frontend).
- **Frontend: Vite + React + TypeScript**, **MapLibre GL JS** for the basemap, **deck.gl** for the 3D layers and particle animation, **Framer Motion** for UI motion, Tailwind for styling (but do NOT let it look like a default Tailwind/shadcn template).
- **Basemap: free, no key.** Use the CARTO Dark Matter GL style (`https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`) or OpenFreeMap; include proper attribution. No Mapbox.
- **Claude model:** use the latest Sonnet-class model for speed (`claude-sonnet-5-5`); make the model name one config constant. Stream responses to the frontend (SSE or websockets) for chat, town hall and autopilot.
- **Demo cache:** a `DEMO_MODE=1` env flag replays saved Claude responses from `demo_cache/` keyed by request hash. Record mode saves them.
- One command to run each side, documented in README. Should run on Windows, macOS and Linux.

---

## 4. Data (real wherever possible)

1. **Oakville Transit GTFS** (official open feed, listed on MobilityDatabase as feed mdb-725 and on Transitland as `f-dpxr-oakvilletransit`; license via the Town of Oakville open data page). Download it, parse stops, routes, shapes, and compute route headways. Draw real routes on the map. Use stop locations for transit access times.
2. **GO stations** serving Oakville (Oakville GO, Bronte GO, Appleby GO is in Burlington, Clarkson GO in Mississauga) - use real coordinates; GO Transit also publishes GTFS if needed.
3. **Census:** Statistics Canada 2021 Census Profile for Oakville (Town, CSD) - commuting main mode shares, commute duration, commuting destination (within Oakville / other CSD), income distribution. Try to fetch the real numbers. If you cannot reach StatCan from here, STOP and ask me to look them up and paste them; do not invent them. Store in `data/census_oakville.json` with source URLs.
4. **Neighbourhood zones:** ~8-10 polygons (Glen Abbey, Bronte, Old Oakville, Iroquois Ridge North/South, Joshua Creek, River Oaks, Uptown Core, Palermo/West Oak Trails, Clearview/College Park). Prefer real boundaries from OpenStreetMap via the free Overpass API; if unavailable, hand-draw approximate polygons and label them approximate.
5. **Emission factors** per passenger-km by mode (car, bus, GO train, bike, walk). Use a citable Canadian or widely used public source and record it in SOURCES.md. Show "estimate" labels.
6. **Cost figures** for policy levers (bus service hours, bike lanes per km, parking pricing revenue) are rough estimates; label them as such, cite where possible.

---

## 5. Simulation engine (the "20%" - make it real)

- **Synthetic population:** 3,000-5,000 residents. Each: home zone (point sampled inside polygon, weighted by zone population), work destination (within Oakville, Mississauga, Toronto, Burlington/Hamilton, others - weighted by census commuting destination), income band, car availability, departure time window, and distances. All synthetic: no real personal data exists anywhere in the system.
- **Level-of-service per resident per mode:** car (distance × circuity factor / speed + parking cost + operating cost/km), local bus (walk to nearest real GTFS stop + wait = headway/2 + in-vehicle time + transfer penalty + fare), GO train for Toronto/Mississauga commuters (access + wait + ride + fare), bike (distance / speed, penalty above ~8 km, bonus on bike-lane corridors), walk (distance / speed, only viable under ~3 km).
- **Mode choice: multinomial logit.** Utility_m = ASC_m + β_ivt·IVT + β_wait·wait + β_access·walk_access + β_cost·cost/income_scale (+ mode-specific terms). Use reasonable literature-style coefficients, documented in code with a note that they are assumptions.
- **Calibration:** iteratively adjust ASCs (ASC_m += ln(target_share_m / predicted_share_m)) until baseline mode shares match the census. Show a **Calibration panel** in the UI: census target vs model output per mode. This is our strongest "objective evidence".
- **Outputs per run:** mode shares, total annual commute VKT and CO₂ (tonnes/yr), per-zone CO₂, per-income-band change in generalized cost (equity), estimated annual cost of the policy, cost per tonne CO₂ saved, and per-resident before/after probabilities.
- **Performance:** vectorized numpy, one full run < 300 ms, so autopilot can iterate fast.

### Policy levers (the schema Claude compiles English into)
- `bus_headway`: route id(s) or corridor + new headway minutes
- `new_bus_route`: corridor/stops + headway
- `transit_fare`: change in $ (or free transit for a group)
- `parking_price`: location (GO station / downtown / employment zone) + $/day
- `bike_lanes`: corridor(s) → bike utility bonus + safety factor in affected zones
- `go_frequency`: line + headway
- `ebike_subsidy`: $ amount → extends viable bike distance
- `remote_work`: days/week → reduces trips
Each lever has a documented mapping to level-of-service changes and a cost estimate. Use Claude tool use / JSON schema validation; reject and retry invalid output. Show the parsed policy as a card.

---

## 6. AI features

1. **Policy compiler** (above). Fast, strict JSON.
2. **Resident chat:** persona system prompt built from the resident's record + before/after probabilities + which levers affected them. They speak like real people, briefly, in first person, and never contradict their numbers. Streaming.
3. **Town Hall:** select the 3 most helped + 3 most hurt residents (largest change in utility/generalized cost, ensure income diversity). Stream a debate (~8-12 turns). Then extract `grievances[]` as structured JSON (who, what problem, what fix they want).
4. **Autopilot agent:** inputs = goal text, budget, equity constraint. Loop 6-8 iterations: Claude proposes levers (with reasoning), engine scores it (CO₂ cut, cost, equity penalty), Claude sees full history + latest grievances, revises. Stream each iteration to a timeline: node per attempt with CO₂ saved, cost, score, and a one-line rationale. Highlight the best plan; "Apply" button loads it onto the map.

---

## 7. Design - NO COMPROMISE

This must look like the most expensive product in the building, like a mission-control system a city would pay six figures for, not a student dashboard. Specific direction:

- **Mood:** dark, cinematic, precise. Near-black base (not pure #000), the city glowing out of it. Think air-traffic control meets a premium data product. No cartoonish gradients, no purple "AI" gradients, no emojis, no generic card grids, no default component-library look.
- **Map is the hero:** full-bleed, 3D (pitch ~50°, slight bearing), Lake Ontario visible. Zones extruded subtly by CO₂ intensity with a soft glow. Real GTFS bus routes as thin luminous lines. GO line as a brighter line.
- **Particles:** thousands of commuters as small glowing points flowing along their home→work path (deck.gl TripsLayer with fading trails, looping time). One strict mode palette used everywhere (map, charts, legend): car = warm amber/red, local bus = cyan, GO train = violet, bike = acid lime, walk = soft white. When a policy applies, particles recolour in a staggered ripple outward from the affected corridor.
- **Boot sequence (~3 s):** black → coordinates/scan-line style intro text → camera fly-in from over the lake → particles spawn → HUD panels slide in. Skippable.
- **HUD layout:** glassy translucent panels with thin 1px borders and fine grid/tick details, floating over the map, never covering its centre.
  - Top centre: command bar (⌘K / Ctrl+K) for typing policies; shows the parsed policy card after compile.
  - Right panel: giant live **CO₂ tonnes/yr** counter (tabular mono numerals, animated roll), delta in colour, mode-share bars that morph, equity by income band, cost and cost-per-tonne.
  - Left panel (collapsible): Calibration (census vs model), Evidence/Sources, zone breakdown.
  - Bottom: Autopilot timeline, iteration nodes lighting up as the agent works.
  - Resident chat: clicking a particle zooms slightly, pins a dossier card (synthetic ID, home zone, job location, commute before→after with probabilities) and opens a chat thread beside it.
  - Town Hall: full-width overlay with portraits as abstract generated avatars (initials/geometric, not photos), speaking indicator, streamed transcript, grievances chips extracted at the end.
- **Typography:** one sharp grotesk for UI (e.g. Inter Tight, Geist, or Space Grotesk) + a monospace for all numbers and data labels (e.g. JetBrains Mono / Geist Mono). Tight letter-spacing on headings, small caps-style labels for HUD sections.
- **Motion:** everything eases (no instant jumps), numbers count, panels slide, but keep it tasteful and 60 fps. Respect performance: if particles drop frames, reduce count or trail length.
- **Responsiveness:** optimised for a 13-16" laptop screen at the project fair. Must look perfect at 1440×900 and 1920×1080.
- After building the UI, screenshot it (or ask me to) and critique it ruthlessly against this section. Iterate until it would make judges stop walking.

---

## 8. Build order (with time boxes - protect the deadline)

Commit + push after each step.

1. **10:15-10:45** Repo, backend + frontend scaffolds, dark 3D map of Oakville rendering, README skeleton.
2. **10:45-11:45** Data: GTFS parsed + routes drawn; zones; census JSON (ask me if blocked); synthetic population; particles flowing on map.
3. **11:45-1:00** Mode-choice engine + calibration panel + CO₂ outputs; right-panel HUD with live counter.
4. **1:00-2:00** Policy compiler + apply policy → ripple recolour + animated metrics + equity + cost.
5. **2:00-2:45** Resident click → dossier + streaming chat.
6. **2:45-3:30** Town Hall + grievance extraction.
7. **3:30-4:30** Autopilot agent + timeline + Apply best plan.
8. **4:30-5:00** Boot sequence, design polish pass, demo cache recording of the full scripted demo, bug fixes.
9. **5:00-5:15** Final README (what it does, how it works, model + calibration explanation, data sources, architecture diagram in Mermaid, workshop implementation note, run instructions, screenshots), push, and draft my Devpost text (Inspiration / What it does / How we built it / Challenges / Accomplishments / What we learned / What's next) in `DEVPOST.md`.

**If behind schedule, cut in this order:** zone breakdown → cost/payback detail → Town Hall (keep grievances simple) → boot sequence polish. **Never cut:** the map + particles, policy compiler → recolour, the CO₂ counter, resident chat, Autopilot.

---

## 9. Also produce

- `PITCH.md`: a 3.5-minute pitch script timed to the demo flow (hook → live demo → how it works / calibration evidence → business model: SaaS for municipalities starting with Oakville and Halton, replacing slow consultant transport studies → close on Autopilot's CO₂ result), plus 6 likely judge questions with sharp answers (Is this real? How accurate? Why would a town pay? What data? What's AI vs math? What's next?).
- `demo_script.md`: the exact policies and goals to type during the demo, already recorded in the demo cache.

Start now. Give me a 5-line plan, then build. Ask me only when truly blocked (missing data, anything that costs money, my API key).