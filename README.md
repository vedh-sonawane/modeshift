# MODESHIFT

**An AI digital twin of Oakville's commuters that lets a city test a transport policy before spending a dollar on it.**

Type a policy in plain English. Claude compiles it into model parameters. Four thousand
synthetic residents, calibrated to the 2021 Census, re-decide how they get to work on a live
3D map. Pollution drops in real time, you can click any commuter and talk to them, and an
autonomous planning agent searches for the best policy on its own.

![MODESHIFT hero](imgs/01_hero.png)

> Built in one day at Hack the Ridge 2026 (Iroquois Ridge High School, Oakville). Theme: *City
> Sustainability - build something that creates a greener future for our communities.*

![MODESHIFT policy applied](imgs/04_policy_applied.png)

A policy applied live: the real Oakville commute rebuilt on Google Photorealistic 3D Tiles, the
CO2 counter rolling down, equity and cost updating, and a GPU-painted environment projection in
the corner. More screenshots in [`imgs/`](imgs/).

---

## Why it matters

A real transport study for a mid-sized town takes consultants months and costs six figures.
MODESHIFT turns that into a conversation. A planner asks *"what if the Dundas bus ran every 10
minutes and parking at the GO station cost $10 a day?"* and watches the whole town respond in
seconds: mode shares shift, annual commute CO2 falls, and an equity panel shows exactly who is
helped and who is hurt, by income band.

## What is real here

Nothing in the impressive parts is hand-waved:

- **Real data.** 35 real Oakville Transit routes and 1,163 stops from the Town's open GTFS feed.
  Real GO station locations. Real Statistics Canada 2021 Census commute mode shares for Oakville
  (car driver 78.0%, car passenger 7.2%, public transit 7.1%, walk 3.7%, bike 0.5%). Every
  dataset is listed with its source in `data/SOURCES.md` and shown in the app's Evidence panel.
- **A real model.** Mode choice is a multinomial logit over car, bus, GO rail, bike and walk,
  with level-of-service (in-vehicle time, wait, access, cost scaled by income) computed per
  resident. Alternative-specific constants are **calibrated to the census** until the baseline
  mode shares match, and the Calibration panel shows census target versus model output side by
  side. That panel is the strongest objective evidence that the twin is grounded.
- **Real AI.** Claude is the policy compiler (English to a validated lever schema), the voice of
  every resident (a persona grounded in their own simulated numbers), the six-way Town Hall
  debate, and the Autopilot planning loop that proposes, scores, reads grievances, and revises.
- **Real GPU art.** Every cinematic asset (the boot flyover, the resident avatars, the textures)
  is painted locally on an Intel Arc GPU with a FLUX-schnell diffusion pipeline through ComfyUI.
  No stock images, no paid art.

Numbers that are estimates (emission factors, policy cost figures) are labelled *estimate* in the
UI. We never present an estimate as measured fact.

## The demo

1. A cinematic boot flies in over Lake Ontario; thousands of commuter particles spawn, coloured
   by mode, and a live counter shows Oakville's annual commute CO2.
2. Type a policy into the command bar (Ctrl/Cmd+K). Claude parses it into a structured policy card.
3. Every resident re-decides. Particles recolour in a shockwave, the CO2 counter rolls down, mode
   and equity bars morph, and a cost-per-tonne estimate appears.
4. Click any particle to open that resident's dossier and chat with them. Their answers stay
   consistent with their before/after choice probabilities.
5. Open the Town Hall: the three residents most helped and three most hurt debate live, and their
   complaints are extracted as structured grievances.
6. Give Autopilot a goal ("cut commute emissions 20% for under $5M a year without hurting
   low-income residents"). It iterates toward the best plan and you apply it to the map.

## Architecture

```mermaid
flowchart LR
  subgraph Frontend [Vite + React + TypeScript]
    MAP[MapLibre + deck.gl<br/>3D map, TripsLayer particles]
    HUD[HUD: CO2 counter, mode shares,<br/>equity, calibration, evidence]
    CMD[Command bar + policy card]
    DOS[Resident dossier + chat]
    TH[Town Hall overlay]
    AP[Autopilot timeline]
  end
  subgraph Backend [Python + FastAPI]
    LOAD[Data loaders<br/>GTFS, census, zones, GO]
    SIM[Simulation engine<br/>multinomial logit + calibration]
    AI[Claude layer<br/>compiler, chat, town hall, autopilot]
    COMFY[ComfyUI proxy<br/>Intel Arc FLUX painter]
    CACHE[(Demo cache<br/>offline replay)]
  end
  CMD -->|/api/compile_policy| AI
  CMD -->|/api/simulate| SIM
  MAP -->|/api/bootstrap| LOAD
  DOS & TH -->|SSE| AI
  AP -->|SSE| AI --> SIM
  AI <--> CACHE
  SIM --> LOAD
```

## Run it

One command (Windows):

```powershell
powershell -ExecutionPolicy Bypass -File run.ps1
```

Or manually, in two terminals:

```powershell
# backend (port 8000)
cd backend
py -3.12 -m pip install -r requirements.txt   # first run only
py -3.12 -m uvicorn app.main:app --port 8000

# frontend (port 5173)
cd frontend
npm install                                   # first run only
npm run dev
```

Then open http://localhost:5173.

Add your `ANTHROPIC_API_KEY` to `backend/.env` (copy from `.env.example`) to enable the live AI
features. Without a key, the app still runs and replays any cached responses, so the demo never
dies if the venue Wi-Fi drops.

### Optional: paint fresh GPU assets

With a local ComfyUI running the FLUX-schnell pipeline, regenerate the asset pack:

```powershell
py -3.12 tools/comfy/paint.py
```

## Data and provenance

See `data/SOURCES.md`. Oakville Transit GTFS (Town of Oakville open data), GO Transit / Metrolinx
station coordinates, Statistics Canada 2021 Census Profile for Oakville CSD (3524001),
neighbourhood zones (approximate, from OpenStreetMap), emission factors (NRCan / ECCC derived
estimates), and the CARTO Dark Matter basemap.

## Workshop implementation and data ownership

The entire backend and simulation engine are written in **Python** (the Intro to Python workshop).
Every resident is **synthetic**: there is no real personal data anywhere in the system, only
distributions sampled from public census aggregates. That design choice is deliberate and ties to
Emkal's data-ownership theme: a city can model its population without ever touching private
records.

## Tech

Python, FastAPI, NumPy, Shapely, Anthropic Claude. React, TypeScript, Vite, MapLibre GL,
deck.gl, Framer Motion, Zustand, Tailwind. ComfyUI + FLUX-schnell on Intel Arc for local image
generation. CARTO basemap, no paid APIs, zero budget beyond the Claude API key.
