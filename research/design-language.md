# MODESHIFT — Premium Real-Product Design Language

**Goal:** make MODESHIFT read as a *real, expensive, trustworthy civic-planning / geospatial-analytics product* — something the Town of Oakville would actually license — and NOT an AI-generated neon sci-fi HUD. This doc is the design system of record. It overrides the "dark cinematic mission-control" language currently in `frontend/src/index.css`.

The north star is a blend of four real reference products:

- **Linear** — near-black editorial surfaces, one confident accent, paper-white type, zero decoration. ([Linear design system](https://www.designsystems.one/design-systems/linear), [DesignMD: Linear](https://designmd.cc/benchmarks/linear))
- **Stripe** — a single variable typeface at a *thin* weight with size-proportional negative tracking; craft lives in spacing and tabular numbers, not effects. ([Stripe design system](https://www.shadcn.io/design/stripe))
- **Vercel / Geist** — strict 4px spacing grid, flat surfaces, hairline borders, big tight headings. ([Vercel DESIGN.md](https://github.com/educlopez/design-bites/blob/main/design-mds/vercel.com/DESIGN.md))
- **Palantir Blueprint / Foundry** — *operational* density. Software "for consequential work." WCAG-compliant intents, dense tables, strong alignment, no glow. ([Palantir Blueprint DESIGN.md](https://github.com/ndroussi/design-md-for-ai/blob/main/design-md/palantir/DESIGN.md))

And for data/color discipline: **NYT & FT data journalism** — mostly monochrome, color used sparingly and strategically, sequential scales with a wide lightness range. ([Datawrapper: colors for data vis](https://www.datawrapper.de/blog/colors-for-data-vis-style-guides), [NYT color system](https://www.colorpalettegenerator.ai/brands/the-new-york-times))

---

## 1. What separates "real premium" from "AI sci-fi HUD"

This is the thesis. Every decision below serves it.

| Dimension | AI-generated HUD (what we have) | Real premium product (what we want) |
|---|---|---|
| **Color** | Many saturated neons at once (cyan + violet + lime + amber all glowing) | One desaturated base + **one** confident accent; data color used sparingly and only where it encodes meaning |
| **Material** | Glassmorphism, `backdrop-blur`, inset highlights, "depth" everywhere | **Flat, opaque, editorial** surfaces; depth comes from a 2–3 step elevation ladder of solid greys, not blur |
| **Borders** | Glowing rings, `box-shadow` halos, animated gradients | 1px **hairline** borders, same hue family, barely-there |
| **Decoration** | Corner ticks, scanlines, crosshairs, "scan" sweeps, flicker | **None.** Decoration is noise. The data is the decoration. |
| **Type** | Generic geometric grotesk (Space Grotesk), letter-spaced UPPERCASE mono caps as labels | One refined variable grotesk + mono *only for numbers*; labels are sentence/normal case, small, calm |
| **Numbers** | Big glowing "readouts," roll animations as spectacle | Tabular mono, aligned to the pixel; animation is a quick count, not a slot-machine |
| **Motion** | Pulses, flickers, infinite glows, sweeps | Purposeful, short (120–260ms), eased; nothing loops forever except the map sim |
| **Density** | Sparse hero numbers floating in space | **Operational density** — real tables, labelled rows, source citations, confidence intervals |
| **Trust signals** | "Mission control" theatrics | Units, sources, "estimate" labels, methodology links, calibration residuals |

The single biggest lever: **delete the glow and the glass.** A flat near-black product with disciplined type instantly reads 10x more expensive than a glowing one.

---

## 2. Color system

A sophisticated, **mostly-desaturated dark palette** + **ONE confident accent**. Mode colors are kept (they're semantic to the sim) but **muted and refined** — pulled off their neon corners, brought to a consistent chroma/lightness so they read as a designed set, not a highlighter pack.

### 2.1 Neutrals (the 95% of the UI)

A cool near-black grey ramp. Note it's *neutral grey*, not the current blue-black `#05070a`; neutral reads more like a real instrument/editorial product and lets the one accent do the talking.

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#0A0B0D` | App background (behind the map). Near-black, slightly warm-neutral, **not** pure #000 |
| `--surface-1` | `#121316` | Primary panel surface (opaque) |
| `--surface-2` | `#1A1C20` | Raised: inputs, hovered rows, popovers |
| `--surface-3` | `#232529` | Highest: active selection, menus |
| `--hairline` | `#2A2D33` | Default 1px borders / dividers |
| `--hairline-strong` | `#3A3E45` | Emphasised border (focused input, active panel) |

Text ramp (paper-white down to muted — mirrors Linear's `#f7f8f8 / #d0d6e0 / #8a8f98`):

| Token | Hex | Use |
|---|---|---|
| `--text-1` | `#F2F3F5` | Primary: headings, key numbers (NOT pure white) |
| `--text-2` | `#B4B8C0` | Secondary body copy |
| `--text-3` | `#7D828C` | Muted: labels, captions, units |
| `--text-4` | `#565A62` | Faint: disabled, axis ticks, placeholder |

### 2.2 The ONE accent

Pick a single confident accent and use it *only* for: the primary CTA, the active/selected state, focus rings, and the "apply policy" action. A **restrained indigo** (Linear/Stripe territory) reads as trustworthy software, not a toy.

| Token | Hex | Use |
|---|---|---|
| `--accent` | `#5B6CFF` | Primary action, selection, focus ring, active nav |
| `--accent-hover` | `#6E7DFF` | Hover state |
| `--accent-weak` | `rgba(91,108,255,0.12)` | Tint fills (selected row bg, focus halo) |
| `--accent-text` | `#A7B1FF` | Accent-colored text/links on dark |

> Why indigo over "acid lime"/cyan: lime/cyan on near-black is the single strongest "AI-generated" tell. Indigo is the quiet default of Linear, Stripe, and Vercel — it signals *infrastructure*, not *demo*.

### 2.3 Semantic (status) — desaturated, WCAG-legible

Use for deltas, validation, equity warnings. Muted, not candy.

| Token | Hex | Meaning |
|---|---|---|
| `--positive` | `#4FB477` | CO₂ down / good / savings (muted green, not neon) |
| `--negative` | `#D96C6C` | CO₂ up / cost overrun / hurt group (muted brick red) |
| `--caution` | `#D7A04B` | Over budget / equity flag (amber ochre) |

### 2.4 Mode palette — kept, but muted and unified

The sim needs 5 distinguishable mode colors on the map AND in charts/legend. Keep the *identities* but drop the saturation ~20–30% and unify lightness so they look like a commissioned cartographic set. Current → refined:

| Mode | Current (neon) | **Refined** | Notes |
|---|---|---|---|
| Car | `#ff8a4c` | `#E08A5B` | Warm terracotta, not safety-orange |
| Local bus | `#3cdcf0` | `#56A8C9` | Steel cyan, desaturated |
| GO train | `#a878ff` | `#8E7BC4` | Dusty violet |
| Bike | `#b0f050` | `#9DBE63` | Olive-lime, NOT highlighter acid |
| Walk | `#e2e8f0` | `#C9CDD6` | Soft warm grey-white |

Rules for mode color:
- These colors appear **only** where they encode mode (particles, mode-share bars, legend, route lines). Never as decorative accents.
- On the map, draw them at the refined chroma but let particle *opacity/size* carry emphasis, not glow.
- Choropleth / zone extrusion for CO₂ intensity must be a **single sequential ramp with a wide lightness range** (e.g. `--surface-2` → `--caution` through a muted orange ramp), per data-journalism best practice — not a rainbow and not a glow. ([Datawrapper](https://www.datawrapper.de/blog/colors-for-data-vis-style-guides))

---

## 3. Spacing & grid

Strict **4px base grid** (Vercel/Geist convention). No arbitrary values.

```
--space-1: 4px    --space-2: 8px    --space-3: 12px   --space-4: 16px
--space-5: 20px   --space-6: 24px   --space-8: 32px   --space-10: 40px
--space-12: 48px  --space-16: 64px
```

- Panel outer padding: `16px` (`--space-4`); section gap inside a panel: `16–24px`.
- Floating HUD panels sit off the viewport edge by `16px`, not flush.
- Row height in data tables: `28–32px`; dense tables `24px`. Consistent, aligned.
- Radius: **small and consistent.** `--radius-sm: 6px` (controls, chips), `--radius-md: 8px` (panels/cards). Kill the current `14px` — big radii + glass read as "app template." Real instruments use tight radii.
- Max two panels competing for attention at once. Everything else recedes.

---

## 4. Elevation & material — flat/editorial, not glassy

**Delete glassmorphism entirely.** No `backdrop-filter`, no `saturate()`, no inset top-highlight, no outer glow.

Elevation is a **3-step ladder of opaque solid surfaces + a single soft shadow**:

| Level | Surface | Border | Shadow |
|---|---|---|---|
| Base | `--bg` | — | — |
| Panel (floating over map) | `--surface-1`, **opaque** | `1px --hairline` | `0 1px 2px rgba(0,0,0,.4), 0 8px 24px -12px rgba(0,0,0,.6)` |
| Popover / menu | `--surface-2` | `1px --hairline-strong` | `0 8px 32px -8px rgba(0,0,0,.7)` |

Rationale: opaque panels over a map are what real GIS/analytics tools (Felt, Foundry) do — the map reads cleanly *through the gaps between panels*, not blurred mud *behind* them. Shadows are for separation, never for drama. One subtle shadow per element, max.

Focus state: `box-shadow: 0 0 0 1px --accent, 0 0 0 4px --accent-weak;` — a clean ring, not a glow bloom.

---

## 5. Typography

### 5.1 Families
- **UI / display:** replace **Space Grotesk** with **Inter** (or Inter Tight) — Linear's choice, the de facto "serious software" grotesk. (If a touch more character is wanted for display headings only, **Geist** is the Vercel option. Pick ONE; don't mix.) Keep bundling via `@fontsource` for offline.
- **Numbers / data only:** keep a mono, but prefer **Geist Mono** or **IBM Plex Mono** over JetBrains Mono for a slightly less "coder" tone. Mono is used *exclusively* for numerals, units, IDs, coordinates — never for labels or prose.

> Why not Space Grotesk: it's the single most over-used "vibe-coded hackathon" display font of the last three years. Its quirky geometric glyphs read as *trendy*, not *trustworthy*. Inter disappears and lets the data speak — which is exactly the premium move.

### 5.2 Scale & tracking (Stripe-style size-proportional negative tracking)

Tracking tightens as size grows; it is **0 or positive, never**, at label sizes. ([Stripe](https://www.shadcn.io/design/stripe))

| Role | Size / line | Weight | Letter-spacing |
|---|---|---|---|
| Hero number (CO₂ readout) | 48–56px | 500 (medium, not bold) | -0.02em |
| H1 / panel title | 24px / 30 | 600 | -0.02em |
| H2 / section | 18px / 24 | 600 | -0.015em |
| Body | 14px / 20 | 400 | 0 |
| Small / meta | 13px / 18 | 400 | 0 |
| **Label** | 12px / 16 | 500 | **0** — sentence case, `--text-3` |
| Caption / unit | 11px / 14 | 500 | 0 |

### 5.3 Number treatment
- Always `font-variant-numeric: tabular-nums` + mono so columns align and counters don't jitter.
- Units (`t CO₂/yr`, `$`, `%`) in `--text-3` at the caption size, set beside the mono value — never same weight/color as the number.
- Count-up animation: ≤ 600ms, ease-out, no overshoot/slot-machine. It's a settle, not a spin.

---

## 6. Motion principles

- **Durations:** `--dur-1: 120ms` (hover/press), `--dur-2: 180ms` (panel in/out, tab), `--dur-3: 260ms` (route recolor wave, count-up settle). Nothing UI-related over ~300ms.
- **Easing:** standard ease-out `cubic-bezier(0.2, 0, 0, 1)` for enters; `cubic-bezier(0.4, 0, 1, 1)` for exits. Drop the showy `cubic-bezier(0.22,1,0.36,1)` overshoot on everything.
- **No infinite animations in the UI chrome.** Kill `anim-pulse`, `anim-flicker`, `shift-sweep`. The ONLY continuous motion is the map's particle simulation (that's the product working) and, optionally, a single quiet "computing" indicator during Autopilot iterations.
- The policy-apply **ripple** on the map is the one permitted piece of spectacle — keep it, but as a staggered opacity/color transition (260ms per ring), not a glow pulse.
- Respect `prefers-reduced-motion`: fall back to instant state changes.

---

## 7. Specific anti-patterns to DELETE from the current app

Direct edits against `frontend/src/index.css` and components:

1. **`.glass` glassmorphism** (`backdrop-filter: blur(18px) saturate(1.2)`, translucent `--panel`, inset highlight, `0 24px 60px` drama shadow) → replace with opaque `--surface-1` + 1px hairline + single subtle shadow (§4).
2. **`.glass-active` cyan glow ring** (`0 0 40px -8px var(--glow-cyan)` + colored border) → replace with clean 1px `--accent` border, no bloom.
3. **`.tick-frame` corner ticks** (`::before/::after` L-brackets) → **delete entirely.** Corner crosshairs are the #1 sci-fi HUD tell.
4. **`.scanlines` repeating-gradient overlay** → delete. No scanlines anywhere, including boot.
5. **`.hud-label` letter-spaced UPPERCASE mono caps** (`text-transform: uppercase; letter-spacing: 0.12em`, mono) → replace with a calm label: Inter 12px, weight 500, **sentence case**, `--text-3`, `letter-spacing: 0`.
6. **`@keyframes shift-pulse / shift-flicker / shift-sweep` + `.anim-pulse/.anim-flicker`** → delete all; remove usages.
7. **`--glow-cyan` and every `box-shadow` used as a glow** → delete the token; shadows only for elevation (§4).
8. **Blue-black `--base: #05070a`** → neutral near-black `--bg: #0A0B0D`.
9. **Neon mode colors** → swap to refined set (§2.4), update `schemas.py MODE_COLORS` and the legend/particles to match so they stay in sync.
10. **14px panel radius** → 8px (§3).
11. **Cyan `::selection`** → `--accent-weak`.
12. **"mission-control" framing in comments/README copy** → reframe as "civic transport-planning analytics." Language shapes design decisions downstream.
13. **Space Grotesk import** → Inter (§5.1); **JetBrains Mono** → Geist Mono / IBM Plex Mono (optional but recommended).
14. **Multiple simultaneous accent colors in chrome** (cyan borders + lime deltas + violet highlights) → one indigo accent for interaction; semantic colors only on data deltas.

---

## 8. Component-level direction (applying the above)

- **Floating HUD panels:** opaque `--surface-1`, 1px hairline, 8px radius, 16px padding, single soft shadow. Title in 18px/600 Inter, a thin `--hairline` divider under it, then content. No corner ticks, no glow-active state — active = `--accent` 1px border only.
- **Command bar (⌘K):** `--surface-2`, hairline, generous 12–16px padding, Inter 14px input. Parsed "policy card" below = a quiet table of key→value rows (mono values), not glowing chips. Each lever row shows its unit and a tiny source/estimate tag in `--text-3`.
- **Hero CO₂ readout:** 48–56px mono medium `--text-1`, unit beneath in 11px `--text-3`. Delta as `+/-` mono in `--positive`/`--negative`, with a small triangle glyph — no glow, no pulse. Count-up ≤600ms.
- **Mode-share bars:** flat stacked bars in the refined mode palette, 1px gap, `--text-3` labels + mono % values right-aligned. On policy apply, bars tween width over 260ms.
- **Calibration panel:** a real **table** — mode | census target | model | residual — mono numbers, residual colored `--positive`/`--negative`, right-aligned, tabular. This is the trust centerpiece; make it look like a statistics table, not a dashboard widget.
- **Equity panel:** horizontal diverging bars by income band around a 0 baseline; `--positive` right, `--negative` left; muted.
- **Evidence / Sources:** a plain list of cited rows with the dataset name, source link in `--accent-text`, and an "estimate" pill (`--surface-2`, `--text-3`) where applicable. Visible citations *are* the premium signal — lean into them.
- **Autopilot timeline:** nodes as small filled dots on a 1px `--hairline` rail; the current best highlighted with `--accent`; each node a compact mono stat line (CO₂, $, score). The only allowed "working" animation is one quiet dot on the active node.
- **Town Hall avatars:** flat geometric monograms on `--surface-2` tiles with a single mode-colored accent corner; no photos, no glow, no gradient.
- **Boot sequence:** keep a short (~2.5s) map fly-in, but strip scan-lines/coordinate-flicker theatrics. A clean black → fade in a small centered wordmark + one-line descriptor in `--text-3` → camera eases in → panels fade (not slide-bounce) in. Premium = restraint, even on the intro.

---

## 9. One-paragraph summary for the team

Make it flat, neutral, and quiet. Near-black neutral greys, paper-white Inter type, **one** indigo accent for everything interactive, and the five mode colors *muted* and reserved strictly for encoding transport mode. Delete every glass panel, corner tick, scanline, glow, infinite pulse, and uppercase letter-spaced mono label. Depth is a 2–3 step solid-grey elevation ladder with one subtle shadow — never blur. Numbers are tabular mono, aligned, with quiet count-ups and visible units/sources. The map and its simulation are the only things allowed to move continuously; everything else is still until the user acts. The product should feel like an instrument the Town of Oakville paid six figures for — trust comes from restraint, density, alignment, and citations, not from spectacle.

---

### Sources
- [Linear design system — designsystems.one](https://www.designsystems.one/design-systems/linear) · [DesignMD: Linear](https://designmd.cc/benchmarks/linear)
- [Stripe Design System — shadcn.io](https://www.shadcn.io/design/stripe)
- [Vercel DESIGN.md — GitHub (educlopez/design-bites)](https://github.com/educlopez/design-bites/blob/main/design-mds/vercel.com/DESIGN.md)
- [Palantir Blueprint DESIGN.md — GitHub (ndroussi/design-md-for-ai)](https://github.com/ndroussi/design-md-for-ai/blob/main/design-md/palantir/DESIGN.md)
- [Datawrapper — A detailed guide to colors in data vis style guides](https://www.datawrapper.de/blog/colors-for-data-vis-style-guides)
- [The New York Times color system](https://www.colorpalettegenerator.ai/brands/the-new-york-times)
- [GIJN — FT's John Burn-Murdoch on data-viz color discipline](https://gijn.org/stories/data-visualization-storytelling-tips-john-burn-murdoch/)
- [Eleken — UI/UX design for GIS & geospatial data products](https://www.eleken.co/industries/ui-ux-design-for-geospatial-data-products)
