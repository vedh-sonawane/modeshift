# MODESHIFT - Typography System (Research + Implementation)

Role: type system recommendation for the UI redesign. Goal: look like a **real, premium civic-planning product** a town would pay six figures for - not a vibe-coded neon dashboard and not a default Tailwind/shadcn template. Everything here is **free, OFL/Apache licensed, and self-hostable via `@fontsource`** (no CDN, demo runs offline, satisfies the data-ownership / no-external-dependency story).

Current state (to replace):
- `frontend/src/index.css:7-8` imports `@fontsource-variable/space-grotesk` + `@fontsource-variable/jetbrains-mono`
- `frontend/src/index.css:49-50` defines `--font-ui` / `--font-mono`
- `frontend/tailwind.config.ts:34-37` defines `fontFamily.sans` / `fontFamily.mono`

Why Space Grotesk reads as generic: it's one of the three most overused "startup grotesks" of the last five years (alongside Inter and Satoshi), it has quirky single-story shapes that signal "indie side-project," and it has no companion display or serif face so every size looks the same. A serious product uses a **three-role system** - a workhorse UI grotesk, a distinct display face for headlines/hero numbers, and a precise mono for data - so the interface has editorial hierarchy instead of one font scaled up and down.

---

## Decision summary

Two complete, production-ready pairings. **Recommend Option A** for this project.

| Role | Option A (recommended) | Option B |
|---|---|---|
| UI / body | Hanken Grotesk Variable | Schibsted Grotesk Variable |
| Display / hero | Fraunces Variable (opsz + SOFT + WONK) | Geist Variable (tight, heavy) |
| Data / mono | Geist Mono Variable | Commit Mono |

Both avoid Inter / Space Grotesk / Roboto / Satoshi. Both are fully variable where it matters, and both carry a genuine editorial/serious-product signal rather than a "sci-fi HUD" signal.

---

## Option A - "Civic Editorial" (RECOMMENDED)

**Hanken Grotesk** (UI) + **Fraunces** (display) + **Geist Mono** (data)

### Rationale
- **Hanken Grotesk** is a humanist neo-grotesk with slightly warm, open apertures and excellent legibility at 11-14px - exactly the register of a professional planning tool (think a modern government/analytics product, not a crypto landing page). It is far less seen than Inter/Space Grotesk, so it reads as a deliberate type choice, not a default. Variable weight 100-900 lets you get a crisp 500/600 for labels and a quiet 400 for body from one file.
- **Fraunces** is the differentiator and the thing that will make judges stop. It's an "old-style display" variable serif with an **optical-size (opsz) axis** - so the giant CO₂ hero number can be set at a high optical size where it gets confident, high-contrast, almost newspaper-masthead stroke modulation, while small serif captions stay sturdy. It carries the **SOFT** (softness) and **WONK** (wonky terminals) custom axes, which let you tune it from institutional-serious to characterful. A serif display face against a grotesk UI is the single most reliable way to make a product look editorial and expensive rather than "another dark dashboard." Use Fraunces for: the hero CO₂ number, the big delta number, section hero headings, Town Hall title, and the pitch/boot wordmark. Do **not** use it for body or labels.
- **Geist Mono** (Vercel) for all numerals and data labels: it's a precise, modern, low-contrast mono with a slashed zero and strong tabular alignment - reads as "instrumentation / real data" without the retro-terminal cliché of JetBrains Mono. It pairs cleanly with both Hanken and Fraunces.

This pairing says: *measured, data-driven, civic, editorial.* It is the strongest fit for "a town would pay for this."

### Install
```bash
npm i @fontsource-variable/hanken-grotesk @fontsource-variable/fraunces @fontsource-variable/geist-mono
```

### Imports (replace `frontend/src/index.css:7-8`)
```css
/* UI grotesk - weight axis only */
@import '@fontsource-variable/hanken-grotesk';
/* Display serif - FULL so SOFT + WONK + opsz axes are available */
@import '@fontsource-variable/fraunces/full.css';
/* Data mono - weight axis only */
@import '@fontsource-variable/geist-mono';
```
Notes:
- `@fontsource-variable/fraunces/full.css` is required to expose the `opsz`, `SOFT`, and `WONK` axes. The plain `@import '@fontsource-variable/fraunces'` (= `wght.css`) only ships weight and the hero look falls flat. If italic display is ever wanted, use `/full-italic.css` instead.
- Hanken Grotesk and Geist Mono only have a `wght` axis, so the bare import is correct and smallest.
- All three are **OFL-1.1** (free, commercial use, self-host allowed). Record in `data/SOURCES.md`: Hanken Grotesk (OFL-1.1), Fraunces by Undercase Type (OFL-1.1), Geist Mono by Vercel (OFL-1.1).

### CSS family stacks (replace `frontend/src/index.css:49-50`, add display var)
```css
--font-ui:      'Hanken Grotesk Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;
--font-display: 'Fraunces Variable', 'Hanken Grotesk Variable', Georgia, serif;
--font-mono:    'Geist Mono Variable', ui-monospace, 'SF Mono', 'Cascadia Mono', monospace;
```

### Tailwind (replace `frontend/tailwind.config.ts:34-37`)
```ts
fontFamily: {
  sans:    ['"Hanken Grotesk Variable"', 'system-ui', 'sans-serif'],
  display: ['"Fraunces Variable"', '"Hanken Grotesk Variable"', 'Georgia', 'serif'],
  mono:    ['"Geist Mono Variable"', 'ui-monospace', 'monospace'],
},
```

### The Fraunces hero recipe (this is the money setting)
Fraunces defaults to `opsz 144 / wght 900 / SOFT 0 / WONK 0`. For the big CO₂ counter you want high optical size, a firm weight, a little softness, no wonk:
```css
.hero-number {
  font-family: var(--font-display);
  font-weight: 560;                 /* not 900 - too heavy at huge sizes */
  font-variation-settings: 'opsz' 144, 'SOFT' 24, 'WONK' 0;
  font-variant-numeric: tabular-nums lining-nums;
  letter-spacing: -0.02em;
  line-height: 0.9;
}
/* small serif caption (e.g. a pull-quote in Town Hall) wants LOW opsz so it stays sturdy */
.serif-caption {
  font-family: var(--font-display);
  font-weight: 460;
  font-variation-settings: 'opsz' 20, 'SOFT' 0, 'WONK' 0;
}
```
`opsz` (9-144) and `wght` (100-900) are registered axes; `SOFT` (0-100) and `WONK` (0/1) are custom axes, which is why they must go through `font-variation-settings`, not shorthand properties.

---

## Option B - "Precision Grotesk" (fallback / safer, no serif)

**Schibsted Grotesk** (UI) + **Geist** (display) + **Commit Mono** (data)

### Rationale
If a serif ever feels too editorial for the "mission-control" half of the brief, this is an all-grotesk system that still escapes the generic trap.
- **Schibsted Grotesk** (commissioned by Schibsted, the Nordic media group) is a confident, slightly condensed news-media grotesk with a strong, serious tone and tight spacing - it signals "institutional product," reads great as both UI and small headings, and is uncommon in hackathon land. Variable, 6 weights (400-900). Pulls double duty as UI + mid headings.
- **Geist** (Vercel's sans) as the **display/hero** face set very tight and heavy (700-800, `letter-spacing: -0.03em`): clean, engineered, "built by a serious infra company" energy for the hero CO₂ number and wordmark. Using one grotesk for UI and a different, heavier grotesk for display gives contrast without a serif.
- **Commit Mono** for data: a neutral, intentionally "boring," highly legible programming mono with a slashed zero - reads as precise instrumentation. Note it is **not variable** (static weights), so import the specific weights you use.

This pairing says: *engineered, precise, infrastructural.* Slightly safer and more conventional than A, but still premium and non-generic.

### Install
```bash
npm i @fontsource-variable/schibsted-grotesk @fontsource-variable/geist @fontsource/commit-mono
```

### Imports
```css
@import '@fontsource-variable/schibsted-grotesk';
@import '@fontsource-variable/geist';
@import '@fontsource/commit-mono/400.css';
@import '@fontsource/commit-mono/500.css';
@import '@fontsource/commit-mono/700.css';
```
Licenses: Schibsted Grotesk OFL-1.1, Geist OFL-1.1, Commit Mono OFL-1.1.

### Stacks
```css
--font-ui:      'Schibsted Grotesk Variable', system-ui, sans-serif;
--font-display: 'Geist Variable', 'Schibsted Grotesk Variable', sans-serif;
--font-mono:    'Commit Mono', ui-monospace, monospace;
```

---

## Fonts explicitly rejected (and why)
- **Inter / Space Grotesk / Roboto / Satoshi / Manrope** - overused defaults; they are the look the founder is reacting against.
- **Instrument Serif** - beautiful but **static-only** on Fontsource (`@fontsource/instrument-serif`, single 400 weight + italic, no variable/opsz axis). Too fragile for a UI that needs multiple display weights; it only works as a one-note pull-quote. Fraunces does everything Instrument Serif does plus variable weight and optical size - prefer Fraunces.
- **Mona Sans / Hubot Sans** (GitHub) - good fonts, but **not published as `@fontsource`/`@fontsource-variable` packages** (confirmed via npm search). They'd need manual self-hosting (download woff2 + hand-write `@font-face`), which is extra work against the deadline. Skip for the hackathon; revisit only if a client wants GitHub's house style.
- **JetBrains Mono** (current) - fine but reads as "developer tool / code editor," not "civic data instrument." Geist Mono / Commit Mono move it toward "instrumentation."

---

## Modular type scale (use for BOTH options)

Base body = 14px. Ratio ≈ 1.25 (major third) for display steps, tighter custom steps for UI. All numeric/data uses `--font-mono` with `tabular-nums`. All display uses `--font-display`.

| Token | Role | Family | size / line-height | weight | letter-spacing | numerics |
|---|---|---|---|---|---|---|
| `display-hero` | the CO₂ counter | display | 84px / 0.9 | 560 (Fraunces) / 760 (Geist) | -0.02em | tabular, lining |
| `display-1` | section hero / Town Hall title | display | 40px / 1.0 | 520 / 700 | -0.02em | tabular |
| `display-2` | large delta number | display | 28px / 1.05 | 540 / 700 | -0.015em | tabular |
| `h1` | panel title | ui | 20px / 1.2 | 600 | -0.015em | - |
| `h2` | subsection | ui | 16px / 1.25 | 600 | -0.01em | - |
| `h3` | card title | ui | 14px / 1.3 | 600 | -0.005em | - |
| `body` | default text | ui | 14px / 1.5 | 400 | 0 | - |
| `body-sm` | secondary text | ui | 13px / 1.45 | 400 | 0 | - |
| `label` | HUD section label (SMALL CAPS feel) | ui | 11px / 1.0 | 600 | 0.14em, `text-transform: uppercase` | - |
| `micro` | tick / axis / footnote | mono | 10px / 1.0 | 500 | 0.04em | tabular |
| `data-lg` | big inline metric | mono | 24px / 1.0 | 500 | 0 | tabular, slashed zero |
| `data` | default metric / table cell | mono | 13px / 1.3 | 500 | 0 | tabular, slashed zero |
| `data-sm` | dense table / legend value | mono | 11px / 1.2 | 500 | 0.01em | tabular, slashed zero |

Letter-spacing rule of thumb: the bigger the display size, the tighter (negative) the tracking; the smaller the label, the wider (positive) the tracking. This two-direction tracking is a large part of what separates "designed" from "default."

### Tailwind `fontSize` additions (extend existing `theme.extend.fontSize`)
```ts
fontSize: {
  label:        ['11px', { lineHeight: '1',    letterSpacing: '0.14em' }], // replaces current 0.12em
  micro:        ['10px', { lineHeight: '1',    letterSpacing: '0.04em' }],
  'display-hero': ['84px', { lineHeight: '0.9',  letterSpacing: '-0.02em' }],
  'display-1':  ['40px', { lineHeight: '1.0',  letterSpacing: '-0.02em' }],
  'display-2':  ['28px', { lineHeight: '1.05', letterSpacing: '-0.015em' }],
  'data-lg':    ['24px', { lineHeight: '1',    letterSpacing: '0' }],
},
```

---

## Numerals - the single highest-leverage detail

Judges read the CO₂ counter rolling; misaligned digits instantly look amateur. Enforce globally on every number:

```css
/* already partially present at index.css:82-88 - strengthen it */
.num, tt, [data-numeric], .font-mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums slashed-zero lining-nums;
  font-feature-settings: 'tnum' 1, 'zero' 1, 'ss01' 1; /* ss01 = slashed zero on Geist Mono */
  letter-spacing: 0;
}
```
- **`tabular-nums` is mandatory** for any animated/rolling counter and any column of numbers - fixed-width digits prevent width jitter as values change.
- **`slashed-zero`** (Geist Mono `ss01`, Commit Mono built-in): disambiguates 0 vs O, signals "engineering-grade data."
- **`lining-nums`**: Fraunces can default to old-style (hanging) figures, which look wrong in a data counter - force lining figures on the hero number specifically (see `.hero-number` recipe above).
- Keep the body grotesk at **proportional** figures in prose, but any standalone metric switches to the mono token.

---

## Implementation order (fast, deadline-safe)
1. `npm i` the three Option-A packages.
2. Swap the two `@import`s in `frontend/src/index.css:7-8` for the three Option-A imports (Fraunces via `/full.css`).
3. Update `--font-ui` / `--font-mono` and **add** `--font-display` at `frontend/src/index.css:49-50`.
4. Update `fontFamily` in `frontend/tailwind.config.ts:34-37` (add `display`) and the `fontSize` tokens.
5. Point the hero CO₂ (`frontend/src/components/HeroCO2.tsx:37`) and the big delta at `var(--font-display)` with the `.hero-number` variation settings; keep all other numbers on `--font-mono`.
6. Strengthen the global numeric rule (slashed-zero + lining-nums).
7. Record all three fonts + OFL-1.1 licenses in `data/SOURCES.md`.

---

## Sources
- [@fontsource-variable/hanken-grotesk - npm](https://www.npmjs.com/package/@fontsource-variable/hanken-grotesk)
- [Hanken Grotesk - Fontsource (OFL-1.1, variable 100-900)](https://fontsource.org/fonts/hanken-grotesk)
- [@fontsource-variable/fraunces - npm](https://www.npmjs.com/package/@fontsource-variable/fraunces)
- [Fraunces - Fontsource install (opsz/wght/SOFT/WONK)](https://fontsource.org/fonts/fraunces/install)
- [Fraunces - Undercase Type (GitHub, axes reference)](https://github.com/undercasetype/Fraunces)
- [@fontsource-variable/geist-mono - npm](https://www.npmjs.com/package/@fontsource-variable/geist-mono)
- [@fontsource-variable/geist - npm (OFL-1.1, wght 100-900)](https://www.npmjs.com/package/@fontsource-variable/geist)
- [@fontsource-variable/schibsted-grotesk - npm (OFL-1.1)](https://www.npmjs.com/package/@fontsource-variable/schibsted-grotesk)
- [@fontsource/commit-mono - npm (OFL-1.1, static)](https://www.npmjs.com/package/@fontsource/commit-mono)
- [@fontsource/instrument-serif - npm (OFL-1.1, static only)](https://www.npmjs.com/package/@fontsource/instrument-serif)
