# MODESHIFT - Hackathon-Winning Playbook

Research synthesis on what actually wins top hackathons (Cal Hacks, Hack the North / MLH-tier, Devpost grand prizes, judge interviews), mapped to the Hack the Ridge 2026 rubric and the MODESHIFT demo. Date: 2026-12-05.

---

## The one meta-truth (read this first)

Judges see 30-100 demos and form their opinion in the **first 30 seconds** of each. Hackathons are not won by the most code - they are won by the team that shows the clearest, most believable, best-looking proof that it solved a problem the judges care about. For MODESHIFT with only **3.5 min + 1.5 min Q&A**, every second before the live CO2 counter drops is wasted budget. Design the entire pitch backwards from "the judge understands and is amazed within 30 seconds."

This directly attacks our scoring problem: the rubric only awards points for **objective evidence shown on screen**. So the strategy is: make every rubric line *visible and working* during the demo, not described.

---

## The 14 tactics (each mapped to our rubric + a MODESHIFT action)

### 1. Open on a visceral hook + a hard number, not a title slide
Winners open with a shocking stat or a "it's 3 AM and..." moment. "Lead with a statistic or relatable disaster"; if you don't grab them in ~15 seconds you blend into the other 60 demos.
- **Rubric:** Pitch (10), Theme Adjacency (15).
- **Apply to MODESHIFT:** First spoken line = the live on-screen number. "Oakville's commute puts **X tonnes of CO2** into the air every year. Watch." Boot animation is already playing behind you - the hook IS the product booting, no slides.

### 2. Move the demo to the front; it is the deciding factor
Across every source, the live demo is "the deciding factor." Winners trim slides and spend the bulk of time in the product. Recommended 3-min split: ~0:00-0:20 hook, 0:20-0:40 one-sentence solution, **0:40-2:30 live demo**, 2:30-2:50 tech + impact, 2:50-3:00 hard close.
- **Rubric:** Completeness (20), Pitch (10).
- **Apply to MODESHIFT:** No deck. The app is the deck. Spend ~110s of 210s driving: type policy → compile → ripple recolour → counter rolls down. Everything else is framing around it.

### 3. Always have a hardcoded, impressive-looking fallback + a pre-recorded backup video
Cal Hacks winner: "always have a hardcoded fallback... and your hardcoded demo must look really impressive." Standard practice: record the backup video **before the submission freeze**, decide in advance *who* calls "switch to the video" and after *how many seconds* of failure.
- **Rubric:** Completeness (20), Pitch (10) - protects everything.
- **Apply to MODESHIFT:** This is exactly our `DEMO_MODE=1` / `demo_cache/` plan - finish it early. Record a full-run screen capture by ~4:30 PM. Pre-script the exact policies so cache hits are guaranteed offline (Wi-Fi WILL be contested). Decide now: if a Claude call hangs >4s, say "here's the recorded run" and keep talking.

### 4. Remove fragile interactions from the live path
Cal Hacks winner deleted the click-to-control feature from the live demo because the agent wasn't robust, and ran keyboard-only. Winners "hardcode the demo path, mock external services, and rehearse the live run 5+ times."
- **Rubric:** Completeness (20).
- **Apply to MODESHIFT:** Pick ONE policy sentence, ONE resident to click, ONE town-hall run, ONE autopilot goal - all pre-cached and rehearsed. Do not free-type novel policies live; do not click a random particle. The demo rail is fixed; improvisation only in Q&A.

### 5. Show, don't tell - narrate a real user action, hide all code
"Never display code editors or terminal windows." Walk judges through the single thing a real user does. Use authentic data (real names/addresses), present on the target display.
- **Rubric:** Completeness (20), Practical Viability (10).
- **Apply to MODESHIFT:** Full-screen the map on the fair laptop (1440×900 / 1920×1080, already our target). Never show the FastAPI terminal or JSON except the deliberately-styled "policy card." Use real Oakville place names ("the Dundas bus," "Oakville GO") - grounds it as a real tool.

### 6. Frame everything through one human persona
"Frame your pitch through a human lens - a relatable persona who faces the exact problem." Emotional connection beats feature lists.
- **Rubric:** Impact (10), Pitch (10).
- **Apply to MODESHIFT:** The resident-chat feature IS this, built in. Pick one named synthetic resident (e.g. a shift worker in Bronte, low-income band) as the thread of the whole pitch: show their before/after, let them "speak," and have the Town Hall + equity panel pay off *their* story. One face, start to finish.

### 7. Name the hardest engineering decision out loud - once - while polish is on screen
"The hardest engineering decision gets named out loud... if the hard work is in the backend, say so while the frontend is on screen." Don't bury judges in jargon - confusion is not the same as being impressed.
- **Rubric:** Complexity (10), Innovation (15).
- **Apply to MODESHIFT:** One sentence, said while the map ripples: "Every one of 4,000 residents is re-deciding with a **calibrated discrete-choice model** - the same math transport consultants bill six figures for - and it runs in under 300ms." Then move on. The calibration panel (census vs model) is the on-screen proof; don't explain the logit math.

### 8. Make the "20% they can't follow" visibly working, never hand-waved
Judges reward evidence of substantial effort and real depth, but penalize complexity that's only *claimed*. Show the research/credibility signals (Cal Hacks winner name-dropped recent papers + an architecture diagram).
- **Rubric:** Complexity (10), Innovation (15).
- **Apply to MODESHIFT:** The Calibration panel is our single strongest objective evidence - census target vs model output, side by side, matching. Leave it visible. Keep a one-screen Mermaid architecture diagram in the README for the GitHub-browsing judge. Cite the logit coefficients as literature-based in code comments.

### 9. Balance across ALL rubric lines - judges penalize lopsided projects
Square's judge: reward "projects clearly trying to balance across all judging criteria"; Atlassian/Databricks penalize backend-heavy-no-UI and one-dimensional entries. Our rubric is explicitly 8 categories - a 95/100 with one zeroed line loses to a balanced 85.
- **Rubric:** ALL, especially the easy-to-miss ones.
- **Apply to MODESHIFT:** Do a rubric audit the night-of: Workshop Attendance (5) + Implementation (5) is 10 free points - say out loud "built in Python (the Intro to Python workshop)" and "fully synthetic, no personal data - Emkal's data-ownership principle." Equity panel = Impact. Cost/payback = Practical Viability. Make sure each line has one visible artifact.

### 10. Sell the business model - "would a town actually pay?"
Atlassian judge: "would you personally use it?" NEAR judge: "do they see the problem behind the solution?" Practical Viability's top band is "clear capitalizable profitability."
- **Rubric:** Practical Viability (10), Impact (10).
- **Apply to MODESHIFT:** One clean line in the pitch: "This replaces a $50-150k, months-long consultant transport study with a tool a planner runs in a lunch break - SaaS for municipalities, starting with Oakville and Halton." Sponsors in the room (Town of Oakville, Halton Environmental Network) ARE the customer - pitch to them.

### 11. Address the prompt/sponsor directly - solve their challenge, not yours
Judges "want you to solve the challenge they set." Knowing the judges' backgrounds "is very important for how you pitch." Theme Adjacency top band = "theme incorporated in all aspects."
- **Rubric:** Theme Adjacency (15) - one of our biggest categories.
- **Apply to MODESHIFT:** The theme is "a greener future for our communities" and the room contains the actual Town of Oakville. We are *literally* a greener-Oakville planning tool. Say the theme words back. Use real Oakville zones/routes so a local judge recognizes their own neighbourhood on the map - instant credibility.

### 12. Polish signals seriousness - but avoid the "template/vibe-coded" look
Google judge prioritizes aesthetics/UX over code quality for visual products; template submissions ("changed the background color") are penalized. The founder's own note: current UI looks "generic and vibe-coded." Judges can smell a default component-library grid.
- **Rubric:** Completeness (20, top band = "ready for commercial product launch"), Pitch (10).
- **Apply to MODESHIFT:** Kill the generic look: replace Space Grotesk with a more distinctive, *credible-civic* typeface pairing (a precise grotesk + a true mono for all numbers), ditch neon-sci-fi glow for restrained, data-dense "premium civic product" styling. One dedicated polish pass on the hero map + counter + one signature micro-interaction (the ripple recolour). Cal Hacks winner had one person do *only* UI, including a signature effect - pick our signature moment and perfect it.

### 13. Have ONE jaw-drop "aha" moment and build the demo around it
Winners "ensure the demo showcases the core innovation within the first 30 seconds" and lead with the most impressive feature. There must be a single moment judges can't look away from.
- **Rubric:** Innovation (15), Pitch (10).
- **Apply to MODESHIFT:** Our aha = type an English sentence → thousands of car particles ripple into buses/bikes → the giant CO2 number physically rolls down. Make that the *first* thing after the hook, not the last. Autopilot is the second aha for the close (see #14).

### 14. End decisively on your strongest number - don't trail off into "questions?"
"End decisively without asking for questions." Winners close on impact/vision, not logistics. The last number said is the one judges write down.
- **Rubric:** Pitch (10), Impact (10).
- **Apply to MODESHIFT:** Close on Autopilot's converged result: "I gave it a goal - cut commute emissions 20% for under $5M without hurting low-income residents - and it found the plan itself. **That's [N] tonnes of CO2, every year, for Oakville.**" Stop. Let it land. (Already the planned closing line in the brief - protect it.)

---

## Bonus: Q&A (1.5 min) - our 6 likely questions, pre-loaded

Judges probe "is this real?" and "do you see the problem behind the solution?" Have crisp answers ready (full versions go in PITCH.md):
1. **Is this real data?** - Real Oakville Transit GTFS, real GO stations, StatCan 2021 census shares; population is synthetic (and that's a privacy feature). Sources in-app.
2. **How accurate?** - Calibrated to census mode shares; show the panel. It's a planning-grade estimate, labeled as an estimate.
3. **What's AI vs math?** - Claude does language (policy compile, residents, autopilot reasoning); the simulation is a deterministic calibrated model. We don't hide the seam; it's the point.
4. **Why would a town pay?** - Replaces slow/expensive consultant studies; instant what-if testing.
5. **What's the hardest part?** - Calibration + sub-300ms vectorized runs so the agent can iterate live.
6. **What's next?** - More cities, real-time GTFS, public-consultation mode.

---

## Common mistakes to actively avoid (from the sources)

- Opening with a title/team slide instead of the hook or product.
- Explaining architecture before showing it work (jargon ≠ impressive).
- A sparse Devpost/README - judges downgrade thin documentation even behind a slick app. Fill README + DEVPOST fully (we have both planned).
- Free-typing / clicking live on fragile paths. Rehearse the fixed rail 5+ times.
- Running over time. At 3.5 min, over-time = cut off mid-aha. Rehearse to 3:15.
- Unbalanced submission - any zeroed rubric line is a silent loss.

---

## Sources

- [We Won 1st Place Grand Prize at Cal Hacks - Dylan Lu](https://blog.dylanlu.com/cal-hacks-12/)
- [How to win a hackathon: Advice from 5 seasoned judges - Devpost](https://info.devpost.com/blog/hackathon-judging-tips)
- [Land your hackathon pitch: a playbook for winning the room - Xero Dev Blog](https://devblog.xero.com/land-your-hackathon-pitch-a-playbook-for-winning-the-room-8b327de726ca)
- [Hackathon Demo and Presentation Tips: Pitch in 3 Minutes and Win - Reskilll](https://reskilll.com/blogs/hackathon-demo-presentation-tips-pitch-3-minutes-win-2026/)
- [How I Win Most Hackathons - Serial Hacker (Sze Yu Sim)](https://szeyusim.medium.com/how-i-win-most-hackathons-stories-pro-tips-from-a-serial-hacker-1969c6470f92)
- [How to Win a Hackathon - Nick Singh](https://www.nicksingh.com/posts/win-hackathons-a-how-to-guide)
- [The hackathon insider playbook - from an 8x winner](https://medium.com/codetodeploy/the-hackathon-insider-playbook-from-a-8x-winner-de83d138bab5)
- [10 Tips To Help You Rock Your Next Hackathon Demo - AngelHack](https://medium.com/angelhack/10-tips-to-help-you-rock-your-next-hackathon-demo-f7232a042d83)
- [What Makes a Great Hack: How Jurors Choose Winning Projects - Music Hackspace](https://musichackspace.org/blog/what-makes-a-great-hack)
- [Hackathon Judging Criteria & Scoring Rubric - MAPD Events](https://mapdevents.com/hackathon-judging-criteria/)
- [Smart City Hackathon (Impact 25% weighting example) - Devpost](https://smartcity-hackathon.devpost.com/)
- [City Mobility Challenge (transport judges panel) - Devpost](https://city.devpost.com/)
