# MODESHIFT (Devpost draft)

**Tagline:** An AI digital twin of Oakville's commuters that lets a city test a transport policy
before spending a dollar on it.

## Inspiration
Cities want greener commutes, but the tools to plan them are slow and expensive. A transport
mode-shift study takes consultants months and costs six figures, and residents rarely get a say
until it is too late. We wanted to collapse that into a conversation: ask a question in plain
English, watch the whole town respond, and hear directly from the people it affects.

## What it does
MODESHIFT simulates 4,000 synthetic Oakville commuters on a live 3D map. You type a policy in plain
English ("run the Dundas bus every 10 minutes and charge $10 a day to park at the GO station").
Claude compiles it into structured model parameters, every resident re-decides how they commute, and
you watch annual commute CO2 fall, mode shares shift, and an equity panel reveal who is helped and
who pays more by income band. You can click any commuter and chat with them, convene a live Town Hall
of the most affected residents, and hand an Autopilot agent a goal so it searches for the best policy
on its own.

## How we built it
- **Backend (Python, FastAPI, NumPy):** a vectorized multinomial logit mode-choice model over car,
  bus, GO rail, bike and walk, with per-resident level of service (time, wait, access, cost scaled by
  income). Alternative-specific constants are calibrated to the 2021 Census until baseline mode shares
  match exactly. A full run of the whole town takes well under 300 ms.
- **Data:** real Oakville Transit GTFS (35 routes, 1,163 stops), real GO station coordinates, and the
  Statistics Canada 2021 Census Profile for Oakville. Every dataset is cited in the app.
- **AI (Claude):** a strict-JSON policy compiler, a persona chat grounded in each resident's numbers,
  a six-way Town Hall debate with structured grievance extraction, and an Autopilot planning loop that
  proposes, scores, reads grievances, and revises.
- **Frontend (React, TypeScript, MapLibre, deck.gl):** a dark cinematic mission-control UI with a
  TripsLayer of thousands of commuter particles, a staggered recolour shockwave when a policy applies,
  and animated HUD readouts.
- **Local GPU art:** every cinematic asset is painted on an Intel Arc GPU with a FLUX-schnell
  diffusion pipeline through ComfyUI. No stock images, no paid art.
- **Resilience:** every Claude response used in the demo is cached to disk, so the whole thing replays
  offline if the venue Wi-Fi drops.

## Challenges we ran into
Calibrating the logit to the census without fabricating anything, including catching a census file
that double-counted an aggregate car row. Driving a diffusion model on an integrated Arc GPU where
each image takes minutes, so all art had to be pre-generated in the background while we built. Keeping
thousands of animated particles at 60 fps. And adapting to a newer Claude model that does not use
forced tool calls, by constraining JSON output directly.

## Accomplishments we are proud of
A calibration panel that matches the real census mode shares exactly, a full town re-simulated in
milliseconds, residents you can actually talk to who never contradict their own numbers, and a
product that looks like something a city would pay for, built from scratch in a day.

## What we learned
How real transport demand models work, how to calibrate a discrete-choice model to open census data,
how to run a local diffusion pipeline on Intel hardware, and how to make an LLM a reliable interface to
a quantitative model rather than a replacement for it.

## What's next
Calibration against a real travel survey, a transit-operations cost module, support for more cities
starting with the rest of Halton, and a shared workspace so a planning team can compare scenarios.

## Built with
python, fastapi, numpy, shapely, anthropic-claude, react, typescript, vite, maplibre-gl, deck.gl,
framer-motion, zustand, tailwindcss, comfyui, flux, intel-arc.
