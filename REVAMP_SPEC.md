# MODESHIFT - REVAMP SPEC (final, build-from-this)

Single source of truth for the visual + narrative revamp. It supersedes the "dark cinematic
mission-control" language in `CLAUDE.md §7`, `BUILD_CONTRACT.md "DESIGN TOKENS"`, and the current
`frontend/src/index.css` / `frontend/tailwind.config.ts`. Synthesizes the four research reports in
`research/`. Engineers: implement directly against the file/line references below.

Hard rule: **nothing glows.** If a value exists only to make something glow (shadow-as-halo, neon
chroma, infinite pulse), delete it. The map's particle simulation is the only continuously-moving,
luminous thing - and even it loses its neon.

---

## 1. Creative concept / positioning

**Name the aesthetic: "Civic Instrument."** MODESHIFT is the screen a Town of Oakville transport
planner has open during a budget meeting - a calm, dense, editorial analytics instrument, closer to
**Linear + Stripe + Palantir Foundry + an FT/NYT data-journalism graphic** than to any dashboard
template. Near-black *neutral* grey, paper-white type, **one** restrained indigo accent for anything
interactive, and the five transport-mode colours *muted* and used strictly to encode mode. Trust is
manufactured by restraint, alignment, tabular numbers, visible units, and cited sources - not by
spectacle. The hero serif number makes it look *expensive and editorial*; the dense calibration
table makes it look *real*.

**We explicitly reject the neon-glow sci-fi HUD:** no glassmorphism / backdrop-blur, no corner
crosshair ticks, no scanlines, no glow rings or halo shadows, no infinite pulse/flicker/sweep, no
simultaneous cyan+violet+lime+amber saturation, no uppercase letter-spaced mono "readout" labels.
Those are the exact tells that read "AI-generated / vibe-coded," and three of our judging sponsors
(Deloitte, Geotab, Town of Oakville) are domain pros who read that instantly. Spectacle is spent in
exactly one place: the policy-apply recolour ripple on the map.

---

## 2. Final design system

### 2.1 Color tokens (replace all of `:root` in `index.css`; mirror into `tailwind.config.ts`)

Neutrals - cool *neutral* near-black ramp (drop the blue-black `#05070a`):

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#0A0B0D` | App background behind the map (never pure #000) |
| `--surface-1` | `#121316` | Floating panel surface (opaque) |
| `--surface-2` | `#1A1C20` | Raised: inputs, hovered rows, popovers, chips |
| `--surface-3` | `#232529` | Highest: active selection, open menu row |
| `--hairline` | `#2A2D33` | Default 1px borders / dividers |
| `--hairline-strong` | `#3A3E45` | Emphasised border (focused input, active panel) |

Text ramp (paper-white → muted):

| Token | Hex | Use |
|---|---|---|
| `--text-1` | `#F2F3F5` | Primary: headings, key numbers (not pure white) |
| `--text-2` | `#B4B8C0` | Secondary body copy |
| `--text-3` | `#7D828C` | Muted: labels, captions, units |
| `--text-4` | `#565A62` | Faint: disabled, axis ticks, placeholder |

The ONE accent - restrained indigo (interaction only; never decorative):

| Token | Hex | Use |
|---|---|---|
| `--accent` | `#5B6CFF` | Primary CTA, selection, focus ring, "Apply policy" |
| `--accent-hover` | `#6E7DFF` | Hover |
| `--accent-weak` | `rgba(91,108,255,0.12)` | Tint fill: selected row bg, focus halo, active autopilot node |
| `--accent-text` | `#A7B1FF` | Links / accent text on dark |

Semantic (deltas, validation, equity) - desaturated, WCAG-legible:

| Token | Hex | Meaning |
|---|---|---|
| `--positive` | `#4FB477` | CO₂ down / savings / helped (muted green) |
| `--negative` | `#D96C6C` | CO₂ up / over cost / hurt (muted brick red) |
| `--caution` | `#D7A04B` | Over budget / equity flag (ochre) |

Mode palette - kept for encoding, **muted + unified** (neon → refined). **Must be changed in THREE
places kept in sync:** `index.css`, `tailwind.config.ts` `colors.mode`, and
`backend/app/schemas.py:25` `MODE_COLORS` (RGB ints - the particles read these via `/api/bootstrap`).

| Mode | Old neon (hex / rgb) | **NEW hex** | **NEW rgb (schemas.py)** |
|---|---|---|---|
| car | `#FF8A4C` / `[255,138,76]` | `#E08A5B` | `[224,138,91]` |
| bus | `#3CDCF0` / `[60,220,240]` | `#56A8C9` | `[86,168,201]` |
| go | `#A878FF` / `[168,120,255]` | `#8E7BC4` | `[142,123,196]` |
| bike | `#B0F050` / `[176,240,80]` | `#9DBE63` | `[157,190,99]` |
| walk | `#E2E8F0` / `[226,232,240]` | `#C9CDD6` | `[201,205,214]` |

Mode-colour rules: appear ONLY where they encode mode (particles, mode-share bars, legend, route
lines, dossier mode icons). CO₂ zone choropleth = a **single sequential ramp** `--surface-2` → muted
ochre (`--caution`), wide lightness range, never a rainbow and never a glow.

Delete these tokens entirely: `--glow-cyan`, `--panel` (translucent), the `box-shadow.panel-active`
cyan-glow shadow, `letterSpacing.label: 0.12em` (becomes a case/weight label, see §2.3).

### 2.2 Fonts - Option A "Civic Editorial" (final choice)

Install (bundled via `@fontsource`, offline-safe, all OFL-1.1 - record in `data/SOURCES.md`):

```bash
npm i @fontsource-variable/hanken-grotesk @fontsource-variable/fraunces @fontsource-variable/geist-mono
npm uninstall @fontsource-variable/space-grotesk @fontsource-variable/jetbrains-mono
```

Imports - replace `index.css:7-8`:

```css
@import '@fontsource-variable/hanken-grotesk';
@import '@fontsource-variable/fraunces/full.css';   /* /full REQUIRED for opsz+SOFT+WONK */
@import '@fontsource-variable/geist-mono';
```

Family stacks - replace `index.css:49-50`, add display:

```css
--font-ui:      'Hanken Grotesk Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;
--font-display: 'Fraunces Variable', 'Hanken Grotesk Variable', Georgia, serif;
--font-mono:    'Geist Mono Variable', ui-monospace, 'SF Mono', monospace;
```

Tailwind `fontFamily` - replace `tailwind.config.ts:34-37`:

```ts
sans:    ['"Hanken Grotesk Variable"', 'system-ui', 'sans-serif'],
display: ['"Fraunces Variable"', '"Hanken Grotesk Variable"', 'Georgia', 'serif'],
mono:    ['"Geist Mono Variable"', 'ui-monospace', 'monospace'],
```

Roles: **Fraunces (display serif)** is used ONLY for the hero CO₂ number, the big delta, section
hero/Town-Hall title, and the boot wordmark - it is the "stop walking" differentiator. **Hanken
Grotesk** for all UI/body/labels. **Geist Mono** for every numeral, unit, ID, coordinate, table
cell - never for prose or labels.

### 2.3 Type scale (base body 14px)

| Token | Role | Family | size / lh | weight | tracking |
|---|---|---|---|---|---|
| `display-hero` | CO₂ counter | display | 84 / 0.9 | 560 | -0.02em |
| `display-1` | section hero / Town Hall title | display | 40 / 1.0 | 520 | -0.02em |
| `display-2` | large delta | display | 28 / 1.05 | 540 | -0.015em |
| `h1` | panel title | ui | 20 / 1.2 | 600 | -0.015em |
| `h2` | subsection | ui | 16 / 1.25 | 600 | -0.01em |
| `h3` | card title | ui | 14 / 1.3 | 600 | -0.005em |
| `body` | default | ui | 14 / 1.5 | 400 | 0 |
| `body-sm` | secondary | ui | 13 / 1.45 | 400 | 0 |
| `label` | section label | ui | 12 / 1.0 | 600 | **0, sentence case, `--text-3`** |
| `micro` | tick / footnote | mono | 10 / 1.0 | 500 | 0.04em |
| `data-lg` | big inline metric | mono | 24 / 1.0 | 500 | 0 |
| `data` | metric / table cell | mono | 13 / 1.3 | 500 | 0 |
| `data-sm` | dense table / legend | mono | 11 / 1.2 | 500 | 0.01em |

Labels change from "11px UPPERCASE 0.12em mono caps" → **12px Hanken 600 sentence-case `--text-3`,
tracking 0.** This single change kills most of the HUD-tell.

Fraunces hero recipe (the money setting) - apply at `HeroCO2.tsx:37`:

```css
.hero-number {
  font-family: var(--font-display);
  font-weight: 560;
  font-variation-settings: 'opsz' 144, 'SOFT' 24, 'WONK' 0;
  font-variant-numeric: tabular-nums lining-nums;  /* Fraunces defaults to old-style - force lining */
  letter-spacing: -0.02em;
  line-height: 0.9;
}
```

Global numerals rule (strengthen `index.css:82-88`):

```css
.num, tt, [data-numeric], .font-mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums slashed-zero lining-nums;
  font-feature-settings: 'tnum' 1, 'zero' 1, 'ss01' 1;
  letter-spacing: 0;
}
```

### 2.4 Spacing & radius

Strict 4px grid: `4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64`. Panel padding 16px; section gap
16-24px; floating panels inset 16px from the viewport edge (not flush). Table rows 28-32px (dense
24px), aligned. **Radius: `--radius-sm 6px` (controls/chips), `--radius-md 8px` (panels).** Kill the
current 14px everywhere.

### 2.5 Elevation / material - flat, opaque, editorial

Delete glassmorphism entirely: no `backdrop-filter`, no `saturate()`, no inset top-highlight, no
drama shadow, no glow ring. Three-step ladder of **opaque** surfaces + one subtle shadow:

| Level | Surface | Border | Shadow |
|---|---|---|---|
| Base | `--bg` | - | - |
| Panel over map | `--surface-1` opaque | 1px `--hairline` | `0 1px 2px rgba(0,0,0,.4), 0 8px 24px -12px rgba(0,0,0,.6)` |
| Popover / menu | `--surface-2` | 1px `--hairline-strong` | `0 8px 32px -8px rgba(0,0,0,.7)` |

Opaque panels (Felt/Foundry pattern) read cleaner over a map than blurred mud - the map shows
through the *gaps*, not through the panel. Active panel = 1px `--accent` border, NO bloom. Focus =
`box-shadow: 0 0 0 1px var(--accent), 0 0 0 4px var(--accent-weak)` (clean ring, not glow).

### 2.6 Motion

Durations `--dur-1 120ms` (hover/press), `--dur-2 180ms` (panel in/out, tab), `--dur-3 260ms`
(recolour wave, count-up settle). Nothing UI over ~300ms. Easing: enters `cubic-bezier(0.2,0,0,1)`,
exits `cubic-bezier(0.4,0,1,1)`. Drop the `cubic-bezier(0.22,1,0.36,1)` overshoot. **No infinite
UI animation** - delete `shift-pulse/flicker/sweep`, `.anim-pulse/.anim-flicker`. Only continuous
motion = the particle sim, plus one quiet 1-dot "computing" indicator on the active autopilot node.
Count-up ≤600ms ease-out, a settle not a slot-machine. Respect `prefers-reduced-motion` → instant.

---

## 3. Per-component changes (remove → build)

### Boot / loading (`Boot.tsx`)
- REMOVE: scanline overlay (`.scanlines`), coordinate-flicker / scan-line intro text, any
  letter-spaced mono caps, bounce/slide-overshoot panel entrances.
- BUILD: ~2.2s, 3 beats. (1) black → Fraunces wordmark **MODESHIFT** fades up centered with a
  one-line `--text-3` descriptor "Transport policy simulator · Town of Oakville" (Hanken 13px).
  (2) Map camera eases in over Lake Ontario (existing fly-in, no scanlines). (3) Panels **fade**
  (opacity+4px rise, 180ms, staggered 40ms), never slide-bounce. A small skippable "Skip" text
  button bottom-right in `--text-3`. This is the opener - restraint here signals premium.

### Hero CO₂ (`HeroCO2.tsx`, right panel)
- REMOVE: glow, pulse, mono "readout" styling, uppercase tracked label.
- BUILD: Fraunces `.hero-number` 84px `--text-1`, unit `t CO₂ / yr` beneath in 11px `--text-3` mono.
  Delta line below: mono `data-lg`, `▼`/`▲` glyph + `--positive`/`--negative`, e.g. `▼ 4,210 t · −18.3%`.
  Count-up ≤600ms ease-out, tabular so width never jitters. A tiny "estimate" tag (`--surface-2`,
  `--text-3`, 6px radius) sits beside the unit - honesty = trust.

### Command bar (`CommandBar.tsx`, top center, ⌘K/Ctrl+K)
- REMOVE: glass, glow-active, corner ticks.
- BUILD: `--surface-2`, 1px hairline, `--radius-md`, 12-16px padding, Hanken 14px input, mono
  placeholder "Describe a policy… e.g. Dundas bus every 10 min, $10/day to park at Oakville GO".
  Focus = accent ring (§2.5). After compile, the parsed **policy card** is a quiet key→value table:
  each lever row = label (Hanken `label`) + mono value + a `--text-3` unit + tiny source/estimate
  tag. No glowing chips. "Apply policy" button = solid `--accent`, the only filled button in the UI.

### Map trails / particles (`MapView.tsx`) - de-neon WITHOUT killing the hero
- REMOVE: any glow. Specifically drop the "glowing outline" zone treatment (`MapView.tsx:99`) and
  the bright GO-station halo (`MapView.tsx:132-137`); mode colours now come from the refined RGB in
  `schemas.py` via bootstrap, so no code change is needed to recolour, just the data.
- BUILD / tune:
  - TripsLayer (`:116-128`): keep trails, but emphasis comes from **width + opacity**, not glow.
    Base `getWidth` 1.6px (was 1.9), changed-mode width 4px (was 5); `widthMinPixels: 1.4`. Set
    trail alpha so trails fade to ~0; particle head full alpha. `trailLength` unchanged.
  - Zones: flat **fill** choropleth on the sequential CO₂ ramp (`--surface-2`→`--caution`) at low
    opacity (~0.18 max), 1px `--hairline` outline - NOT a glowing extruded slab. Keep subtle 3D
    extrusion height ∝ CO₂ if cheap, but no emissive glow.
  - GO stations (`:132-137`): small crisp dots in refined GO `#8E7BC4`, 1px `--hairline-strong`
    stroke, no halo.
  - Route lines: thin (1px) refined mode colour at ~0.5 opacity; GO line one step brighter. Not
    "luminous."
  - The **ripple** (policy apply) stays - staggered colour/width transition outward from the
    affected corridor, 260ms per ring, opacity/colour tween only, NO glow pulse. This is the single
    sanctioned spectacle; make it crisp.
  - Basemap stays CARTO Dark Matter (free, attribution required). Attribution restyled: `--bg` 55%
    bg, `--text-4`, 10px mono.

### Result card (`ResultCard.tsx`) + mode-share (`ModeBar.tsx`)
- REMOVE: glass, glowing bars, neon.
- BUILD: opaque `--surface-1` panel. Mode-share = flat stacked bars in refined palette, 1px gaps,
  `--text-3` labels + right-aligned mono % values; on apply, widths tween 260ms. Cost / cost-per-
  tonne as a small mono key→value block with units and an "estimate" tag. Equity = horizontal
  diverging bars by income band around a 0 baseline (`--positive` right, `--negative` left, muted).

### Calibration panel (left panel) - the trust centerpiece
- BUILD a real statistics **table**: columns `mode | census target | model | residual`. Mono,
  right-aligned, tabular; residual tinted `--positive`/`--negative`; header row in `label` style.
  Make it look like a regression output, not a dashboard widget. This is our strongest on-screen
  objective evidence - give it visual weight and a "Source: StatCan 2021 Census, Oakville CSD" line
  in `--text-3` with the source link in `--accent-text`.

### Evidence / Sources (left panel, collapsible)
- BUILD: plain cited rows - dataset name (Hanken body), source link `--accent-text`, license +
  "estimate" pill (`--surface-2`, `--text-3`) where applicable. Visible citations ARE the premium
  signal; do not hide this. Pull from `/api/bootstrap sources[]`.

### Dossier (`Dossier.tsx`, resident click)
- REMOVE: glass, glow, ticks.
- BUILD: opaque `--surface-2` pinned card. Synthetic ID (mono), home zone, job location, income
  band, and a before→after commute row with mode icons in refined palette + probability bars
  (mono %). Header note "Synthetic resident - no personal data" in `--text-3` (ties to the Emkal /
  data-ownership story). Chat thread opens beside it (see below).

### Resident chat (beside dossier)
- BUILD: calm message list, Hanken 14px, user messages in `--surface-3`, resident in `--surface-2`;
  streaming cursor = a single blinking `▍` in `--text-3` (the one allowed blink, during active
  stream only). No bubbles-with-glow.

### Town Hall (`TownHall.tsx`, full-width overlay)
- REMOVE: photo-glam, gradients, glow.
- BUILD: title in Fraunces `display-1`. Participant avatars = flat geometric monograms (initials)
  on `--surface-2` tiles, each with a single mode-colour corner accent (their current mode). Active
  speaker = `--accent` 1px border + the blink cursor; others at rest. Streamed transcript in a clean
  column. At the end, extracted **grievance chips**: `--surface-2`, `--text-2`, 6px radius, one line
  each (who · problem · fix) - quiet, not neon tags.

### Autopilot (`Autopilot.tsx`, bottom timeline)
- REMOVE: glow nodes, pulsing rail.
- BUILD: a 1px `--hairline` horizontal rail; each iteration = a small filled dot. Current best node
  = `--accent` fill + `--accent-weak` halo ring (static). Active/working node = one quiet
  animated dot (the only allowed "computing" motion). Each node expands to a compact mono stat line:
  `CO₂ ▼ 4.2k t · $3.8M/yr · score 0.91` + a one-line Hanken rationale. "Apply best plan" = solid
  `--accent` button; loads the plan onto the map (triggers the ripple). The final converged CO₂
  number is the pitch's last spoken line - make this node visually terminal (slightly larger, accent).

### Global chrome (`index.css`)
Delete: `.glass`, `.glass-active`, `.tick-frame` (+ `::before/::after`), `.scanlines`, `.hud-label`,
`@keyframes shift-pulse/flicker/sweep`, `.anim-pulse/.anim-flicker`, `--glow-cyan`, cyan
`::selection` (→ `--accent-weak`), `boxShadow.panel-active`. Rewrite `.readout`/`.hud-label` usages
to the new `label`/`data` tokens. Reframe "mission-control" comments → "civic transport analytics."

---

## 4. Demo narrative + first-10-seconds hook

**210s budget. Front-load the demo (~110s driving the app). No title slide - the boot IS the opener.**
Thread ONE named resident ("Priya, Glen Abbey, drives to Mississauga") through chat → equity → town
hall so every feature pays off the same person.

Split: hook 0:00-0:20 · solution framing 0:20-0:40 · live demo 0:40-2:30 · tech+impact 2:30-2:50 ·
hard close 2:50-3:00 (+ ~30s buffer under the 3.5-min cap).

**First 10 seconds (exact):** app is already booted on the dark Oakville map with particles flowing
and the Fraunces CO₂ counter live. First spoken line, no preamble:

> "This is every commuter in Oakville, right now - and that number is the CO₂ their car commutes
> burn every year. Watch what happens when the town tries one policy, before spending a dollar."

Then type the pre-cached policy ("Run the Dundas bus every 10 minutes and charge $10/day to park at
Oakville GO"), the parsed policy card appears, Apply → the **ripple** recolours particles car→bus/
bike and the counter settles **down**. While the ripple plays, name the hard part ONCE: "A
calibrated discrete-choice model - 4,000 synthetic residents, re-deciding in under 300 milliseconds."
Point at the Calibration table as the proof. Click Priya → she explains her switch → Town Hall → one
grievance → Autopilot goal ("cut commute emissions 20% under $5M/yr without hurting low-income
residents") converges live. **Close on Autopilot's converged CO₂ number as the literal last
sentence.** Say out loud: "built in Python" and "fully synthetic, no personal data - Emkal's data-
ownership principle," and "this replaces a $50-150k consultant study for Oakville and Halton."

Pre-record a backup screen capture of this exact run before 4:30 PM; `DEMO_MODE=1` replays all
Claude calls from `demo_cache/`. If anything hangs >4s, cut to the recording.

---

## 5. Implementation checklist (rubric-tuned)

**P0 - do first; these win Completeness/Innovation/Theme and kill the vibe-coded look.**
1. Swap fonts: install Hanken+Fraunces+Geist Mono, remove Space Grotesk/JetBrains; update
   `index.css:7-8,49-50` imports/stacks + `tailwind.config.ts:34-37` + `fontSize` tokens.
2. Replace the entire color `:root` with §2.1 tokens; mirror into `tailwind.config.ts colors`;
   update `schemas.py:25 MODE_COLORS` to the refined RGB (keeps particles in sync).
3. Delete glass/glow/tick/scanline/pulse chrome from `index.css` (§3 global list); rebuild panels
   as opaque `--surface-1` + hairline + one soft shadow; radius 14→8.
4. Hero CO₂ → Fraunces `.hero-number` recipe (`HeroCO2.tsx:37`); strengthen global numerals rule.
5. De-neon the map (`MapView.tsx`): width/opacity emphasis, flat choropleth zones, crisp GO dots,
   thin routes, keep the ripple as the only spectacle.
6. Relabel everything: uppercase tracked mono caps → sentence-case Hanken `label`.

**P1 - the trust + narrative layer.**
7. Calibration panel as a real residual table with StatCan source line.
8. Evidence/Sources list with links + estimate pills (from bootstrap `sources[]`).
9. Result/Mode/Equity panels flat-rebuild; count-up/width tweens ≤260-600ms; add "estimate" tags.
10. Dossier + resident chat restyle; "synthetic, no personal data" note.
11. Boot sequence restraint pass (wordmark + fade-in, no scanlines), Skip button.

**P2 - polish, do if time remains (cut order: zone breakdown → cost detail → town-hall polish → boot polish).**
12. Town Hall monogram avatars + grievance chips restyle.
13. Autopilot timeline dots/rail + terminal best node + one quiet computing dot.
14. `prefers-reduced-motion` fallbacks; attribution restyle; record `data/SOURCES.md` font licenses.
15. Screenshot at 1440×900 and 1920×1080; critique ruthlessly vs this spec; iterate the ripple
    micro-interaction until it's crisp.

**Never cut:** map+particles, policy compile→ripple recolour, the CO₂ counter, resident chat,
Autopilot. If behind: keep P0 complete over starting P2 - a fully-consistent flat look on fewer
screens beats a half-converted neon/flat hybrid.
