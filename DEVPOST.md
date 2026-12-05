# MODESHIFT

## Inspiration
I've sat in traffic on the QEW more times than I can count, staring at a highway full of cars with one person in each, and wondering the same thing every time: does anyone actually know what would get these people out of their cars?

It turns out, not really. Every year, cities spend millions on bus routes, bike lanes and parking changes, then wait months, sometimes years, to find out if anyone changed how they travel. Sometimes nobody does. A bike lane nobody rides cuts zero emissions and wastes every dollar spent on it. Transportation is one of the biggest sources of pollution in a suburban city like Oakville, my hometown, and the people making these decisions are essentially guessing.

The tools that exist don't fix this. Cities hire consultants for traffic studies that take months and cost a fortune, and the professional modelling software behind them needs trained specialists to run. None of it lets a planner simply ask a question in plain English. And none of it lets you hear from the people a policy will actually affect.

So I stopped wondering and built the thing I wished existed. Before you change a city, ask the city.

## What it does
MODESHIFT is a living, fully 3D Oakville that answers back.

Real buildings, real streets, real bus routes, and 4,000 residents built from real census data, each with a home, a job, a commute and a budget. Type any transportation policy in plain English, like "run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO," and every one of them decides whether they'd change how they get to work.

- **Policy compiler:** you don't fill in forms or drag sliders. You just say it. AI reads your sentence and turns it into exact model parameters: which routes, how often, what price.
- **The city reacts, and you're inside it:** the camera dives from the skyline into the streets you changed. Cars leave the road, buses fill up, GO trains run fuller, cyclists appear. Annual commute CO2, mode share, cost and the impact on every income group update live.
- **Talk to anyone:** click a resident and the camera flies to their neighbourhood. Ask them about their commute. They know where they live, where they work, how long it takes and exactly what your policy did to their morning. Some switch. Some refuse, and tell you precisely why. Raise traffic on their highway and they'll tell you, with feeling, that it isn't funny.
- **Town Hall:** the six residents most helped and most hurt by your policy argue about it live. They push back, build on each other's points, and sometimes negotiate a compromise you didn't think of. MODESHIFT pulls out every grievance, then the chair closes with a verdict: how the room leaned, and what the town should do next.
- **Autopilot:** give it a goal like "cut commute emissions 20% for under $5M a year without hurting low-income residents." An AI planner proposes a policy, runs it through the city, reads the results and the complaints, and rewrites the plan, round after round, while you watch. In one run it climbed from a 1.9% cut to a 25.9% cut while spending less than half as much.

The AI never invents the outcome. It proposes. The model decides. The residents tell you why.

## How I built it
I built MODESHIFT solo, in one day, from scratch.

**How it works:** you type a policy, Claude compiles it into model parameters, the Python engine re-runs 4,000 residents' decisions through a census-calibrated choice model, CO2, mode share, cost and equity are recalculated, the 3D city shows exactly who switched, residents explain their choices in chat and Town Hall, and Autopilot reads the results and the complaints, proposes a better policy, and the loop runs again until it converges.

- **A real 3D Oakville:** the real city is rendered from Google Photorealistic 3D Tiles, with a MapLibre and deck.gl fallback, and cinematic camera flights from a town-wide view down to street level.
- **Real vehicles on real streets:** true-to-scale 3D cars, buses and GO trains move along Oakville's actual roads, Oakville Transit's real bus routes and the GO rail line. When a resident switches modes, you see it happen.
- **Real data:** Oakville Transit's official GTFS feed for routes, stops and frequencies, Oakville's GO stations, and the Statistics Canada 2021 Census Profile for Oakville for commuting modes, destinations and income.
- **Synthetic population:** 4,000 residents generated from census distributions. Every one is synthetic, so no real person's data exists anywhere in the system.
- **Discrete choice modelling:** a multinomial logit model, the same family of methods professional transportation planners use. Every resident scores every option on travel time, waiting, walking to the stop and cost, then chooses.
- **Calibration:** I tuned the model until its baseline matched Oakville's real census mode shares, and the app shows census vs. model side by side as proof.
- **Backend:** Python, FastAPI and numpy. The entire simulation engine is written in Python, applying the Intro to Python workshop directly.
- **AI:** Claude powers the policy compiler, the resident personas, the Town Hall and the Autopilot agent, with every AI output grounded in the model's actual numbers.
- **Design:** a custom design system and typography built for this project. No templates, no default components.
- **Art:** every painted visual asset was generated locally on my own Intel Arc GPU with FLUX through ComfyUI. No stock images.

## Challenges I ran into
- **Spaghetti city:** my first version drew straight lines from every home to every workplace and looked like a bowl of spaghetti. I rebuilt it twice, first so commutes follow Oakville's actual roads, then into a full 3D city where real vehicles drive them.
- **Cars the size of buildings:** when I first added 3D vehicles, they were scaled up to be visible from the sky, and a single GO train was bigger than a city block. I rebuilt everything at true real-world scale and designed the camera to fly down to street level instead.
- **Matching reality:** my first model predicted 6.0% of Oakville walks to work when the census says 3.7%. It took repeated calibration to get every mode lined up with the real numbers.
- **Believable behaviour:** an early version had a single $10 driving charge pushing 45% of drivers off the road, something no real city would ever see. I traced it to charges being applied too broadly and an oversensitive cost weight, then recalibrated so results stay realistic.
- **Making change visible:** a strong policy might move only a few percent of people, which looked like nothing at all. I designed the camera and the city so you watch the exact people who switch, on the exact streets you changed.
- **Residents who believed everything:** early personas would accept anything I told them, including policies that never ran. I grounded every resident in the simulation's actual state, so nobody can talk them into a fake result.
- **Venue Wi-Fi:** the network kept killing long connections mid-build, so I built a demo cache that can replay the entire demo offline.
- **A 4GB GPU:** each painted image took up to four minutes, so I generated the art in the background while building everything else.

## Accomplishments that I'm proud of
- A fully 3D, living model of my own town, matched to real census commuting data, built solo in a single day.
- Residents you can genuinely argue with, who give consistent, human reasons rooted in their simulated lives, and sometimes argue back.
- An AI planner you can watch get smarter in real time, finding better policies for less money every round.
- Choosing depth over breadth: I went all in on transportation and built it properly instead of a shallow version of everything.

## What I learned
- How real transportation planners predict behaviour, and why calibration is the line between a forecast and a guess.
- That AI is at its best when it proposes and explains while a transparent model does the judging.
- How to work with open government data like GTFS feeds, OpenStreetMap and the census.
- That design is not decoration. The exact same model felt fake or real depending entirely on how it was shown.

## What's next for MODESHIFT
- **The whole city:** home energy (heat pumps, solar) and EV adoption, using the same residents and the same engine.
- **Every trip, not just commutes:** school, shopping and errands.
- **Recalibrate to the 2026 census** the moment Statistics Canada releases it.
- **A real path to cities:** MODESHIFT could be offered to municipalities like Oakville and Halton Region as a subscription planning tool, replacing months of consultant studies with seconds of simulation, and giving residents a voice before decisions are made, not after.
