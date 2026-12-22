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
Both are self-hosted from Google's own files (`src/app/_fonts/`, made by `scripts/subset-fonts.py`):
pages preload only Mona Sans' Basic Latin and punctuation, and the wordmark's eight letters of Sora.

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
- **Reveal**: headline lines start 0.32 em low and settle into their mask in 450 ms (60 ms stagger);
  `.rise`/`.up` blocks move up 32 px in 600 ms after 60 ms. Both stay visible from the first frame
  (no opacity fade), since they sit above the fold and the headline is the LCP. CSS only.
- **Flow**: packets travel the pipes (2.8 s, linear). A Pause control is always shown; packets stop
  off-screen and are off under `prefers-reduced-motion` (WCAG 2.2.2).
- **Respond**: hover lifts 4 px in 160–240 ms; focus is a 3 px indigo ring, offset 3 px.

## Technology visuals

Real logos come from Simple Icons (CC0; used nominatively to name the technology). Brands Simple
Icons no longer carries (AWS, LinkedIn, OpenAI, Slack, Adobe, Canva, bKash, Salesforce, Klaviyo,
Twilio, Playwright, CapCut) render as name-only chips, never as a redrawn logo.

- **Registry**: `src/modules/tech/registry.ts` (key, name, kind, aliases, Simple Icons slug). After
  changing it run `npx tsx scripts/gen-tech-icons.ts`: it writes one hashed sprite per logo to
  `public/tech/<icon>.<hash>.svg` (cached for a year) and the map in `icon-files.ts`. Pages draw a
  logo with `<use href="/tech/….svg#i">`, so each logo is fetched once and never repeated in the
  HTML; it fills with the surrounding colour, so it follows light and dark.
- **Stack field**: `stackField(key, label, { max })` (`src/modules/tech/fields.ts`) is a CMS list
  that picks from the registry, stored as `[{ tech }]`; `stackKeys()` reads it. Used by the hero
  layers, the process step drawings, careers "Tools you'll use" and the 0019 stack on projects and
  services (free text still works: unknown names show as a name-only chip).
- **Iso kit**: `src/components/tech/iso.ts` builds the drawings from strings (`plate`, `box`,
  `cyl`, `tile`, `logo`, `flat`). Every fill is a class bound to a theme token
  (`iso.module.css`), so a drawing restyles by overriding the tokens on a wrapper (the dark CTA
  panel does this with `.ctad`). Repeated backdrops are SVG patterns, never one element per dot.

## Components

| Piece | Where | What it shows |
| --- | --- | --- |
| `ExplodedStack` | Home hero | Channels → Apps → API → Services → Data, each plate with its chosen logos |
| `HeroArt` | Services, Contact, Careers, /payment heroes (`.htop.has-art` + `.hart`) | Page drawings: `build` (three rising plates), `brief` (a form piped to a chat), `team` (desks joined to a hub), `payment` (invoice, card, coins). Picked per page in the hero's **Drawing** field (`heroArtFields` in `sections/hero-art.defs.ts`); /payment reads the `payment.art` text, a show or hide choice |
| `StackStrip` | Practice cards, case studies, practice pages, careers | Logo and name chips |
| `ProcessSteps` + `ProcessStation` | Home, Services, practice pages | Four numbered plates joined by a pipe; each step's drawing and logos are CMS fields ("Step drawings") |
| `PracticeCard` | Home (small), Services (large) | Practice glyph, name, line, tools |
| `WorkCard` | Home, Work | Screenshot on a dotted plate, tags (a project with no client adds the quiet `.tag.tq` "Studio build" tag), "Built with" strip |
| `CtaPanel` + `HandoffDrawing` | Closing panel on most pages, Team | Dark dotted panel, the hand-off drawing from 1001 px up |
| `MissingPlateDrawing`, `ParcelsDrawing` | 404, closed shop | Small drawings beside the copy (`.art` / `.artd`) |

All copy comes from the CMS sections or Admin → Texts (`src/modules/site/strings.ts`); the
components never hold words of their own.

## Checks

`tests/e2e/layout.spec.ts` loads the key pages at 360, 390, 768, 1024, 1440 and 1920 px, light and
dark, with reduced motion, and fails on sideways scroll, anything sticking out of the page, a
clipped heading or a squashed drawing. It attaches screenshots at 390 and 1440 px. Axe (serious and
critical) runs in light and dark in `tests/e2e/pages.spec.ts`.
