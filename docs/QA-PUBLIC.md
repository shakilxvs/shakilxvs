# Public site QA

Master QA of every public route on `next`, run locally on PGlite with seed data and a production-like build (`PLACEHOLDERS=off`, `CONTENT_SOURCE=db`, email sink, assistant in fallback mode).

**Coverage**
- **Routes:** home, services (index and all 6), work (index and all 21 case studies), about, team and profile, careers, insights and posts, log and entries, contact, privacy, terms, the shop (open: grid, product, drop, cart, COD checkout, orders), `/pay` and `/pay/[ref]`, `/subscribe/confirm`, `/unsubscribe`, a custom page built from all 12 library blocks, 404, and legacy 301s.
- **Screenshots:** 375, 768, 1280 and 1600 px, light and dark, saved to `docs/screens/qa-public/` in the parent folder. Detail routes were shot at 375 and 1280.

**What was checked**
- **Responsiveness and visuals:** overflow, clipping and overlap.
- **Text:** typos and brand casing.
- **UX:** validation, empty, error and success states, and keyboard use.
- **Functionality:** every internal link, and every form (contact brief, newsletter, apply, pay proof, assistant lead capture).
- **CMS:** editing a page and publishing it, plus theme colour and font changes (`cms.admin.spec`). The accent was also changed and scanned for on 20 routes to catch hard-coded colours.
- **Quality:** axe (WCAG 2.x A/AA plus best practice) on every page at 375 and 1280; console and hydration errors; SEO meta, Open Graph and JSON-LD; sitemap and robots; throttled mobile LCP.

## Issues

| # | Issue | Severity | Fix | Status |
|---|---|---|---|---|
| 1 | `/team/shakil` scrolled sideways on phones (page 547 px wide at 375): the two-column "Selected work" grid could not shrink | High | Uses the shared phone swipe row (`wg sw`) | Fixed |
| 2 | `/pay/[ref]` scrolled sideways at 375 (411 px): form and detail rows would not shrink below their content | High | `minmax(0,1fr)` columns, `min-width:0` on form children, long values wrap | Fixed |
| 3 | Newsletter wiped the email and consent box after any error, so a retry failed with "Add a valid email address" | High | Shared `keepFieldsSubmit` (submit via `startTransition`, no React form reset); also used by the application form and the pay unlock form | Fixed |
| 4 | Job application form wiped every field after a validation error | High | Same as #3 | Fixed |
| 5 | Only home and pages with their own image had `og:image`; services, work, about, team, careers, insights, log, contact, legal, shop, pay and custom pages shared with no image | High | New static `/og.png` site card; `pageMetadata` defaults to it; route `opengraph-image` files still win | Fixed |
| 6 | `/pay/[ref]` payment details `<dl>` wrapped `dt`/`dd` in an extra element (axe serious: definition-list, dlitem) | Medium | Valid `div > dt + dd` structure, layout moved to `dd` | Fixed |
| 7 | Links inside text on privacy, terms, apply and `/pay` were told apart by colour only (axe serious: link-in-text-block) | Medium | Unclassed links inside `main` paragraphs and list items are underlined | Fixed |
| 8 | Shop header brand and cart link had `aria-label`s that did not include their visible text (axe serious: label-content-name-mismatch) | Medium | Visible text plus `sr-only` suffixes; names still read "shakilxvs shop, home" and "Cart, 1 item" | Fixed |
| 9 | Green status pill on the websites and platforms mock was 4.4:1 (axe serious: color-contrast) | Medium | `.p-ok` and `.p-w` tinted from `--ok` and `--warn` over `--surface` | Fixed |
| 10 | Hard-coded colours did not follow the theme: newsletter error, log tags, assistant badge, contact error box, status pills | Medium | Replaced with `color-mix` on theme tokens | Fixed |
| 11 | Library blocks left at their defaults showed orphan headings over blank space ("Questions", "What clients say", "Heading" beside an empty image column) | Medium | Gallery, FAQ, stats and testimonials render nothing until they have items; image and text renders nothing until it has an image, body or button, and goes single-column with no image | Fixed |
| 12 | Custom pages shipped with no meta description | Medium | Falls back to the page summary, then the site description | Fixed |
| 13 | Facebook link in `SITE` (footer and JSON-LD `sameAs`) pointed to `facebook.com/shakilxvso` | Medium | Now `facebook.com/shakilxvs`, matching the brand handle and the live site's footer. **Judgement call:** confirm the handle | Fixed |
| 14 | e2e "no sideways scroll" check could not fail on phones: overflow widens `innerWidth`, the value it compared against | Medium | Compares with `min(innerWidth, screen.width)`; this is how #1 slipped through | Fixed |
| 15 | Unknown slug 404 page was titled with the slug ("this-page-does-not-exist · shakilxvs") | Low | "Page not found", `noindex` | Fixed |
| 16 | Every page logged two console warnings: `browsing-topics` and `interest-cohort` are unrecognised Permissions-Policy features | Low | Dropped the two retired features | Fixed |
| 17 | Assistant lead form and pay proof form logged a "400 Bad Request" console error on every incomplete submit | Low | Field errors are answered with 200 and `ok/status: error`; malformed requests still 400 | Fixed |
| 18 | Footer: two-line links ("Product Engineering", "Websites & Platforms") ran into the next link on phones | Low | Vertical padding and tighter leading on footer links | Fixed |
| 20 | Theme and site settings editors sometimes lost their "Theme saved" / "Back to the default." message: the action's refreshed page remounted the editor (new key) before the result was stored | Medium | Editors reset their edits in place on a new revision instead of remounting | Fixed |
| 21 | "Client login" in the footer and on the contact page led to a portal no client can enter yet | Medium | Shown only once an account with the client role exists (`getClientPortalOpen`, people tag) | Fixed |
| 19 | "Preloaded but not used" CSS warnings on a few pages (home, privacy) | Low | Next's CSS chunking; no visible effect | Open (framework) |

## Accepted or for the owner

- **Payment details:** `/pay/[ref]` shows sample bank, Wise and Payoneer details ("[Account name]", "[fee policy]"), labelled "Sample details". Real details must be entered in Admin → Payments before invoices go out.
- **Content gaps (runbook "Owner content gaps"):** testimonials, results, the contact reply window and real shop products. With placeholders off, the sections hide cleanly; sample jobs and products return 404 by design.
- **Assistant launcher:** the floating "Ask shakilxvs" launcher sits over page content near the bottom edge at 375. This is intended for a floating launcher, and it closes with Escape and returns focus.
- **Local cache artefact:** after a local `next build` without `CONTENT_SOURCE=db`, the shop switch reads the seed value (closed) until it is toggled. Production builds read the database, so this does not affect them.

## Verified clean

- Every route returns 200, apart from intentional 404s, with exactly one `h1`.
- No broken images, missing `alt`, brand-casing errors, lorem or `NaN`/`undefined` text, and no hydration warnings.
- All internal links resolve; `/portal` and `/hub` redirect to sign-in.
- Legacy 301s are correct for `/projects`, `/blog`, `/reviews`, `/apps` and `/files`, including their subpaths.
- JSON-LD parses on every page; the sitemap leaves out noindex samples; `robots.txt` is fine.
- Contact brief, newsletter, assistant lead capture and pay proof show clear validation and success states with references. The assistant closes with Escape and returns focus; the skip link comes first and focus rings are visible.
- Changing the theme accent repainted all 20 scanned routes, with no element left on the old colour.
- Throttled mobile LCP (4× CPU, 150 ms RTT, 1.6 Mbps; median of 3):
  - home 0.74 s
  - services 0.73 s
  - service 0.73 s
  - work 1.06 s
  - case study 0.75 s
  - about 0.70 s
  - contact 0.70 s
  - insights 1.52 s
  - shop 0.68 s
  - All are under 1.8 s.

## Regression tests added

- **`pages.spec`:**
  - The sideways-scroll check now works on phones.
  - Every route has an `og:image`.
  - `/og.png` serves a PNG.
  - The 404 page is titled "Page not found".
  - The newsletter keeps the email after a consent error.
- **`seo.test`:** default and explicit social images in `pageMetadata`.
- **`blocks-empty.test`:** empty library blocks render nothing, and filled ones still render.
- **`payments-admin.test`:** proof field errors are answered with 200.
