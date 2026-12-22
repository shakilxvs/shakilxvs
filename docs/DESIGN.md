# Design system: "Exploded view"

The site draws software the way engineers draw machines: an exploded axonometric view. Channels, apps,
the API, services and data are flat plates pulled apart along one axis, with labelled leader lines,
real product logos lying on the plates, and indigo pipes that carry small amber packets between layers.
Everything else on the page stays quiet so that one drawing can carry the brand.

Direction board (private artifact): https://claude.ai/artifact/WVh6AMGm2KuDbTg8rDLvop

## Colour

Tokens live in `src/app/globals.css` (`:root`, `[data-theme="dark"]` and the no-JS OS-dark fallback).
The theme editor (`src/modules/site/theme.ts`) can override the first fourteen; its defaults must
match the CSS exactly.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F5F4FB` paper | `#0E0C26` night | page |
| `--bg2` / `--tint` | `#ECE9FA` mist | `#15123A` / `#1F1B47` | alternate bands, wells |
| `--surface` / `--plate` | `#FFFFFF` | `#1A1640` | cards, plate tops |
| `--ink` | `#17133D` | `#EFEDFF` | text |
| `--ink2` | `#55507A` graphite | `#ABA6D3` | secondary text (6.7:1 on paper) |
| `--line` | `#D9D5EE` | `#352F6C` | rules, borders |
| `--accent` | `#4F3FD8` indigo | `#9D90F2` | links, primary button, pipes |
| `--plate-l` / `--plate-r` / `--plate-side` | `#C9C1FF` / `#A99DF6` / `#8E80EE` | `#3B3486` / `#2C2666` / `#231E55` | iso plate faces |
| `--signal` | `#FFB020` | `#FFB020` | packets and live dots only, never text |
| `--grid` | `#D6D1EE` | `#2A2560` | dot grid behind drawings |

A theme saved before the redesign holds the old defaults in every field. `resolveTheme()` reads a
value equal to its old default as unset, so those rows take the new look; anything an admin really
changed still wins.

## Type

One family, Mona Sans (variable: weight 200–900, width 75–125), loaded with `next/font`. Width is
set with `font-stretch`. Sora stays only for the "shakilxvs" wordmark (`font-brand`), so the logo
does not change. Inter and the other editor fonts load only when a theme picks them.

| Class | Size / leading | Width | Weight | Tracking |
|---|---|---|---|---|
| `.h1` | 42–92 px / 0.96 | 118% | 760 | −0.035em |
| `.h2` | 32–60 px / 1.02 | 116% | 740 | −0.03em |
| `.h3` | 22–30 px / 1.12 | 110% | 700 | −0.02em |
| `.lead` | 18–21 px / 1.5 | 100% | 440 | |
| body | 17 px / 1.6 | 100% | 420 | |
| `.lbl` | 13 px / 1.3 | 85% | 600 | |

Sentence case everywhere; no all-caps eyebrows, no monospace labels.

## Grid and shape

- 12 columns, 24 px gutters, content 1296 px wide at most. `.w` sets the page margin with `--gut`
  (20 px on a phone, 72 px from 1440 px up).
- Sections: `.sec`, 72 px padding on a phone to 120 px on desktop.
- Radius by rank: 6 px tiles and tags, `--r1` 10 px buttons and fields, `--r2` 16 px cards,
  `--r3` 20 px panels, `--r4` 28 px hero frames. No pill buttons.

## Motion

- **Assemble**: the hero drawing collapses, then explodes into place once on load (1.2 s,
  `cubic-bezier(.2,.8,.1,1)`).
- **Flow**: packets travel the pipes (2.8 s, linear). A Pause control is always shown; packets stop
  off-screen and are off under `prefers-reduced-motion` (WCAG 2.2.2).
- **Respond**: hover lifts 4 px in 160–240 ms; focus is a 3 px indigo ring, offset 3 px.

## Technology visuals

Real logos come from Simple Icons (CC0; used nominatively to name the technology). Brands Simple
Icons no longer carries (AWS, LinkedIn, OpenAI, Slack, Adobe, Canva, bKash, Salesforce, Klaviyo,
Twilio, Playwright, CapCut) render as name-only chips, never as a redrawn logo.
