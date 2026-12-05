# MODESHIFT demo script

The exact things to type during the 3.5 minute demo. All of these are already recorded in
`demo_cache/`, so they replay instantly and work even if the Wi-Fi drops (set `DEMO_MODE=1` in
`backend/.env` to force offline replay).

## Before you start
- Run `powershell -ExecutionPolicy Bypass -File run.ps1` and wait for the map to load.
- Let the boot sequence play once, then click Enter. The CO2 counter should read about 74,570 t/yr.
- Have the left Evidence panel visible so the calibration (census vs model) is on screen.

## 1. First policy (the headline)
Press Ctrl+K and type exactly:

> Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO

Watch: the policy card parses, particles recolour in a shockwave, CO2 rolls down about 3 to 4
percent, mode-share bars morph, equity panel updates.

## 2. Talk to a resident
Click any bright particle near the middle of town. In the dossier chat, ask:

> How do you get to work, and what do you think of this plan?

They answer in first person, consistent with their before and after probabilities.

## 3. Town Hall
Click TOWN HALL in the bottom bar. The six most affected residents debate live; grievance chips
appear at the end.

## 4. A second, equity-focused policy
Press Ctrl+K and type:

> Make transit free for low-income residents and add protected bike lanes on Lakeshore and Trafalgar

Point at the equity panel: the low-income band improves the most. This is the equity story.

## 5. Autopilot (the close)
In the bottom bar the goal is pre-filled. Confirm it reads:

> Cut commute emissions 20% for under $5M a year without hurting low-income residents

Press RUN. Iteration nodes light up along the timeline as the agent proposes, scores, and revises.
When it settles, press APPLY BEST to load the winning plan onto the map, and close on the final CO2
number.

## Backup policies (also cached)
- "Give everyone a 600 dollar ebike rebate and let people work from home 3 days a week"
- "Run GO every 15 minutes and add workplace parking charges downtown"
