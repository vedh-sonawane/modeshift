# MODESHIFT pitch (3.5 minutes)

## The hook (0:00 to 0:25)
A real transport study for a town like Oakville takes consultants months and costs six figures,
and you still only get a PDF. What if a planner could just ask a question and watch the whole town
answer in seconds? This is MODESHIFT: an AI digital twin of Oakville's commuters that lets you test
a transport policy before spending a single dollar on it.

## The live demo (0:25 to 2:00)
*(App is already open on the dark 3D map, particles flowing, counter reading Oakville's annual
commute CO2.)*

- "Every glowing dot is a synthetic Oakville commuter, coloured by how they travel: amber is a car,
  cyan is the bus, violet is GO. Right now the town emits about 75,000 tonnes of commute CO2 a year."
- Type into the command bar: **"Run the Dundas bus every 10 minutes and charge $10 a day to park at
  Oakville GO."** "Claude reads that plain-English sentence and compiles it into exact model
  parameters. You can see the parsed policy card."
- "Now all 4,000 residents re-decide how to commute." Particles recolour in a shockwave, the CO2
  counter rolls down, the mode-share bars morph, and the equity panel updates. "CO2 drops, and the
  equity panel shows me who is helped and who pays more, by income band."
- Click a particle: "I can talk to any resident. This is Priya in Glen Abbey. Why did you switch?"
  She answers in character, grounded in her own numbers.
- Open the Town Hall: "The six most affected residents debate it live, and their complaints come out
  as structured grievances a planner can act on."

## How it works, the evidence (2:00 to 2:50)
- "This is not a toy. Under the map is a calibrated discrete-choice model, the same kind of
  multinomial logit transport economists use. Every resident weighs time, waiting, walking, and cost
  scaled by their income, across car, bus, GO, bike and walk."
- Point at the calibration panel: "This is our proof. The model is calibrated to the real 2021
  Census: car 88.3 versus 88.3, transit, walk and bike all matched. We are grounded in real data,
  real Oakville Transit routes, real census shares, all sourced in the Evidence panel."
- "And the whole product is painted by a local AI image pipeline on an Intel Arc GPU. No stock art."

## Autopilot and the close (2:50 to 3:30)
- "Finally, I give it a goal in English: cut commute emissions 20 percent for under 5 million dollars
  a year without hurting low-income residents."
- Autopilot runs: "It is an agent loop. It proposes a policy, runs the full simulation, reads the
  grievances, revises, and tries again, live on this timeline."
- It converges. Apply the best plan. "There it is. A plan a town could take to council on Monday,
  found in seconds instead of months. That is MODESHIFT."

## Business model (if asked / 10 seconds)
SaaS for municipalities. Oakville and Halton first, then every mid-sized Canadian city that cannot
afford a half-million-dollar consultant study. The calibrated model is the moat.

---

## Judge Q&A, sharp answers

**Is this real or scripted?**
Real. Type any policy you like right now. The model recomputes live. The only thing cached is the
exact wording of my scripted lines, as a Wi-Fi backup, and I can turn that off.

**How accurate is it?**
The baseline is calibrated to match the 2021 Census mode shares for Oakville exactly, which you can
see in the calibration panel. The behavioural coefficients are literature-standard, so policy
results are directional estimates, and we label every estimate as an estimate. It is a planning
screening tool, not a final forecast.

**Why would a town actually pay for this?**
A consultant mode-shift study costs six figures and months. This gives a planner unlimited what-if
scenarios in seconds, with an equity read on who wins and loses, which councils demand. It pays for
itself on the first study it replaces.

**What data is this built on?**
Real Oakville Transit GTFS (35 routes, 1,163 stops), real GO station locations, and the Statistics
Canada 2021 Census Profile for Oakville. Everything is listed with sources in the app.

**What is AI versus what is math?**
The simulation is math: a calibrated logit model in NumPy. Claude is the interface and the people:
it compiles English to policy, voices each resident, runs the Town Hall, and drives the Autopilot
search. The combination is the point.

**What about privacy?**
Every resident is synthetic, sampled from public census aggregates. There is no personal data
anywhere in the system, so a city can model its population without ever touching private records.

**What is next?**
Real travel-survey calibration, a transit-operations cost module, and a scenario-sharing workspace
so a whole planning team can compare plans.
