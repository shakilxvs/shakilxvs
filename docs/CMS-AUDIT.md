# CMS audit: hard-coded public content (Phase 5c)

Audit of every hard-coded public-facing string, email footer/brand text and theme token, as of the `phase5c` worktree. Read-only: no source file was changed. Line numbers point at the line where the string (or the JSX/prop that holds it) starts.

## Summary

756 rows in all. A row is one string, token, or tight group of sibling strings.

| CMS target | Rows | What it covers |
|---|---|---|
| `strings: <key>` (microcopy) | 441 | Form labels, buttons, validation and success messages, empty states, aria labels, shop and pay UI, email footer notes |
| `page section props` | 147 | Page heroes, section heads, body copy, CTAs, page SEO, legal text, process/FAQ/hiring steps (code constants today) |
| `theme token` | 61 | 29 colour tokens (light + dark), radius, shadows, fonts, email palette, hard-coded hex in OG, manifest and CSS modules |
| `code (not editable)` | 58 | Illustrative UI mocks, placeholder and draft markers, brand wordmark, JSON-LD, Tailwind aliases, motion tokens |
| `entity data` | 14 | Practices, projects, jobs, departments, disciplines, payment methods, application questions, founder |
| `global: contact` | 12 | Email, location, socials, tagline, description, contact-page routes |
| `global: footer` | 12 | Footer columns, tagline, legal line, social line, email footer brand line |
| `global: errors` | 9 | 404 page, shop not-found titles, missing 500 page |
| `global: nav` | 2 | Header links and the "Start a project" CTA |
| `global: announcement` | 0 | No announcement bar exists in the public UI yet |

Main gaps: there is no `error.tsx`/`global-error.tsx`, and the contact email is hard-coded in the footer and read from `SITE.email` in about a dozen places instead of `site_settings.contactEmail`. Service process/FAQ/advisory, hiring steps, disciplines and departments are code constants that never read the DB. Section 8 has the full list.

## Status after Phase 5c (what is editable now)

Since the site editor (`/admin/editor`), all of the below is edited in one place with a live preview: Pages, Site, Texts and Theme are its panels, and the old addresses redirect there.

| Area | Where to edit | Notes |
|---|---|---|
| Every public page's copy and section order | Admin → Pages | Home, services, work, about, team, careers, insights, log, contact, privacy, terms and shop are built from sections. Seeded with today's copy. You can drag to reorder, show or hide, duplicate, add from the library, preview the draft, publish, and restore a revision (the last 20 are kept). |
| Custom pages | Admin → Pages → New page | Library blocks: rich text, image and text, gallery, CTA, FAQ, stats, logos, testimonials, embed, spacer, hero. Embeds are limited to YouTube (no-cookie), Vimeo, Loom, Google Maps and Figma. The public CSP allows exactly these hosts. |
| Page SEO | Each page's "Search and sharing" card | Title, description, share image and noindex. |
| Entity SEO | Services, Work, Insights, Careers and Shop product editors | The same four fields. A noindex entity is left out of the sitemap. |
| Header menu (with dropdowns), header button | Admin → Site → Header menu | Rules are enforced on save: Careers stays out of the header and must stay in the footer. The shop link is never in the header. |
| Footer columns, tagline, newsletter switch, copyright, legal links, handle line | Admin → Site → Footer | The shop link shows only while the shop is on. The email comes from Settings → Contact email. |
| Contact details (city, country, phone, address) | Admin → Site → Contact details | |
| Announcement bar | Admin → Site → Announcement bar | Off by default. |
| 404 and 500 copy | Admin → Site → Error pages | Adds `(site)/error.tsx` and `(site)/not-found.tsx`. A 404 under a public route no longer shows the header twice. |
| Microcopy (about 60 keys) | Admin → Texts (searchable) | Covers the header, theme switch, skip link, newsletter, the project brief form, subscribe and unsubscribe messages, and card labels. |
| Theme | Admin → Theme | Light and dark palettes (14 tokens each), accent, a curated font list (8 next/font families, not preloaded), heading scale and radius. Shows a live preview and a WCAG AA contrast check, and can reset to default. The CSS variables are written only where a value differs, so an untouched theme adds no bytes. |
| Logos and testimonials (Phase 11) | Admin → Logos, Admin → Testimonials, plus a page's sections | The “Logo strip” section shows its own logos when it has some. Otherwise it shows the shared “Worked with” marks from Admin → Logos, under the page's heading or else the Settings heading. The “Testimonial” section with no quote shows the featured published testimonial. Where each appears is set per page. |
| Assistant widget text | Admin → Assistant | Launcher label, greeting, tone and accent (Phase 10). |

Gaps still open (all from the rows below):
- **Detail-page templates** (service, project, post, job, person, log entry) are still driven by entity data plus code copy. Only their SEO is editable.
- **Shop UI microcopy** (cart, checkout, order tracking), **pay pages**, **apply form**, **form guard messages** (rate limit, Turnstile) and the brief form's review-summary labels are still hard-coded. They need more `strings` keys.
- **`SITE.email` and `SITE.location`** are still read directly in about a dozen places, including JSON-LD, legal text defaults and the contact section's location line. The footer now uses Settings → Contact email.
- **Email templates and OG images** keep their own colours and text. They are not part of the theme.
- **Social links** stay in Settings (unchanged).

## How to read this

- Each table row is one item (or one tight group of sibling items on consecutive lines, e.g. a list of nav labels). `file:line` paths are from the repo root.
- **Kind**: `heading`, `body`, `button` (buttons and CTA links), `link`, `label` (form labels, legends, filter labels, dt terms, badges), `placeholder`, `aria`, `alt`, `empty` (empty states), `error` (validation and failure messages), `success`, `status` (state lines, pending labels), `meta` (title/description/OG/manifest), `fact`, `option` (select/choice values), `mock` (text inside illustrative UI mocks), `token`.
- **Target** column uses these short codes:
  - `section` = `page section props` (page builder content, incl. page SEO title/description in `pages.seo`)
  - `global:nav` / `global:footer` / `global:contact` / `global:announcement` / `global:errors` = `site_settings` globals
  - `strings:<key>` = microcopy key/value (`site_strings`), with a suggested dotted key
  - `theme` = theme token
  - `entity` = already (or naturally) DB content: services, projects, posts, log, people, jobs, shop, payment methods, application forms
  - `code` = not editable, with the reason in the area note or after a dash
- `{x}` marks an interpolated value. `[...]` strings are owner placeholders shown only while `showPlaceholders` is on.
- Out of scope (not public marketing routes): `src/app/(auth)/**`, `src/app/hub/**`, `src/app/portal/**`, `src/app/account/**`, `src/app/admin/**`, `src/components/{admin,app,auth,work}/**`.
- There is no `error.tsx` or `global-error.tsx` anywhere in `src/app` (see Errors).

---

## 1. Global chrome

### 1.1 Site facts, root metadata, manifest, SEO helpers

CMS target: site facts → `global:contact` (email, location, socials already partly in `site_settings`); root SEO → `site_settings.seoTitle/seoDescription`; brand name/handle → `code (brand identity, used in JSON-LD, OG, emails)`.

| file:line | kind | string | target |
|---|---|---|---|
| src/lib/site.ts:6 | fact | shakilxvs (SITE.name) | code — brand name, used everywhere incl. JSON-LD/OG/emails |
| src/lib/site.ts:7 | fact | @shakilxvs (SITE.handle, Twitter creator) | code — brand handle |
| src/lib/site.ts:8 | fact | A product and technology studio. (tagline) | global:contact |
| src/lib/site.ts:9 | fact | shakilxvs is a product and technology studio. We design, build and grow software, commerce… | global:contact |
| src/lib/site.ts:11 | fact | hey@shakilxvs.com | global:contact |
| src/lib/site.ts:12 | fact | Dhaka · Bangladesh · BD · UTC+6 (location) | global:contact |
| src/lib/site.ts:13-17 | fact | Founder: Shakil Ahmed, handle shakil, role Founder | entity |
| src/lib/site.ts:19-25 | fact | Socials: GitHub, Instagram, LinkedIn, X, Facebook (+ URLs) | global:contact |
| src/app/layout.tsx:12 | meta | title default "shakilxvs", template "%s · shakilxvs" | code — title template; default could read seoTitle |
| src/app/layout.tsx:13 | meta | shakilxvs is a product and technology studio. Founded by Shakil Ahmed. | global:contact |
| src/app/layout.tsx:14 | meta | applicationName: shakilxvs | code — brand name |
| src/app/layout.tsx:20-21 | token | themeColor #FAF8FF (light) / #0F0D20 (dark) | theme |
| src/app/manifest.ts:5-6 | meta | name / short_name: shakilxvs | code — brand name |
| src/app/manifest.ts:7 | meta | A product and technology studio. | global:contact |
| src/app/manifest.ts:10-11 | token | background_color #FAF8FF, theme_color #14112B | theme |
| src/lib/seo/metadata.ts:29-30 | meta | siteName = SITE.name, locale "en" | code — derived |
| src/lib/seo/jsonld.ts:59 | meta | areaServed: Worldwide (Service) | code — structured data |
| src/lib/seo/jsonld.ts:102 | meta | JobPosting applicantLocation: Worldwide, TELECOMMUTE | code — structured data |
| src/lib/seo/og.tsx:50 | body | shakilxvs (OG wordmark) | code — brand name |
| src/app/llms.txt/route.ts:25 | body | [shakilxvs shop]: our own goods, released in Drops. Cash on delivery in Bangladesh. | strings:llms.shop.line |
| src/app/llms.txt/route.ts:35 | body | Based in {city}, {country} ({tz}), working with clients worldwide… | strings:llms.based |
| src/app/llms.txt/route.ts:24,37,40,43,46,53 | heading | ## Shop / ## Services / ## Work / ## Insights / ## Studio / ## Optional | code — llms.txt format headings |
| src/app/llms.txt/route.ts:47 | body | About: who we are and how we work | strings:llms.studio.about |
| src/app/llms.txt/route.ts:48 | body | Team: the people behind {name} | strings:llms.studio.team |
| src/app/llms.txt/route.ts:49 | body | Careers: open roles and general applications | strings:llms.studio.careers |
| src/app/llms.txt/route.ts:50 | body | LogBook: {founder}'s photos, clips, notes and voice memos | strings:llms.studio.log |
| src/app/llms.txt/route.ts:54-56 | link | Privacy / Terms / Sitemap | code — fixed routes |
| src/app/llms.txt/route.ts:26,38,41,44 | body | Per-item lines built from product/practice/project/post fields | entity |

### 1.2 Header and navigation

CMS target: `global:nav` (labels, order, CTA); a11y labels → `strings:nav.*`.

| file:line | kind | string | target |
|---|---|---|---|
| src/components/site/nav.ts:3-8 | link | Services / Work / About / Team / Insights / Log | global:nav |
| src/components/site/nav.ts:11 | button | Start a project (→ /contact) | global:nav |
| src/components/site/site-header.tsx:11 | aria | shakilxvs home | strings:nav.home_aria |
| src/components/site/nav-links.tsx:11 | aria | Main (desktop nav) | strings:nav.main_aria |
| src/components/site/nav-links.tsx:57 | aria | Open menu / Close menu | strings:nav.menu_open / nav.menu_close |
| src/components/site/nav-links.tsx:71 | aria | Main (mobile nav) | strings:nav.main_aria |
| src/components/site/theme-toggle.tsx:9 | aria | Match system appearance | strings:theme_toggle.system |
| src/components/site/theme-toggle.tsx:19 | aria | Light appearance | strings:theme_toggle.light |
| src/components/site/theme-toggle.tsx:29 | aria | Dark appearance | strings:theme_toggle.dark |
| src/components/site/theme-toggle.tsx:81 | aria | Appearance | strings:theme_toggle.group |
| src/components/brand/logo.tsx:36 | body | shakilxvs (wordmark next to the mark) | code — brand wordmark |
| src/app/(site)/layout.tsx:11 | link | Skip to content | strings:a11y.skip_to_content |

### 1.3 Footer

CMS target: `global:footer` (columns, tagline, legal line, social line); email → `global:contact`; newsletter block → `strings:form.newsletter.*`. Note: the footer hard-codes `hey@shakilxvs.com` (mailto and text) instead of reading `site_settings.contactEmail`.

| file:line | kind | string | target |
|---|---|---|---|
| src/components/site/site-footer.tsx:9 | heading | Studio (column) | global:footer |
| src/components/site/site-footer.tsx:11-16 | link | About / Work / Team / Careers / Insights / Log | global:footer |
| src/components/site/site-footer.tsx:20 | heading | Services (column) | global:footer |
| src/components/site/site-footer.tsx:22-27 | link | Product Engineering / Commerce Engineering / Websites & Platforms / AI & Automation / Growth Marketing / Creative Studio | entity — duplicates practice names; derive from services |
| src/components/site/site-footer.tsx:31 | heading | Clients (column) | global:footer |
| src/components/site/site-footer.tsx:33-35 | link | Contact / Pay an invoice / Client login | global:footer |
| src/components/site/site-footer.tsx:45 | link | Shop (only when shop enabled) | global:footer |
| src/components/site/site-footer.tsx:53 | aria | shakilxvs home | strings:nav.home_aria |
| src/components/site/site-footer.tsx:57-60 | link | hey@shakilxvs.com (hard-coded) | global:contact |
| src/components/site/site-footer.tsx:63 | body | A product and technology studio in Dhaka, working worldwide. | global:footer |
| src/components/site/site-footer.tsx:88 | body | © {year} shakilxvs. Founded by Shakil Ahmed. | global:footer |
| src/components/site/site-footer.tsx:91 | link | Privacy | global:footer |
| src/components/site/site-footer.tsx:94 | link | Terms | global:footer |
| src/components/site/site-footer.tsx:96 | body | Everywhere as @shakilxvs | global:footer |
| src/components/site/newsletter-form.tsx:22 | aria | Studio updates | strings:form.newsletter.aria |
| src/components/site/newsletter-form.tsx:24 | label | Studio updates, a few times a month | strings:form.newsletter.label |
| src/components/site/newsletter-form.tsx:33 | placeholder | you@example.com | strings:form.newsletter.placeholder |
| src/components/site/newsletter-form.tsx:39 | button | Subscribe / Sending… | strings:form.newsletter.submit / form.common.sending |
| src/components/site/newsletter-form.tsx:45-47 | body | Email me updates. I can unsubscribe in one click. See the privacy notice | strings:form.newsletter.consent |

### 1.4 Shared public components

CMS target: CTA panel defaults → `section` (CTA section props); placeholders/draft tags → `code (placeholder system, disappears when content exists)`; UI mocks → `code (illustrative React mock, not content)`.

| file:line | kind | string | target |
|---|---|---|---|
| src/components/ui/cta-panel.tsx:8 | heading | Have something to build? (default title) | section |
| src/components/ui/cta-panel.tsx:9 | body | Tell us about it. We reply with clear next steps. (default lead) | section |
| src/components/ui/cta-panel.tsx:24 | button | Start a project | section |
| src/components/ui/placeholders.tsx:10 | heading | Trusted by (logo strip default title) | section |
| src/components/ui/placeholders.tsx:21 | placeholder | [Client logo] | section — logo strip items |
| src/components/ui/placeholders.tsx:33 | aria | Client testimonial | strings:a11y.testimonial |
| src/components/ui/placeholders.tsx:41 | label | Placeholder, use only with written permission | code — placeholder marker |
| src/components/ui/placeholders.tsx:47 | placeholder | [Approved testimonial, one or two short sentences.] | section — testimonial quote |
| src/components/ui/placeholders.tsx:51-58 | placeholder | Photo / [Client name] / [Role, Company] / [Client logo] | section — testimonial author |
| src/components/ui/placeholders.tsx:71 | aria | Placeholder: {label} (PhotoSlot) | code — placeholder marker |
| src/components/ui/placeholders.tsx:79 | label | Draft copy for Shakil to edit (DraftTag default) | code — placeholder marker |
| src/components/ui/browser-frame.tsx:22 | label | Sample data | strings:ui.sample_data |
| src/components/mocks/hero-tabs.tsx:28 | aria | What we build | strings:home.hero_tabs_aria |
| src/components/mocks/hero-tabs.tsx:55 | label | Sample data | strings:ui.sample_data |
| src/components/cards/post-card.tsx:15 | label | min read | strings:ui.min_read |
| src/components/cards/log-tile.tsx:12,19 | label | Sample | strings:ui.sample |
| src/components/cards/log-tile.tsx:44 | aria | , voice memo / , {duration} | strings:log.voice_memo_suffix |
| src/components/cards/log-tile.tsx:70 | aria | Video / Photo | strings:log.kind.* (see log/types.ts) |
| src/components/forms/honeypot.tsx:6 | label | Leave this field empty (hidden honeypot) | code — anti-spam field |
| src/components/forms/turnstile.tsx:17 | — | data-theme auto, data-size flexible | code — widget config |
| src/components/site/email-action-card.tsx:31 | status | One moment… | strings:form.common.one_moment |
| src/components/mocks/mocks.tsx:18-24 | mock | Ops console / Overview / Orders / Inventory / Receiving / Returns / Reports | code — illustrative mock |
| src/components/mocks/mocks.tsx:29-48 | mock | Today, Warehouse A, New order, Orders, +8% on last week, Picked, 1,104 of 1,284, Late, Needs a look, Latest orders, Northwind Retail/Picking, Lumen Home/Packed, Harbor Goods/Late, Orders by hour | code — illustrative mock |
| src/components/mocks/mocks.tsx:88-123 | mock | Overshirt, sand / Wide trousers / Knit polo / Linen & Co / New in / Shirts / Trousers / Product photo / Your bag / 2 items / Subtotal / Check out | code — illustrative mock |
| src/components/mocks/mocks.tsx:146-176 | mock | Email received, Order found #4821, Courier checked, Reply drafted, Waiting for approval, Support inbox, Assistant on, customer message, Draft reply…, Approve and send, Edit, What the workflow did | code — illustrative mock |
| src/components/mocks/mocks.tsx:195-234 | mock | Ordered/Packed/On the way/Delivered, Parcel, Your order is on the way, Arriving today 4 to 6 pm, 5G, Order #4821, Rate your delivery | code — illustrative mock |
| src/components/mocks/mocks.tsx:248-259 | mock | Overshirt, M / Trousers, 32 / Knit polo, L / Receiving, dock 2 / Live / Scan a SKU | code — illustrative mock |

### 1.5 Breadcrumb JSON-LD (all pages)

CMS target: `code (derived: "Home" + the page title)`.

| file:line | kind | string | target |
|---|---|---|---|
| about:49-50, services:59-60, services/[slug]:90-91, work:35-36, work/[slug]:75-76, team/[handle]:65-66, insights/[slug]:66-67, log/[id]:133-134, careers/[slug]:73-74, contact:31-32 (all under src/app/(site)/) | meta | Home / {Page name} | code — derive from page title |

---

## 2. Pages

### 2.1 Home: src/app/(site)/page.tsx

CMS target: `page section props` (hero, practices, work, process, founder, log, insights sections); process steps come from code constants in `src/modules/services/content.ts` (see 2.3).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/page.tsx:25 | meta | Software, stores and brands for growing teams | section |
| src/app/(site)/page.tsx:26 | meta | description = SITE.description | section |
| src/app/(site)/page.tsx:30 | meta | shakilxvs · Software, stores and brands for growing teams (absolute title) | section |
| src/app/(site)/page.tsx:34-37 | label | Platforms / Commerce / AI & automation / Apps (hero tabs) | section |
| src/app/(site)/page.tsx:34-37 | mock | ops.example.com/today, store.example.com/bag, support.example.com/inbox, Parcel, iOS and Android (tab URL bar) | code — illustrative mock |
| src/app/(site)/page.tsx:58-64 | heading | We build the / software your / business runs on. | section |
| src/app/(site)/page.tsx:69 | body | A product and technology studio. Strategy, design and code in one team. | section |
| src/app/(site)/page.tsx:73 | button | Start a project | section |
| src/app/(site)/page.tsx:76 | button | See our work | section |
| src/app/(site)/page.tsx:88 | heading | Six practices. One team. / Pick one or combine a few. | section |
| src/app/(site)/page.tsx:101 | heading | Selected work / Recent sites and stores, live for real clients. | section |
| src/app/(site)/page.tsx:116 | heading | How we work / Four steps, for a two-week fix or a year-long build. | section |
| src/app/(site)/page.tsx:147 | placeholder | Founder photo, 4:5 | code — placeholder marker |
| src/app/(site)/page.tsx:152 | body | We build what small teams use every day, and we stay after launch. | section |
| src/app/(site)/page.tsx:161 | button | About the studio | section |
| src/app/(site)/page.tsx:169 | heading | Off the clock / Shakil's LogBook: photos, clips, notes and voice memos. | section |
| src/app/(site)/page.tsx:183 | heading | Insights / Plain notes on building software. | section |
| src/app/(site)/opengraph-image.tsx:8 | meta | We build the software your business runs on. / kicker: Product and technology studio | section |

### 2.2 About: src/app/(site)/about/page.tsx

CMS target: `page section props` (hero, story timeline, principles, practices, founder, logos, remote, CTA).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/about/page.tsx:19 | meta | About | section |
| src/app/(site)/about/page.tsx:20 | meta | shakilxvs is a product and technology studio based in {city}, {country}, founded… | section |
| src/app/(site)/about/page.tsx:26 | body | First client builds — Software for small businesses, built one at a time. | section |
| src/app/(site)/about/page.tsx:27 | body | shakilxvs takes shape — Design, code and growth under one name. | section |
| src/app/(site)/about/page.tsx:28 | body | Six practices, one team — From first idea to launch and after. | section |
| src/app/(site)/about/page.tsx:32 | body | Outcomes over platforms — We pick tools for the result, not the trend. | section |
| src/app/(site)/about/page.tsx:33 | body | Working software early — You see something real early, not a slide deck. | section |
| src/app/(site)/about/page.tsx:34 | body | Write it down — Decisions and handover notes in plain words. | section |
| src/app/(site)/about/page.tsx:35 | body | You own everything — Code, accounts and designs sit in your name. | section |
| src/app/(site)/about/page.tsx:36 | body | Say when we're not the fit — And point you to someone who is. | section |
| src/app/(site)/about/page.tsx:59-65 | heading | A small studio / for serious / software. | section |
| src/app/(site)/about/page.tsx:70 | body | Based in {city}, {country}. One team from strategy to code. | section |
| src/app/(site)/about/page.tsx:74 | button | Start a project | section |
| src/app/(site)/about/page.tsx:77 | button | Meet the team | section |
| src/app/(site)/about/page.tsx:81 | placeholder | Studio photo, 21:9 | code — placeholder marker |
| src/app/(site)/about/page.tsx:90 | heading | How it started | section |
| src/app/(site)/about/page.tsx:95 | body | From freelance builds to a studio, one client at a time. | section |
| src/app/(site)/about/page.tsx:102 | placeholder | [Year] (timeline year) | section |
| src/app/(site)/about/page.tsx:118 | heading | What we hold to | section |
| src/app/(site)/about/page.tsx:123 | body | Five rules for every project. | section |
| src/app/(site)/about/page.tsx:140 | heading | Six practices. One team. / Use one, or combine a few. | section |
| src/app/(site)/about/page.tsx:165 | placeholder | Founder photo, 4:5 | code — placeholder marker |
| src/app/(site)/about/page.tsx:170 | heading | We build what small teams use every day, and we stay after launch. | section |
| src/app/(site)/about/page.tsx:180 | link | Read {first}'s profile | section |
| src/app/(site)/about/page.tsx:183 | button | Meet the team | section |
| src/app/(site)/about/page.tsx:190 | heading | Trusted by | section |
| src/app/(site)/about/page.tsx:197 | heading | Remote-first, based in {city}. | section |
| src/app/(site)/about/page.tsx:200 | body | We agree overlap hours with every client at kickoff. | section |
| src/app/(site)/about/page.tsx:203 | button | See open roles | section |
| src/app/(site)/about/page.tsx:206 | placeholder | Team photo, 3:2 | code — placeholder marker |
| src/app/(site)/about/page.tsx:210 | heading | Let's build something useful. (CTA title) | section |

### 2.3 Services index: src/app/(site)/services/page.tsx (+ shared service extras)

CMS target: `page section props` for page copy and engagement models; `PROCESS`, `FAQS`, `ADVISORY` in `src/modules/services/content.ts` are code constants (`getServiceExtras()` never reads the DB) → move to `section` props (process/FAQ blocks); practices → `entity` (`services` table).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/services/page.tsx:16 | meta | Services | section |
| src/app/(site)/services/page.tsx:17 | meta | Six practices under one roof: product engineering, commerce, websites, AI and automation, growth… | section |
| src/app/(site)/services/page.tsx:32-33 | body | Project — A fixed scope and a fixed quote. | section |
| src/app/(site)/services/page.tsx:42-43 | body | Retainer — A monthly team for ongoing work. | section |
| src/app/(site)/services/page.tsx:70-76 | heading | Build it. / Launch it. / Grow it. | section |
| src/app/(site)/services/page.tsx:81 | body | Six practices under one roof. Use one, or combine a few. | section |
| src/app/(site)/services/page.tsx:85 | button | Start a project | section |
| src/app/(site)/services/page.tsx:88 | button | See our work | section |
| src/app/(site)/services/page.tsx:93 | aria | Practices | strings:services.practices_aria |
| src/app/(site)/services/page.tsx:114 | heading | Three ways to work with us / Pick the shape that fits the work. | section |
| src/app/(site)/services/page.tsx:129 | heading | How we work / The same four steps, whatever the size. | section |
| src/app/(site)/services/page.tsx:146 | heading | Not sure where to start? / Tell us the problem. We'll suggest the right practice. | section |
| src/modules/services/content.ts:34-37 | body | Talk / Scope / Build / Launch and grow (+ one line each) — PROCESS | section |
| src/modules/services/content.ts:42-47 | body | 6 FAQs: How do you price a project? / Who owns the code? / Can you work with our team? / What if the scope changes? / What happens after launch? / Where are you based? (+ answers) | section |
| src/modules/services/content.ts:52-53 | body | Advisory — Audits, technical consulting and discovery sprints, on any practice. | section |
| src/modules/services/content.ts:56-165 | body | Six practices: name, short, headline, lead, includes, deliverables, tools, serviceTypes | entity |

### 2.4 Service detail: src/app/(site)/services/[slug]/page.tsx

CMS target: practice fields → `entity`; fixed section headings/CTAs → `section` (a "practice template" page) or `strings:services.detail.*`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/services/[slug]/page.tsx:101 | link | All services | strings:services.detail.back |
| src/app/(site)/services/[slug]/page.tsx:116 | button | Start a project | strings:cta.start_project |
| src/app/(site)/services/[slug]/page.tsx:120 | button | See related work | strings:services.detail.related_work_cta |
| src/app/(site)/services/[slug]/page.tsx:124 | button | See our work | strings:cta.see_work |
| src/app/(site)/services/[slug]/page.tsx:144 | heading | What we build | strings:services.detail.includes_title |
| src/app/(site)/services/[slug]/page.tsx:163 | heading | How we work / Small steps, something real at each one. | strings:services.detail.process_title / process_lead |
| src/app/(site)/services/[slug]/page.tsx:184 | heading | What you get | strings:services.detail.deliverables_title |
| src/app/(site)/services/[slug]/page.tsx:186 | body | Everything is yours from day one. | strings:services.detail.deliverables_lead |
| src/app/(site)/services/[slug]/page.tsx:188 | heading | Tools we use | strings:services.detail.tools_title |
| src/app/(site)/services/[slug]/page.tsx:218-219 | heading | Related work / Live sites and stores, built for real clients. | strings:services.detail.related_title / related_lead |
| src/app/(site)/services/[slug]/page.tsx:237 | heading | Questions | strings:services.detail.faq_title |
| src/app/(site)/services/[slug]/page.tsx:239 | body | Not here? Ask us directly. | strings:services.detail.faq_lead |
| src/app/(site)/services/[slug]/page.tsx:264 | heading | Have something in mind? / Tell us what it needs to do. We reply with clear next steps. | strings:services.detail.cta_title / cta_lead |
| src/app/(site)/services/[slug]/opengraph-image.tsx:4 | alt | A shakilxvs practice | strings:og.service_alt |
| src/app/(site)/services/[slug]/opengraph-image.tsx:16 | meta | Services (fallback title and kicker) | strings:og.service_kicker |
| src/app/(site)/services/_mocks.tsx:135-140 | aria | Sample operations console / storefront with a shopping bag / company website with a page editor / support inbox with a drafted reply / growth report with visits and leads / video edit with export sets | strings:services.mock_aria.* |
| src/app/(site)/services/_mocks.tsx:29-122 | mock | Ops console, Live, Orders today, Late, Picking, Dock 2, Your bag, 2 items, Overshirt, sand, Size M, Check out, example-freight.com, Freight that shows up on time., Get a quote, Support inbox, Assistant on, Where is my order #4821?, Draft reply…, Organic visits, Sample data, Launch film, 0:45 | code — illustrative mock |
| src/app/(site)/services/_mocks.tsx:149-187 | mock | Northline Freight, Services, Tracking, About, Get a quote, Road and sea freight, Live tracking, clear prices…, Track a shipment, Edit page, Published, Headline, Button, Search title, Saved 2 min ago, Version 14, Publish changes | code — illustrative mock |
| src/app/(site)/services/_mocks.tsx:205-306 | mock | Search/Up, Meta Ads/Steady, Google Ads/Up, Email/Check, This month, All channels, Export, Visits, Leads, Cost per lead, Organic visits by week, By channel, Channel, Trend, Video, Titles, Audio, Reels/Feed/YouTube Ready/Rendering, Launch film, Preview 0:16 of 0:45, Export sets, Send for review | code — illustrative mock |

### 2.5 Work index: src/app/(site)/work/page.tsx

CMS target: `page section props`; projects → `entity`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/work/page.tsx:15 | meta | Work | section |
| src/app/(site)/work/page.tsx:16 | meta | Selected work: websites, Shopify stores and custom software, live for real clients. | section |
| src/app/(site)/work/page.tsx:25 | label | All (filter) | strings:filter.all |
| src/app/(site)/work/page.tsx:44-47 | heading | Selected / work | section |
| src/app/(site)/work/page.tsx:52 | body | Sites, stores and software, live for real clients. | section |
| src/app/(site)/work/page.tsx:55 | button | Start a project | section |
| src/app/(site)/work/page.tsx:60 | aria | Filter projects by practice | strings:work.filter_aria |
| src/app/(site)/work/page.tsx:71 | empty | No projects in this practice yet. | strings:work.empty |
| src/app/(site)/work/page.tsx:76 | heading | Trusted by | section |
| src/app/(site)/work/page.tsx:78 | heading | Your project could be next. (CTA) | section |

### 2.6 Work detail: src/app/(site)/work/[slug]/page.tsx

CMS target: project fields → `entity`; fixed labels → `strings:work.detail.*`; bracketed placeholders → `entity` (project metrics/case study fields).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/work/[slug]/page.tsx:45 | placeholder | [Outcome metric 1] / [Outcome metric 2] / [Outcome metric 3] | entity |
| src/app/(site)/work/[slug]/page.tsx:85 | link | All work | strings:work.detail.back |
| src/app/(site)/work/[slug]/page.tsx:90 | label | Draft, awaiting owner copy | code — draft marker |
| src/app/(site)/work/[slug]/page.tsx:102 | link | Visit the live site | strings:work.detail.visit_site |
| src/app/(site)/work/[slug]/page.tsx:104 | aria | (opens in a new tab) | strings:a11y.new_tab |
| src/app/(site)/work/[slug]/page.tsx:109-123 | label | Client / Industry / Practice / Stack | strings:work.detail.meta.* |
| src/app/(site)/work/[slug]/page.tsx:131 | alt | {image alt}, scrollable | strings:work.detail.scrollable_alt |
| src/app/(site)/work/[slug]/page.tsx:146 | heading | Overview | strings:work.detail.overview |
| src/app/(site)/work/[slug]/page.tsx:149 | aria | Tags | strings:a11y.tags |
| src/app/(site)/work/[slug]/page.tsx:172 | label | Draft, case study not written yet | code — draft marker |
| src/app/(site)/work/[slug]/page.tsx:173 | placeholder | [Case study: the brief, what we built and how it went. Written by Shakil and approved…] | entity |
| src/app/(site)/work/[slug]/page.tsx:184 | heading | Results / Real figures go here once the client verifies them. | strings:work.detail.results_title / results_lead |
| src/app/(site)/work/[slug]/page.tsx:188 | placeholder | [Verified figure] | entity |
| src/app/(site)/work/[slug]/page.tsx:200 | aria | More case studies | strings:work.detail.more_aria |
| src/app/(site)/work/[slug]/page.tsx:208,218 | link | Previous / Next | strings:ui.previous / ui.next |
| src/app/(site)/work/[slug]/opengraph-image.tsx:5 | alt | A shakilxvs case study | strings:og.work_alt |
| src/app/(site)/work/[slug]/opengraph-image.tsx:17 | meta | Selected work (fallback) / kicker: Work | strings:og.work_kicker |

### 2.7 Team: src/app/(site)/team/page.tsx

CMS target: `page section props`; people and disciplines → `entity` (disciplines are a code constant in `src/modules/people/content.ts:11-17`, not in the DB).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/team/page.tsx:14 | meta | Team | section |
| src/app/(site)/team/page.tsx:15 | meta | The people behind shakilxvs. Led by Shakil Ahmed in Dhaka, working with clients worldwide. | section |
| src/app/(site)/team/page.tsx:24 | label | All (filter) | strings:filter.all |
| src/app/(site)/team/page.tsx:34-37 | heading | The people / behind the work. | section |
| src/app/(site)/team/page.tsx:42 | body | Led by {founder} in {city}. Working with clients worldwide. | section |
| src/app/(site)/team/page.tsx:46 | button | Meet {first} | section |
| src/app/(site)/team/page.tsx:49 | button | Open roles | section |
| src/app/(site)/team/page.tsx:60 | heading | Team | section |
| src/app/(site)/team/page.tsx:62 | body | Member profiles appear once each person publishes theirs. | section |
| src/app/(site)/team/page.tsx:67 | aria | Filter by discipline | strings:team.filter_aria |
| src/app/(site)/team/page.tsx:86 | alt | Portrait of {first} | strings:team.portrait_alt |
| src/app/(site)/team/page.tsx:90 | label | Founder | strings:team.founder_badge |
| src/app/(site)/team/page.tsx:101 | link | View profile | strings:team.view_profile |
| src/app/(site)/team/page.tsx:111 | placeholder | Photo slot | code — placeholder marker |
| src/app/(site)/team/page.tsx:130 | heading | Want to join? | section |
| src/app/(site)/team/page.tsx:132 | body | See open roles and how we hire. | section |
| src/app/(site)/team/page.tsx:136 | button | See careers | section |
| src/modules/people/content.ts:12-16 | option | Engineering / Design / AI & Automation / Growth / Creative (disciplines) | entity |

### 2.8 Team profile: src/app/(site)/team/[handle]/page.tsx

CMS target: person fields → `entity`; fixed headings → `strings:team.profile.*`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/team/[handle]/page.tsx:34 | meta | {name}, {role} of {site}. Based in {location}. | strings:team.profile.meta_description |
| src/app/(site)/team/[handle]/page.tsx:77 | link | Team (back) | strings:team.profile.back |
| src/app/(site)/team/[handle]/page.tsx:79 | label | Alumni / Founder | strings:team.profile.badge_alumni / team.founder_badge |
| src/app/(site)/team/[handle]/page.tsx:91 | body | Former {role} at {site} | strings:team.profile.former |
| src/app/(site)/team/[handle]/page.tsx:99 | button | Start a project / Work with {first} | strings:team.profile.cta |
| src/app/(site)/team/[handle]/page.tsx:106 | aria | Profiles | strings:team.profile.socials_aria |
| src/app/(site)/team/[handle]/page.tsx:111 | aria | (opens in a new tab) | strings:a11y.new_tab |
| src/app/(site)/team/[handle]/page.tsx:130 | alt | Portrait of {first} | strings:team.portrait_alt |
| src/app/(site)/team/[handle]/page.tsx:139 | heading | About | strings:team.profile.about |
| src/app/(site)/team/[handle]/page.tsx:142 | body | {role} at {site}, based in {location} | strings:team.profile.role_line |
| src/app/(site)/team/[handle]/page.tsx:152 | heading | Focus areas | strings:team.profile.focus |
| src/app/(site)/team/[handle]/page.tsx:161 | label | Draft, confirm before publishing | code — draft marker |
| src/app/(site)/team/[handle]/page.tsx:172 | heading | Selected work | strings:team.profile.work_title |
| src/app/(site)/team/[handle]/page.tsx:174 | body | Projects {first} led or shipped. | strings:team.profile.work_lead |
| src/app/(site)/team/[handle]/page.tsx:191 | heading | Writing | strings:team.profile.writing_title |
| src/app/(site)/team/[handle]/page.tsx:193 | body | Notes from the work. | strings:team.profile.writing_lead |
| src/app/(site)/team/[handle]/page.tsx:216 | empty | No posts yet. | strings:team.profile.writing_empty |
| src/app/(site)/team/[handle]/page.tsx:219 | link | Read Insights | strings:team.profile.read_insights |
| src/app/(site)/team/[handle]/page.tsx:231 | heading | Work with {first} | strings:team.profile.cta_title |
| src/app/(site)/team/[handle]/page.tsx:233 | body | Tell us what you are building. | strings:team.profile.cta_lead |
| src/app/(site)/team/[handle]/page.tsx:237 | button | Start a project | strings:cta.start_project |
| src/app/(site)/team/[handle]/opengraph-image.tsx:5 | alt | Team profile at {site} | strings:og.team_alt |
| src/app/(site)/team/[handle]/opengraph-image.tsx:18 | meta | {name}, {role} / Team (fallback, kicker) | strings:og.team_kicker |

### 2.9 Insights: src/app/(site)/insights/**

CMS target: index copy → `section`; posts → `entity`; repeated UI labels → `strings`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/insights/page.tsx:15 | meta | Insights | section |
| src/app/(site)/insights/page.tsx:16 | meta | Plain notes on building software, commerce and growth. What we learn on real projects, written down. | section |
| src/app/(site)/insights/page.tsx:27 | label | All (filter) | strings:filter.all |
| src/app/(site)/insights/page.tsx:33 | heading | Plain notes on building software. / What we learn on real projects, written down. | section |
| src/app/(site)/insights/page.tsx:38 | label | Latest | strings:insights.latest |
| src/app/(site)/insights/page.tsx:44 | label | min read | strings:ui.min_read |
| src/app/(site)/insights/page.tsx:67 | heading | All articles | section |
| src/app/(site)/insights/page.tsx:71 | aria | Filter articles by topic | strings:insights.filter_aria |
| src/app/(site)/insights/page.tsx:82 | empty | No articles on this topic yet. | strings:insights.empty |
| src/app/(site)/insights/[slug]/page.tsx:78 | link | All insights | strings:insights.detail.back |
| src/app/(site)/insights/[slug]/page.tsx:103 | label | min read | strings:ui.min_read |
| src/app/(site)/insights/[slug]/page.tsx:125 | aria | Tags | strings:a11y.tags |
| src/app/(site)/insights/[slug]/page.tsx:140 | heading | Keep reading | strings:insights.detail.related_title |
| src/app/(site)/insights/_components/insight-card.tsx:30 | label | min read | strings:ui.min_read |
| src/app/(site)/insights/[slug]/opengraph-image.tsx:5 | alt | An article from shakilxvs Insights | strings:og.post_alt |
| src/app/(site)/insights/[slug]/opengraph-image.tsx:18 | meta | Insights (fallback title) | strings:og.post_kicker |

### 2.10 LogBook: src/app/(site)/log/**

CMS target: index copy → `section`; log posts and log profile → `entity`; labels → `strings:log.*`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/log/page.tsx:13 | meta | LogBook | section |
| src/app/(site)/log/page.tsx:14 | meta | Shakil Ahmed's LogBook: photos, clips, notes and voice memos from days off the clock. | section |
| src/app/(site)/log/page.tsx:19 | option | Photo / Video / Text / Audio (filter labels) | strings:log.filter.* |
| src/app/(site)/log/page.tsx:25 | label | All (filter) | strings:filter.all |
| src/app/(site)/log/page.tsx:34-36 | placeholder | Cover photo, about 4:1 (+ aria "Placeholder: …") | code — placeholder marker |
| src/app/(site)/log/page.tsx:59 | heading | LogBook | section |
| src/app/(site)/log/page.tsx:63 | label | Since {date} | strings:log.since |
| src/app/(site)/log/page.tsx:74 | aria | Filter posts by type | strings:log.filter_aria |
| src/app/(site)/log/page.tsx:85 | empty | No posts of this type yet. | strings:log.empty |
| src/app/(site)/log/[id]/page.tsx:26 | meta | {text, first 157 chars}... (auto description) | code — derived |
| src/app/(site)/log/[id]/page.tsx:92-100 | placeholder | Voice memo plays here once uploaded | code — placeholder marker |
| src/app/(site)/log/[id]/page.tsx:108-110 | placeholder | Clip plays here once uploaded / Photo shows here once uploaded / Placeholder: {label} | code — placeholder marker |
| src/app/(site)/log/[id]/page.tsx:141 | link | Back to LogBook | strings:log.detail.back |
| src/app/(site)/log/[id]/page.tsx:151 | label | Sample | strings:ui.sample |
| src/app/(site)/log/[id]/page.tsx:168 | aria | Tags | strings:a11y.tags |
| src/app/(site)/log/[id]/page.tsx:177 | aria | More posts | strings:log.detail.more_aria |
| src/app/(site)/log/[id]/page.tsx:179,191 | aria | Previous post: {title} / Next post: {title} | strings:log.detail.prev_aria / next_aria |
| src/app/(site)/log/[id]/page.tsx:180-196 | link | Previous / {n} of {total} / Next | strings:ui.previous / ui.of / ui.next |
| src/app/(site)/log/_components/log-card.tsx:37 | label | Sample | strings:ui.sample |
| src/app/(site)/log/_components/log-card.tsx:62 | aria | Video / Photo | strings:log.kind.* |
| src/modules/log/types.ts:5 | label | Photo / Video / Note / Voice memo (LOG_KIND_LABELS) | strings:log.kind.photo/video/text/audio |
| src/app/(site)/log/[id]/opengraph-image.tsx:4 | alt | A post from Shakil Ahmed's LogBook | strings:og.log_alt |
| src/app/(site)/log/[id]/opengraph-image.tsx:17-18 | meta | LogBook (fallback title, kicker) | strings:og.log_kicker |

### 2.11 Careers: src/app/(site)/careers/page.tsx

CMS target: page copy → `section`; jobs and departments → `entity` (departments are a code constant in `src/modules/recruitment/content.ts:10-15`); hiring steps → `section` (code constant `HIRING_STEPS`); team-hub preview → `code (illustrative mock)`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/careers/page.tsx:15 | meta | Careers | section |
| src/app/(site)/careers/page.tsx:16 | meta | Remote roles at shakilxvs, led from Dhaka. See open roles, how we hire, or send a general application. | section |
| src/app/(site)/careers/page.tsx:40 | label | All (filter) | strings:filter.all |
| src/app/(site)/careers/page.tsx:51-57 | heading | Build real / products / with us. | section |
| src/app/(site)/careers/page.tsx:61 | body | Remote roles, led from Dhaka. | section |
| src/app/(site)/careers/page.tsx:65 | button | See open roles | section |
| src/app/(site)/careers/page.tsx:68 | button | General application | section |
| src/app/(site)/careers/page.tsx:74 | aria | Sample preview of the team hub: a first-week checklist | strings:careers.hub_mock_aria |
| src/app/(site)/careers/page.tsx:76-103 | mock | Team hub, Sample, Welcome, [name], Your first week, Sign your contract/Done, Set up your accounts/Done, Meet the team/Today, Ship a first task | code — illustrative mock |
| src/app/(site)/careers/page.tsx:115 | heading | How we work | section |
| src/app/(site)/careers/page.tsx:119 | body | Small teams, clear goals, real clients. | section |
| src/app/(site)/careers/page.tsx:131-133 | body | Real products — Software clients run their business on. | section |
| src/app/(site)/careers/page.tsx:141-143 | body | Written first — Plans and decisions live in writing. | section |
| src/app/(site)/careers/page.tsx:151-153 | body | Remote — Work from where you are. [Overlap hours] with Dhaka. | section |
| src/app/(site)/careers/page.tsx:161-163 | body | Pay and benefits — [Pay band] and [Benefits], set per role. | section |
| src/app/(site)/careers/page.tsx:174 | heading | Open roles | section |
| src/app/(site)/careers/page.tsx:178 | body | Sample listings until hiring opens. | strings:careers.roles_lead_sample |
| src/app/(site)/careers/page.tsx:180 | body | Roles we are hiring for now. | section |
| src/app/(site)/careers/page.tsx:181 | empty | None open right now. A general application still reaches us. | strings:careers.roles_none |
| src/app/(site)/careers/page.tsx:188 | aria | Filter by department | strings:careers.filter_aria |
| src/app/(site)/careers/page.tsx:202 | label | Sample | strings:ui.sample |
| src/app/(site)/careers/page.tsx:215 | empty | No roles in this team right now. / No open roles right now. | strings:careers.empty_team / careers.empty |
| src/app/(site)/careers/page.tsx:218 | link | Send a general application | strings:careers.general_cta |
| src/app/(site)/careers/page.tsx:228 | heading | How we hire | section |
| src/app/(site)/careers/page.tsx:230 | body | Four steps. You hear back at each one. | section |
| src/app/(site)/careers/page.tsx:252 | heading | No role fits? | section |
| src/app/(site)/careers/page.tsx:255 | body | Send a general application. We keep it for the next opening. | section |
| src/modules/recruitment/content.ts:20-23 | body | Apply / Screening / Interview / Offer (+ one line each) — HIRING_STEPS | section |
| src/modules/recruitment/content.ts:10-15 | option | Engineering / Design / AI & Automation / Growth / Creative / Operations (departments) | entity |
| src/modules/recruitment/content.ts:36-103 | body | Six seed jobs (titles, summaries, responsibilities, requirements, nice-to-haves) | entity |

### 2.12 Job detail and apply: src/app/(site)/careers/[slug]/**

CMS target: job fields → `entity`; fixed labels → `strings:careers.job.*`; `APPLICATION_PIPELINE` → `section` (code constant).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/careers/[slug]/page.tsx:26 | meta | {title} (sample) | strings:careers.job.sample_suffix |
| src/app/(site)/careers/[slug]/page.tsx:27 | meta | {title}, {remote}, {employment}. … | strings:careers.job.meta_description |
| src/app/(site)/careers/[slug]/page.tsx:37,50-52 | heading | The work / You bring / Nice to have | strings:careers.job.section.* |
| src/app/(site)/careers/[slug]/page.tsx:54 | placeholder | [Pay band] | entity |
| src/app/(site)/careers/[slug]/page.tsx:85 | link | Careers (back) | strings:careers.job.back |
| src/app/(site)/careers/[slug]/page.tsx:89 | label | Sample | strings:ui.sample |
| src/app/(site)/careers/[slug]/page.tsx:98-111 | label | Location / Type / Team / Pay | strings:careers.job.meta.* |
| src/app/(site)/careers/[slug]/page.tsx:99 | label | Remote / {location}, {remote} | strings:careers.job.remote |
| src/app/(site)/careers/[slug]/page.tsx:117 | button | Apply for this role | strings:careers.job.apply_cta |
| src/app/(site)/careers/[slug]/page.tsx:127 | heading | The role | strings:careers.job.role_title |
| src/app/(site)/careers/[slug]/page.tsx:148 | heading | How we hire | strings:careers.job.hiring_title |
| src/app/(site)/careers/[slug]/page.tsx:160 | button | Apply now | strings:careers.job.apply_now |
| src/app/(site)/careers/[slug]/page.tsx:163 | link | Not this role? Send a general application | strings:careers.job.general_link |
| src/app/(site)/careers/[slug]/opengraph-image.tsx:5 | alt | A role at {site} | strings:og.job_alt |
| src/app/(site)/careers/[slug]/opengraph-image.tsx:18 | meta | Careers / Sample role (kicker, fallback) | strings:og.job_kicker |
| src/app/(site)/careers/[slug]/apply/page.tsx:28 | meta | Apply: {title} | strings:careers.apply.meta_title |
| src/app/(site)/careers/[slug]/apply/page.tsx:29 | meta | How to apply for {title} at {site}. | strings:careers.apply.meta_description |
| src/app/(site)/careers/[slug]/apply/page.tsx:48 | link | The role (back) | strings:careers.apply.back |
| src/app/(site)/careers/[slug]/apply/page.tsx:51 | heading | Apply | strings:careers.apply.title |
| src/app/(site)/careers/[slug]/apply/page.tsx:57 | label | Sample | strings:ui.sample |
| src/app/(site)/careers/[slug]/apply/page.tsx:64 | body | Trouble with the form? Email {email} | strings:careers.apply.trouble |
| src/app/(site)/careers/[slug]/apply/page.tsx:72 | heading | What happens next | strings:careers.apply.next_title |
| src/modules/recruitment/content.ts:28-32 | body | Applied / Screening / Interview / Offer / Onboarding (+ one line each) — APPLICATION_PIPELINE | section |

### 2.13 Contact: src/app/(site)/contact/page.tsx

CMS target: page copy → `section`; email/location/routes → `global:contact` (contact page uses `SITE.email`, not `site_settings.contactEmail`; reply window already comes from settings).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/contact/page.tsx:14 | meta | Start a project | section |
| src/app/(site)/contact/page.tsx:15 | meta | Tell us what you're building. Five short steps, then we reply with clear next steps. | section |
| src/app/(site)/contact/page.tsx:20-22 | link | Looking for a job / Pay an invoice / Client login | global:contact |
| src/app/(site)/contact/page.tsx:39-42 | heading | Tell us what / you're building. | section |
| src/app/(site)/contact/page.tsx:46 | body | Five short steps. We reply with clear next steps. | section |
| src/app/(site)/contact/page.tsx:52 | aria | Other ways to reach us | strings:contact.aside_aria |
| src/app/(site)/contact/page.tsx:57 | heading | Prefer email? | global:contact |
| src/app/(site)/contact/page.tsx:58 | body | Write to us directly. Same reply, same people. | global:contact |
| src/app/(site)/contact/page.tsx:63 | aria | Other routes | strings:contact.routes_aria |
| src/app/(site)/contact/page.tsx:72 | body | {city}, {timezone}. Remote-first. | global:contact |

### 2.14 Pay: src/app/(site)/pay/**

CMS target: `/pay` copy → `section`; invoice page labels → `strings:pay.*`; safety notes → `section` or `strings:pay.safe.*`; payment methods → `entity` (`site_settings.paymentMethods`, already admin-editable at /admin/payments/methods).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/pay/page.tsx:9 | meta | Pay an invoice | section |
| src/app/(site)/pay/page.tsx:10 | meta | How to pay a shakilxvs invoice: open the pay link from your invoice email, pick a method and upload… | section |
| src/app/(site)/pay/page.tsx:20 | heading | Pay an invoice. | section |
| src/app/(site)/pay/page.tsx:24 | body | Every invoice comes with its own pay link. Open it from the email we sent you. | section |
| src/app/(site)/pay/page.tsx:29 | heading | How it works | section |
| src/app/(site)/pay/page.tsx:32-36 | body | 5 steps: Open the pay link… / Pick a method: bank transfer, Wise, Payoneer, bKash or Nagad. / Send the amount… / Upload your receipt… / We check our account… | section |
| src/app/(site)/pay/page.tsx:39-41 | heading | Lost the link? / Write to us with your invoice number and we'll send it again. | section |
| src/app/(site)/pay/page.tsx:46 | link | Starting something new? Tell us about it | section |
| src/app/(site)/pay/[ref]/page.tsx:22 | meta | Pay an invoice | strings:pay.invoice.meta_title |
| src/app/(site)/pay/[ref]/page.tsx:27-31 | body | Match the reference / No PINs, ever / Details don't change by email / Ask first (+ lines) | strings:pay.safe.* |
| src/app/(site)/pay/[ref]/page.tsx:39 | heading | Pay invoice {number} | strings:pay.invoice.title |
| src/app/(site)/pay/[ref]/page.tsx:69 | body | Type the email this invoice was sent to, so we know it's you. | strings:pay.gate.lead |
| src/app/(site)/pay/[ref]/page.tsx:91 | label | Reference | strings:pay.invoice.reference |
| src/app/(site)/pay/[ref]/page.tsx:109 | status | Paid in full. Thank you. | strings:pay.invoice.lead_paid |
| src/app/(site)/pay/[ref]/page.tsx:111 | status | This invoice was cancelled. Nothing is due. | strings:pay.invoice.lead_void |
| src/app/(site)/pay/[ref]/page.tsx:112 | body | Pick a method below. We confirm every payment by hand. | strings:pay.invoice.lead_open |
| src/app/(site)/pay/[ref]/page.tsx:117 | aria | How it works | strings:pay.invoice.steps_aria |
| src/app/(site)/pay/[ref]/page.tsx:119-128 | body | Pick a method / Send / Upload proof / We confirm by email | strings:pay.invoice.steps.* |
| src/app/(site)/pay/[ref]/page.tsx:137 | heading | Invoice | strings:pay.invoice.card_title |
| src/app/(site)/pay/[ref]/page.tsx:144-155 | label | Billed to / Issued / Due | strings:pay.invoice.meta.* |
| src/app/(site)/pay/[ref]/page.tsx:160 | aria | Invoice lines | strings:pay.invoice.lines_aria |
| src/app/(site)/pay/[ref]/page.tsx:176-202 | label | Subtotal / Discount / Tax ({rate}) / Total / Paid / Amount due | strings:pay.invoice.totals.* |
| src/app/(site)/pay/[ref]/page.tsx:211-214 | success | Paid. Thank you. / {amount} by {method} on {date} · receipt {n} | strings:pay.banner.paid |
| src/app/(site)/pay/[ref]/page.tsx:220-221 | status | Proof received, awaiting confirmation / Thanks. The invoice stays open until we confirm the money… | strings:pay.banner.proof_received |
| src/app/(site)/pay/[ref]/page.tsx:225 | error | We couldn't confirm your last proof | strings:pay.banner.rejected |
| src/app/(site)/pay/[ref]/page.tsx:230-231 | error | Overdue since {date} / If you've already paid, upload the proof below so we can match it. | strings:pay.banner.overdue |
| src/app/(site)/pay/[ref]/page.tsx:235 | status | Partly paid. {amount} is still due. | strings:pay.banner.partial |
| src/app/(site)/pay/[ref]/page.tsx:243 | heading | How to pay | strings:pay.methods.title |
| src/app/(site)/pay/[ref]/page.tsx:244 | label | Sample details | strings:pay.methods.sample |
| src/app/(site)/pay/[ref]/page.tsx:247 | body | Use {ref} as the reference, whichever you choose. | strings:pay.methods.reference_hint |
| src/app/(site)/pay/[ref]/page.tsx:255 | empty | Payment details for {currency} aren't listed yet. Email {email} and we'll send them. | strings:pay.methods.none |
| src/app/(site)/pay/[ref]/page.tsx:263 | button | Already paid? Upload proof / Send another proof | strings:pay.proof.open / proof.again |
| src/app/(site)/pay/[ref]/page.tsx:265 | body | Send us your receipt so we can match it. | strings:pay.proof.lead |
| src/app/(site)/pay/[ref]/page.tsx:271-274 | heading | Paying safely / If anything looks off, email us before you pay. | strings:pay.safe.title / safe.lead |
| src/app/(site)/pay/[ref]/page.tsx:285 | body | Questions? {email} | strings:pay.questions |
| src/modules/payments/methods.ts:12-84 | option | Default methods: Bank transfer, Wise, Payoneer, bKash, Nagad (steps, field labels, [placeholder] values, notes, tx labels) | entity |
| src/modules/payments/status.ts:28-34 | label | Draft / Sent / Proof received / Partially paid / Overdue / Paid / Void | strings:pay.status.* |

### 2.15 Privacy and Terms: src/app/(site)/privacy/page.tsx, src/app/(site)/terms/page.tsx

CMS target: `page section props` (legal page = hero + one rich-text section; "Last updated" date as a field). Both pages carry a "Draft, needs legal review" tag.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/privacy/page.tsx:13-14 | meta | Privacy notice / What shakilxvs collects when you use this site or send us a brief, why, and who… | section |
| src/app/(site)/privacy/page.tsx:26-28 | heading | Legal / Privacy notice / What we collect, why, and who helps us run this site. Short and plain. | section |
| src/app/(site)/privacy/page.tsx:32 | label | Last updated {date} | section |
| src/app/(site)/privacy/page.tsx:34 | label | Draft, needs legal review | code — draft marker |
| src/app/(site)/privacy/page.tsx:38 | aria | Privacy notice text | section |
| src/app/(site)/privacy/page.tsx:41-43 | body | Who we are — {name} is a product and technology studio based in {city}… write to {email} | section |
| src/app/(site)/privacy/page.tsx:47-57 | body | What we collect — Your project brief… / Other forms… / Technical data. Like every website, our host… | section |
| src/app/(site)/privacy/page.tsx:61-64 | body | How we use it — We use your answers only to reply to you… / Today, form submissions are checked… | section |
| src/app/(site)/privacy/page.tsx:68-70 | body | Spam protection — Forms are protected by Cloudflare Turnstile… | section |
| src/app/(site)/privacy/page.tsx:74-86 | body | Who helps us run the site — Vercel / Cloudinary / Cloudflare + "These providers may process data outside…" | section |
| src/app/(site)/privacy/page.tsx:88-90 | body | Cookies and storage — We do not use analytics or advertising cookies. Your light or dark theme… | section |
| src/app/(site)/privacy/page.tsx:94-96 | body | Your choices — You can ask what we hold about you… Write to {email} and we will answer. | section |
| src/app/(site)/privacy/page.tsx:100-101 | body | Changes — If we change how we handle data, we update this page and the date at the top. | section |
| src/app/(site)/terms/page.tsx:14-15 | meta | Terms of use / The plain terms for using the shakilxvs website. Project work is covered by its own… | section |
| src/app/(site)/terms/page.tsx:27 | heading | Legal / Terms of use / The plain rules for using this website. | section |
| src/app/(site)/terms/page.tsx:30 | label | Last updated {date} | section |
| src/app/(site)/terms/page.tsx:32 | label | Draft, needs legal review | code — draft marker |
| src/app/(site)/terms/page.tsx:36 | aria | Terms of use text | section |
| src/app/(site)/terms/page.tsx:39-41 | body | About these terms — These terms cover your use of this website, run by {name}… | section |
| src/app/(site)/terms/page.tsx:45-47 | body | Project work — Sending a brief does not create a contract… | section |
| src/app/(site)/terms/page.tsx:51-53 | body | Our content — Text, design and code on this site belong to {name}… | section |
| src/app/(site)/terms/page.tsx:57-61 | body | Using the site — 3 rules (don't break security / no spam / portal is invite-only) | section |
| src/app/(site)/terms/page.tsx:64-65 | body | Links to other sites — We link to live client sites… | section |
| src/app/(site)/terms/page.tsx:67-69 | body | No guarantees — We keep the site accurate and working, but it is provided as it is… | section |
| src/app/(site)/terms/page.tsx:73-75 | body | Privacy — How we handle your data is set out in our privacy notice | section |
| src/app/(site)/terms/page.tsx:80-81 | placeholder | Governing law — [Governing law and jurisdiction, to be confirmed by the studio] | section |
| src/app/(site)/terms/page.tsx:85-86 | body | Changes — We may update these terms. The date at the top shows the latest version. | section |

### 2.16 Subscribe confirm and unsubscribe: src/app/(site)/subscribe/confirm, src/app/(site)/unsubscribe

CMS target: `strings:subscribe.*` (system pages tied to email flows).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/subscribe/confirm/page.tsx:7,19 | heading | Confirm your subscription (meta + h1) | strings:subscribe.confirm.title |
| src/app/(site)/subscribe/confirm/page.tsx:25 | button | Yes, subscribe me | strings:subscribe.confirm.button |
| src/app/(site)/subscribe/confirm/page.tsx:26 | body | One last step: press the button to start getting occasional studio updates. A few emails a month… | strings:subscribe.confirm.lead |
| src/app/(site)/subscribe/confirm/page.tsx:30 | error | This page needs the link from your confirmation email. | strings:subscribe.confirm.no_token |
| src/app/(site)/unsubscribe/page.tsx:7 | meta | Unsubscribe | strings:subscribe.unsub.meta_title |
| src/app/(site)/unsubscribe/page.tsx:19 | heading | Unsubscribe from shakilxvs updates | strings:subscribe.unsub.title |
| src/app/(site)/unsubscribe/page.tsx:25 | button | Unsubscribe me | strings:subscribe.unsub.button |
| src/app/(site)/unsubscribe/page.tsx:26 | body | Press the button and we'll stop sending you updates and announcements. Emails about work you have… | strings:subscribe.unsub.lead |
| src/app/(site)/unsubscribe/page.tsx:30 | error | This page needs the link from one of our emails. Or reply to any email from us and we'll take you off… | strings:subscribe.unsub.no_token |

---

## 3. Forms and microcopy

CMS target: `strings:form.*` (labels, placeholders, buttons, validation, success). Option lists for the brief (project types, scopes, budgets, timelines) → `strings:form.contact.options.*` (or a small option-list global). Recruitment application questions are already admin-editable (`/admin` recruitment forms) → `entity`; their validation templates stay `strings`.

### 3.1 Project brief: src/app/(site)/contact/brief-form.tsx + src/modules/inquiries/*

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/contact/brief-form.tsx:14 | error | Please agree to the privacy notice. | strings:form.contact.err.consent |
| src/app/(site)/contact/brief-form.tsx:126-133 | label | Review rows: Project type / Scope / Budget ({v} USD) / Start (Deadline: …) / Contact / Message; fallbacks Not chosen / Not specified / None added | strings:form.contact.review.* |
| src/app/(site)/contact/brief-form.tsx:150 | success | Thanks, {first}. / Thanks. | strings:form.contact.success.title |
| src/app/(site)/contact/brief-form.tsx:153 | success | We'll reply to {email} with next steps. | strings:form.contact.success.reply_to |
| src/app/(site)/contact/brief-form.tsx:157 | success | Your reference: {ref} | strings:form.contact.success.reference |
| src/app/(site)/contact/brief-form.tsx:161-163 | success | We reply within {replyWindow}. / [Reply window] | strings:form.contact.success.reply_window |
| src/app/(site)/contact/brief-form.tsx:167 | button | See our work | strings:form.contact.success.see_work |
| src/app/(site)/contact/brief-form.tsx:170 | button | Start another inquiry | strings:form.contact.success.again |
| src/app/(site)/contact/brief-form.tsx:176 | aria | Project brief | strings:form.contact.aria |
| src/app/(site)/contact/brief-form.tsx:177 | aria | Progress | strings:form.contact.progress_aria |
| src/app/(site)/contact/brief-form.tsx:192 | heading | What do you need? | strings:form.contact.step.type |
| src/app/(site)/contact/brief-form.tsx:219-222 | heading | What's in scope? / Pick any that apply | strings:form.contact.step.scope |
| src/app/(site)/contact/brief-form.tsx:241 | label | Budget, in USD | strings:form.contact.budget_label |
| src/app/(site)/contact/brief-form.tsx:264 | heading | When would you like to start? | strings:form.contact.step.timeline |
| src/app/(site)/contact/brief-form.tsx:286 | label | Hard deadline, if any | strings:form.contact.deadline_label |
| src/app/(site)/contact/brief-form.tsx:293 | placeholder | For example, a launch event on 1 June | strings:form.contact.deadline_placeholder |
| src/app/(site)/contact/brief-form.tsx:303 | heading | How do we reach you? | strings:form.contact.step.details |
| src/app/(site)/contact/brief-form.tsx:308 | label | Name | strings:form.common.name |
| src/app/(site)/contact/brief-form.tsx:325 | label | Email | strings:form.common.email |
| src/app/(site)/contact/brief-form.tsx:343 | label | Company, optional | strings:form.contact.company |
| src/app/(site)/contact/brief-form.tsx:355 | label | Anything else we should know? | strings:form.contact.message |
| src/app/(site)/contact/brief-form.tsx:364 | heading | Check and send | strings:form.contact.step.review |
| src/app/(site)/contact/brief-form.tsx:371-372 | button | Edit / aria "Edit {label}" | strings:form.common.edit |
| src/app/(site)/contact/brief-form.tsx:392 | label | I agree to the privacy notice. We use these answers only to reply to this inquiry. | strings:form.contact.consent |
| src/app/(site)/contact/brief-form.tsx:398 | label | Optional: also send me occasional studio updates. We'll email a link to confirm first, and every… | strings:form.contact.newsletter_optin |
| src/app/(site)/contact/brief-form.tsx:430 | error | Something went wrong. Please try again. | strings:form.common.err.generic |
| src/app/(site)/contact/brief-form.tsx:450 | button | Back | strings:form.common.back |
| src/app/(site)/contact/brief-form.tsx:454 | status | Step {n} of {total} | strings:form.contact.step_counter |
| src/app/(site)/contact/brief-form.tsx:457 | button | Continue / Sending... / Send inquiry | strings:form.common.continue / form.common.sending / form.contact.submit |
| src/modules/inquiries/options.ts:7-14 | option | New product or app, Software for operations, Online store, Website, AI or automation, Marketing and growth, Brand and creative, Not sure yet (+ hints) | strings:form.contact.options.types |
| src/modules/inquiries/options.ts:18-23 | option | Strategy and discovery / Design / Development / Content / Launch and marketing / Ongoing support | strings:form.contact.options.scopes |
| src/modules/inquiries/options.ts:26 | option | Under 5,000 / 5,000 to 15,000 / 15,000 to 40,000 / Over 40,000 / Not sure yet | strings:form.contact.options.budgets |
| src/modules/inquiries/options.ts:30-33 | option | As soon as possible / In 1 to 3 months / In 3 to 6 months / Just exploring (+ hints) | strings:form.contact.options.timelines |
| src/modules/inquiries/options.ts:36 | label | Type / Scope / Timeline / Details / Review (step names) | strings:form.contact.steps |
| src/modules/inquiries/options.ts:66-69 | error | Pick the closest option, or Not sure yet. / Pick a budget range… / Pick when you would like to start. / Add your name and a valid email so we can reply. | strings:form.contact.err.step.* |
| src/modules/inquiries/schema.ts:9-18 | error | Pick the closest option… / Pick a budget range… / Pick when… / Add your name. / Add a valid email so we can reply. / Keep the message under 4,000 characters. / Please agree to the privacy notice. | strings:form.contact.err.* |
| src/modules/inquiries/actions.ts:30 | error | Some answers need a look. | strings:form.common.err.fields |

### 3.2 Newsletter and email flows: src/modules/email/public-actions.ts

| file:line | kind | string | target |
|---|---|---|---|
| src/modules/email/public-actions.ts:19,27 | error | Add a valid email address. | strings:form.newsletter.err.email |
| src/modules/email/public-actions.ts:20 | success | Almost there: check your inbox and press the button to confirm. | strings:form.newsletter.success |
| src/modules/email/public-actions.ts:29 | error | Tick the box to agree to updates. | strings:form.newsletter.err.consent |
| src/modules/email/public-actions.ts:31 | error | Sign-ups open soon. Please try again later. | strings:form.newsletter.err.closed |
| src/modules/email/public-actions.ts:33 | error | We couldn't sign you up just now. Please try again later. | strings:form.newsletter.err.failed |
| src/modules/email/public-actions.ts:44 | error | This link has expired. Sign up again and we'll send a fresh one. / This link isn't valid. It may have been used already. | strings:subscribe.confirm.err.expired / err.invalid |
| src/modules/email/public-actions.ts:48 | success | You're subscribed. Thanks! | strings:subscribe.confirm.success |
| src/modules/email/public-actions.ts:53 | error | This unsubscribe link isn't valid. Reply to any of our emails and we'll remove you by hand. | strings:subscribe.unsub.err.invalid |
| src/modules/email/public-actions.ts:57 | success | You're unsubscribed. You won't get any more updates from us. | strings:subscribe.unsub.success |
| src/components/site/newsletter-form.tsx:54 | token | error text colour #FFB4AB (hard-coded) | theme |

### 3.3 Shared form guard: src/modules/forms/guard.ts

| file:line | kind | string | target |
|---|---|---|---|
| src/modules/forms/guard.ts:63 | error | Too many attempts. Please try again in {n} minute(s). | strings:form.common.err.rate_limit |
| src/modules/forms/guard.ts:73 | error | We could not confirm you are human. Please reload the page and try again. | strings:form.common.err.turnstile |

### 3.4 Careers general application: src/app/(site)/careers/general-application.tsx + src/modules/recruitment/{actions,schema}.ts

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/careers/general-application.tsx:30-33 | body | We reply within {replyWindow}. / We reply within [Reply window]. / We read every application. | strings:form.careers.reply_line |
| src/app/(site)/careers/general-application.tsx:51 | label | CV link (summary) | strings:form.careers.cv_short |
| src/app/(site)/careers/general-application.tsx:73-75 | success | Sent / Application sent. | strings:form.careers.success.title |
| src/app/(site)/careers/general-application.tsx:78-80 | success | Thanks, {name}. … Reference {ref} | strings:form.careers.success.body |
| src/app/(site)/careers/general-application.tsx:82 | button | Send another | strings:form.careers.success.again |
| src/app/(site)/careers/general-application.tsx:92 | aria | General application | strings:form.careers.aria |
| src/app/(site)/careers/general-application.tsx:103,117 | label | Name / Email | strings:form.common.name / form.common.email |
| src/app/(site)/careers/general-application.tsx:134 | label | Discipline (Optional) | strings:form.careers.discipline |
| src/app/(site)/careers/general-application.tsx:154-156 | label | Link to your CV / A PDF on Google Drive, Dropbox or similar. Check the link opens without a sign-in. | strings:form.careers.cv / cv_hint |
| src/app/(site)/careers/general-application.tsx:163,182 | placeholder | https:// | strings:form.common.url_placeholder |
| src/app/(site)/careers/general-application.tsx:175 | label | Portfolio, GitHub or LinkedIn (Optional) | strings:form.careers.portfolio |
| src/app/(site)/careers/general-application.tsx:193 | label | What would you like to work on? (Optional) | strings:form.careers.note |
| src/app/(site)/careers/general-application.tsx:209-210 | label | I agree that shakilxvs may store my application for this and future roles. Read the privacy notice | strings:form.careers.consent |
| src/app/(site)/careers/general-application.tsx:222 | button | Send application / Sending... | strings:form.careers.submit / form.common.sending |
| src/app/(site)/careers/general-application.tsx:228 | status | Needed: {list}. / Still needed: {list}. | strings:form.common.needed / still_needed |
| src/app/(site)/careers/general-application.tsx:229 | status | Ready to send. | strings:form.common.ready |
| src/modules/recruitment/actions.ts:31 | error | Some answers need a look. | strings:form.common.err.fields |
| src/modules/recruitment/actions.ts:40 | error | We already have applications from this email today. Write to us if something changed. | strings:form.careers.err.duplicate |
| src/modules/recruitment/actions.ts:45,59 | label | General application (job title / role in records) | strings:form.careers.general_title |
| src/modules/recruitment/actions.ts:50-53 | label | Discipline / CV (link) / Portfolio, GitHub or LinkedIn / Note (stored answer labels) | code — stored record labels |
| src/modules/recruitment/schema.ts:11-17 | error | Add your name. / Add a valid email… / Pick a discipline from the list. / Add a link to your CV, starting with https://. / Use a full link… / Keep the note under 4,000 characters. / Please agree so we can keep your application. | strings:form.careers.err.* |

### 3.5 Job application: src/components/careers/application-form.tsx + src/modules/recruitment/{apply-actions,form-schema}.ts

| file:line | kind | string | target |
|---|---|---|---|
| src/components/careers/application-form.tsx:13 | label | Optional | strings:form.common.optional |
| src/components/careers/application-form.tsx:34-36 | success | Sent / Application received. | strings:form.apply.success.title |
| src/components/careers/application-form.tsx:39 | success | Thanks for applying for {role}. We read every application and reply either way. | strings:form.apply.success.body |
| src/components/careers/application-form.tsx:41 | success | Reference {ref} | strings:form.apply.success.reference |
| src/components/careers/application-form.tsx:47 | aria | Apply for {role} | strings:form.apply.aria |
| src/components/careers/application-form.tsx:49-50 | label | Full name / Email | strings:form.apply.name / form.common.email |
| src/components/careers/application-form.tsx:58 | label | I agree that shakilxvs may store my application to consider me for this role. Read the privacy notice | strings:form.apply.consent |
| src/components/careers/application-form.tsx:72 | button | Send application / Sending... / Uploading... | strings:form.apply.submit / form.common.sending / form.common.uploading |
| src/components/careers/application-form.tsx:199 | label | (up to {n} MB) | strings:form.apply.file_max |
| src/components/careers/application-form.tsx:273-276 | error | Use {kinds}. / Files can be up to {n} MB. / That file's contents don't match its type. / Uploading {file}... | strings:form.apply.upload.* |
| src/components/careers/application-form.tsx:285 | error | Could not start the upload. | strings:form.apply.upload.start_failed |
| src/components/careers/application-form.tsx:298 | error | The upload didn't go through. Try again. | strings:form.apply.upload.failed |
| src/components/careers/application-form.tsx:309 | success | {file} uploaded. Only the hiring team can open it. | strings:form.apply.upload.done |
| src/components/careers/application-form.tsx:340 | label | {kinds}, up to {n} MB. | strings:form.apply.file_hint |
| src/components/careers/application-form.tsx:344 | error | File uploads are not available right now. Send the application, then reply to our email with the file. | strings:form.apply.upload.unavailable |
| src/modules/recruitment/apply-actions.ts:33 | error | This role is no longer taking applications. | strings:form.apply.err.closed |
| src/modules/recruitment/apply-actions.ts:39 | error | Some answers need a look. | strings:form.common.err.fields |
| src/modules/recruitment/apply-actions.ts:45 | error | We already have applications from this email today. Reply to our email to add anything. | strings:form.apply.err.duplicate |
| src/modules/recruitment/apply-actions.ts:49 | error | A file didn't upload properly. / Upload the file again. | strings:form.apply.err.upload |
| src/modules/recruitment/form-schema.ts:56-58 | label | PDF or Word / JPG, PNG or WebP / PDF, Word, ZIP or an image (file kinds) | strings:form.apply.file_kinds.* |
| src/modules/recruitment/form-schema.ts:76-95 | label | Default questions: CV (PDF or Word, up to 10 MB. Only the hiring team can open it.) / Portfolio, GitHub or LinkedIn / Why this role? (A few lines is plenty.) | entity |
| src/modules/recruitment/form-schema.ts:122-204 | error | Field validation templates: Answer "{label}". / Keep "{label}" under {n} characters. / Use a valid email for… / Use a phone number like +880 1712 345678 for… / Use a full link starting with https:// for… / Use a date like 2027-01-15… / Use a number… / "{label}" is {min} or more / {max} or less / Pick an option… / Pick from the list… / Pick up to {n}… / Tick "{label}" to continue. / "{label}" is over {n} MB. / must be {kinds} / Add one file… / Add a file… | strings:form.apply.err.field.* |
| src/modules/recruitment/form-schema.ts:210-212 | error | Add your name. / Keep your name under 120 characters. / Add a valid email so we can reply. / Please agree so we can keep your application. | strings:form.apply.err.* |

### 3.6 Payment proof: src/app/(site)/pay/[ref]/pay-client.tsx + src/modules/payments/*

| file:line | kind | string | target |
|---|---|---|---|
| src/app/(site)/pay/[ref]/pay-client.tsx:27,34 | aria | Copy {label} / Copy {label}: | strings:pay.copy_aria |
| src/app/(site)/pay/[ref]/pay-client.tsx:38 | button | Copy / Copied | strings:ui.copy / ui.copied |
| src/app/(site)/pay/[ref]/pay-client.tsx:51 | aria | Payment methods | strings:pay.methods_aria |
| src/app/(site)/pay/[ref]/pay-client.tsx:77 | aria | Payment details | strings:pay.details_aria |
| src/app/(site)/pay/[ref]/pay-client.tsx:128 | error | Something went wrong. Please try again. | strings:form.common.err.generic |
| src/app/(site)/pay/[ref]/pay-client.tsx:131 | error | We couldn't reach the server. Check your connection and try again. | strings:form.common.err.network |
| src/app/(site)/pay/[ref]/pay-client.tsx:146 | aria | Upload payment proof | strings:form.proof.aria |
| src/app/(site)/pay/[ref]/pay-client.tsx:151 | label | Sent with | strings:form.proof.method |
| src/app/(site)/pay/[ref]/pay-client.tsx:163 | label | Amount sent ({currency}) | strings:form.proof.amount |
| src/app/(site)/pay/[ref]/pay-client.tsx:168 | label | Date sent | strings:form.proof.date |
| src/app/(site)/pay/[ref]/pay-client.tsx:174-176 | label | Transaction ID (fallback) / From your receipt or confirmation screen. | strings:form.proof.tx / tx_hint |
| src/app/(site)/pay/[ref]/pay-client.tsx:181 | label | Paid by (optional, if not you) | strings:form.proof.payer |
| src/app/(site)/pay/[ref]/pay-client.tsx:186-187 | label | Receipt or screenshot / PNG, JPG, WebP or PDF, up to 4 MB. Only we can see it. | strings:form.proof.file / file_hint |
| src/app/(site)/pay/[ref]/pay-client.tsx:189 | label | Selected: {file} | strings:form.proof.selected |
| src/app/(site)/pay/[ref]/pay-client.tsx:194 | label | Note (optional) | strings:form.proof.note |
| src/app/(site)/pay/[ref]/pay-client.tsx:202 | button | Send proof / Sending… | strings:form.proof.submit / form.common.sending |
| src/app/(site)/pay/[ref]/pay-client.tsx:205 | body | We check it against our account, then email you. Sending proof doesn't mark the invoice paid. | strings:form.proof.footnote |
| src/app/(site)/pay/[ref]/pay-client.tsx:218 | aria | Confirm billing email | strings:pay.gate.aria |
| src/app/(site)/pay/[ref]/pay-client.tsx:221 | label | Billing email | strings:pay.gate.label |
| src/app/(site)/pay/[ref]/pay-client.tsx:242 | button | Show invoice / Checking… | strings:pay.gate.submit / pay.gate.pending |
| src/app/(site)/pay/[ref]/pay-client.tsx:251 | button | Print or save PDF | strings:pay.print |
| src/modules/payments/public-actions.ts:21 | error | This pay link isn't valid. | strings:pay.gate.err.invalid |
| src/modules/payments/public-actions.ts:24,27 | error | That email doesn't match this invoice. | strings:pay.gate.err.mismatch |
| src/modules/payments/public-actions.ts:25 | error | Add the email this invoice was sent to. | strings:pay.gate.err.empty |
| src/modules/payments/public-schema.ts:5-13 | error | Pick how you paid. / Add the amount you sent. / Add the date you sent it. / Add the transaction ID from your receipt. / Keep it under 120 / 1,000 characters. | strings:form.proof.err.* |
| src/modules/payments/public-schema.ts:24,27 | error | The date can't be in the future. / That date is before this invoice was issued. | strings:form.proof.err.date_* |
| src/modules/payments/proof-file.ts:28-32 | error | Add a screenshot or PDF of the payment. / That file is over 4 MB. Try a smaller screenshot. / Use a PNG, JPG, WebP or PDF file. | strings:form.proof.err.file_* |
| src/modules/payments/status.ts:84-85 | error | This invoice is already paid. / This invoice is not open for payment. / We already have proof waiting for review. We'll be in touch soon. | strings:form.proof.err.state_* |
| src/modules/payments/status.ts:94-100 | option | Rejection reasons shown to clients: Not received yet / Amount differs / Proof unreadable / Other (+ client-facing explanations) | strings:pay.reject.* |

---

## 4. Shop (src/app/shop/** + src/modules/shop/*)

CMS target: shop chrome and page copy → `strings:shop.*` (or `section` if the shop home joins the page builder); products and drops → `entity`; order/status copy → `strings:shop.status.*`; "Opening soon" → `strings:shop.closed.*`.

| file:line | kind | string | target |
|---|---|---|---|
| src/app/shop/layout.tsx:22 | link | Skip to content | strings:a11y.skip_to_content |
| src/app/shop/layout.tsx:27 | aria | shakilxvs shop home | strings:shop.home_aria |
| src/app/shop/layout.tsx:29 | label | shop (wordmark suffix) | code — brand lockup |
| src/app/shop/layout.tsx:32 | aria | shakilxvs home | strings:nav.home_aria |
| src/app/shop/layout.tsx:36 | aria | Shop (nav) | strings:shop.nav_aria |
| src/app/shop/layout.tsx:40 | link | Track an order | strings:shop.nav.track |
| src/app/shop/layout.tsx:56 | body | shakilxvs · Cash on delivery across Bangladesh. Digital goods arrive by email. | strings:shop.footer.line |
| src/app/shop/layout.tsx:58-64 | link | shakilxvs.com / Privacy / Terms | strings:shop.footer.links |
| src/app/shop/page.tsx:13 | meta | Shop | strings:shop.meta_title |
| src/app/shop/page.tsx:14 | meta | Goods by shakilxvs, released in small Drops. Tees, shoes and digital files. Cash on delivery in… | strings:shop.meta_description |
| src/app/shop/page.tsx:25-26 | aria | Filter by Drop / Filter by type | strings:shop.filter.drop / filter.type |
| src/app/shop/page.tsx:33 | heading | Things we make, released in small Drops. | strings:shop.home.title |
| src/app/shop/page.tsx:35 | body | Designed in Dhaka. Pay cash when it arrives; digital files come by email. | strings:shop.home.lead |
| src/app/shop/page.tsx:43 | label | Sample | strings:ui.sample |
| src/app/shop/page.tsx:51 | link | Read the Drop | strings:shop.home.read_drop |
| src/app/shop/page.tsx:60 | heading | Everything | strings:shop.home.all_title |
| src/app/shop/page.tsx:74 | empty | Nothing matches that. Try another Drop or type. | strings:shop.home.empty_filter |
| src/app/shop/page.tsx:78 | empty | The first Drop is on its way. | strings:shop.home.empty |
| src/app/shop/[slug]/page.tsx:25 | meta | Not found | global:errors |
| src/app/shop/[slug]/page.tsx:29 | meta | {name} by shakilxvs. (fallback description) | strings:shop.product.meta_fallback |
| src/app/shop/[slug]/page.tsx:46-47 | aria | Breadcrumb / Shop | strings:shop.breadcrumb |
| src/app/shop/[slug]/page.tsx:62 | alt | {name}, photo {n} | strings:shop.product.photo_alt |
| src/app/shop/[slug]/page.tsx:73 | label | Sample | strings:ui.sample |
| src/app/shop/[slug]/page.tsx:78-82 | label | Was / Now (sale price) | strings:shop.price.was / price.now |
| src/app/shop/[slug]/page.tsx:95 | body | Free files arrive by email right away. Paid files arrive once payment is confirmed. | strings:shop.product.digital_note |
| src/app/shop/[slug]/page.tsx:96 | body | Cash on delivery. We call or message to confirm before we ship. | strings:shop.product.cod_note |
| src/app/shop/_components/buy-box.tsx:10 | status | Available / In stock / Only a few left / Sold out | strings:shop.stock.* |
| src/app/shop/_components/buy-box.tsx:13 | status | Only {n} left | strings:shop.stock.only_n |
| src/app/shop/_components/buy-box.tsx:49 | label | Size | strings:shop.option.size |
| src/app/shop/_components/buy-box.tsx:67,94 | label | (sold out) | strings:shop.option.sold_out |
| src/app/shop/_components/buy-box.tsx:76,101 | label | Colour / Colour: {name} | strings:shop.option.colour |
| src/app/shop/_components/buy-box.tsx:105 | status | Digital download, sent by email / Not available in this combination | strings:shop.option.digital / unavailable |
| src/app/shop/_components/buy-box.tsx:111 | label | Quantity | strings:shop.quantity |
| src/app/shop/_components/buy-box.tsx:122 | button | Add to cart / Sold out | strings:shop.add_to_cart / shop.stock.out |
| src/app/shop/_components/buy-box.tsx:128 | success | {item} is in your cart. View cart | strings:shop.added / shop.view_cart |
| src/app/shop/_components/cart-count.tsx:12 | aria | Cart, {n} item(s) / Cart, empty | strings:shop.cart_aria |
| src/app/shop/_components/cart-count.tsx:13 | link | Cart | strings:shop.nav.cart |
| src/app/shop/_components/opening-soon.tsx:9 | heading | Opening soon. | strings:shop.closed.title |
| src/app/shop/_components/opening-soon.tsx:11 | body | The shakilxvs shop isn't open yet. Check back later. | strings:shop.closed.lead |
| src/app/shop/_components/opening-soon.tsx:13 | link | Go to shakilxvs.com | strings:shop.closed.link |
| src/app/shop/_components/product-card.tsx:25 | label | Digital download | strings:shop.kind.digital_download |
| src/app/shop/_components/product-card.tsx:27 | label | Sample | strings:ui.sample |
| src/app/shop/_components/product-media.tsx:28 | placeholder | {name}, photo to come | strings:shop.product.photo_pending |
| src/app/shop/_components/shop-filter.tsx:67 | button | All | strings:filter.all |
| src/app/shop/cart/page.tsx:10 | meta | Cart / Your cart at the shakilxvs shop. | strings:shop.cart.meta |
| src/app/shop/cart/page.tsx:18 | heading | Cart | strings:shop.cart.title |
| src/app/shop/cart/cart-view.tsx:14 | empty | The shop is closed right now. | strings:shop.closed.inline |
| src/app/shop/cart/cart-view.tsx:19 | empty | Your cart is empty. | strings:shop.cart.empty |
| src/app/shop/cart/cart-view.tsx:21 | link | Back to the shop | strings:shop.back |
| src/app/shop/cart/cart-view.tsx:26 | status | Checking prices and stock… | strings:shop.cart.checking |
| src/app/shop/cart/cart-view.tsx:41,61 | label | Free / each | strings:shop.price.free / price.each |
| src/app/shop/cart/cart-view.tsx:47-52 | aria | Quantity of {name} / One less / One more | strings:shop.cart.qty_aria / less / more |
| src/app/shop/cart/cart-view.tsx:58 | button | Remove | strings:shop.cart.remove |
| src/app/shop/cart/cart-view.tsx:66 | aria | Order summary | strings:shop.summary_aria |
| src/app/shop/cart/cart-view.tsx:69-75 | label | Subtotal / Delivery / Chosen at checkout | strings:shop.summary.* |
| src/app/shop/cart/cart-view.tsx:80 | button | Checkout | strings:shop.cart.checkout |
| src/app/shop/cart/cart-view.tsx:82 | body | Pay cash when it arrives. / No payment needed for free files. | strings:shop.cart.pay_note |
| src/app/shop/cart/cart-view.tsx:91 | status | Your cart was updated: | strings:shop.cart.updated |
| src/app/shop/checkout/page.tsx:11 | meta | Checkout / Checkout at the shakilxvs shop. | strings:shop.checkout.meta |
| src/app/shop/checkout/page.tsx:19 | heading | Checkout | strings:shop.checkout.title |
| src/app/shop/checkout/checkout-form.tsx:56-67 | empty | The shop is closed right now. / Your cart is empty. / Back to the shop / Checking prices and stock… | strings:shop.closed.inline / shop.cart.* |
| src/app/shop/checkout/checkout-form.tsx:96 | link | Review your cart | strings:shop.checkout.review_cart |
| src/app/shop/checkout/checkout-form.tsx:101-105 | label | Contact / Full name / Phone (We call to confirm before shipping.) / Email (Your receipt and any downloads go here.) | strings:form.checkout.contact.* |
| src/app/shop/checkout/checkout-form.tsx:112-119 | label | Delivery address / Street address / Area (optional) / City / Postcode (optional) | strings:form.checkout.address.* |
| src/app/shop/checkout/checkout-form.tsx:124 | label | Delivery | strings:form.checkout.delivery |
| src/app/shop/checkout/checkout-form.tsx:147-155 | label | Payment / Nothing to pay / Cash on delivery / Pay on confirmation + 3 explanations | strings:form.checkout.payment.* |
| src/app/shop/checkout/checkout-form.tsx:161 | label | Order note (optional) | strings:form.checkout.note |
| src/app/shop/checkout/checkout-form.tsx:171-198 | label | Order summary / × {qty} / Free / Subtotal / Delivery / Choose a zone / Total | strings:shop.summary.* |
| src/app/shop/checkout/checkout-form.tsx:203 | button | Place order / Get it free / Placing order… | strings:form.checkout.submit / submit_free / pending |
| src/app/shop/checkout/checkout-form.tsx:206 | body | By ordering you agree to our terms. We use your details only for this order. | strings:form.checkout.terms |
| src/app/shop/orders/page.tsx:10 | meta | Track an order / Check the status of a shakilxvs shop order. | strings:shop.track.meta |
| src/app/shop/orders/page.tsx:18-20 | heading | Track an order / Use the order number from your confirmation email and the email or phone you ordered with. | strings:shop.track.title / track.lead |
| src/app/shop/orders/track-form.tsx:30 | error | That link has expired. Enter your details to see the order. | strings:shop.track.expired |
| src/app/shop/orders/track-form.tsx:37,57 | label | Order number / Email or phone | strings:form.track.ref / form.track.contact |
| src/app/shop/orders/track-form.tsx:43 | placeholder | SX-7K2P9QXA | strings:form.track.ref_placeholder |
| src/app/shop/orders/track-form.tsx:76 | button | Find my order / Looking… | strings:form.track.submit / pending |
| src/app/shop/orders/[ref]/page.tsx:17 | meta | Your order | strings:shop.order.meta_title |
| src/app/shop/orders/[ref]/page.tsx:41 | heading | Track an order | strings:shop.track.title |
| src/app/shop/orders/[ref]/page.tsx:60 | label | Order {ref} | strings:shop.order.label |
| src/app/shop/orders/[ref]/page.tsx:64 | success | Thanks, {first}. Your order is in. | strings:shop.order.thanks |
| src/app/shop/orders/[ref]/page.tsx:67 | body | We sent a confirmation to {email}. {status line} | strings:shop.order.sent_to |
| src/app/shop/orders/[ref]/page.tsx:73 | aria | Order progress | strings:shop.order.progress_aria |
| src/app/shop/orders/[ref]/page.tsx:85-92 | heading | Your downloads / Download … The link works for 7 days. | strings:shop.order.downloads.* |
| src/app/shop/orders/[ref]/page.tsx:101,118 | heading | Items / History | strings:shop.order.items / order.history |
| src/app/shop/orders/[ref]/page.tsx:130-148 | label | Order summary / Subtotal / Delivery, {zone} / Total / Payment: Paid / Free / Cash on delivery / Awaiting payment | strings:shop.summary.* / shop.payment.* |
| src/app/shop/orders/[ref]/page.tsx:153 | heading | Delivering to | strings:shop.order.address_title |
| src/app/shop/orders/[ref]/page.tsx:166 | link | Keep browsing | strings:shop.order.keep_browsing |
| src/app/shop/drops/[slug]/page.tsx:19 | meta | Not found | global:errors |
| src/app/shop/drops/[slug]/page.tsx:21-22 | meta | Drop {nn}: {name} / {name}, a Drop from the shakilxvs shop. | strings:shop.drop.meta |
| src/app/shop/drops/[slug]/page.tsx:39-40 | aria | Breadcrumb / Shop | strings:shop.breadcrumb |
| src/app/shop/drops/[slug]/page.tsx:48 | label | Sample | strings:ui.sample |
| src/app/shop/drops/[slug]/page.tsx:64 | heading | In {drop} | strings:shop.drop.items_title |
| src/app/shop/drops/[slug]/page.tsx:74 | empty | Nothing in this Drop yet. | strings:shop.drop.empty |
| src/modules/shop/display.ts:9-12 | status | Available / In stock / Only a few left / Sold out (duplicate of buy-box.tsx:10) | strings:shop.stock.* |
| src/modules/shop/display.ts:15 | label | Goods / Digital (product kinds) | strings:shop.kind.* |
| src/modules/shop/display.ts:19 | label | Free | strings:shop.price.free |
| src/modules/shop/display.ts:24 | status | {n} left | strings:shop.stock.n_left |
| src/modules/shop/display.ts:35-36 | meta | Opening soon / The shakilxvs shop is opening soon. | strings:shop.closed.meta |
| src/modules/shop/display.ts:49 | label | Drop {nn} | strings:shop.drop.number |
| src/modules/shop/status.ts:53-60 | label | Placed / Confirmed / Packed / Shipped / Delivered / Cancelled / Returned / Download ready | strings:shop.status.* |
| src/modules/shop/status.ts:65-72 | body | Status lines: We have your order and will confirm it soon. / Your order is confirmed. / … packed… / on its way / delivered. Enjoy it. / cancelled / returned / Your files are ready to download. | strings:shop.status_line.* |
| src/modules/shop/actions.ts:52 | error | The shop is closed right now. | strings:shop.closed.inline |
| src/modules/shop/actions.ts:55 | error | Something went wrong. Please try again. | strings:form.common.err.generic |
| src/modules/shop/actions.ts:59,108 | error | Some details need a look. | strings:form.common.err.fields |
| src/modules/shop/actions.ts:83-84 | error | Add the street address. / Add the city. | strings:form.checkout.err.address_* |
| src/modules/shop/actions.ts:104 | error | Order tracking is not available right now. | strings:shop.track.err.unavailable |
| src/modules/shop/actions.ts:110 | error | We couldn't find an order with those details. Check the number and the email or phone you used. | strings:shop.track.err.not_found |
| src/modules/shop/checkout-schema.ts:4-5 | error | Add {label}. / Keep it under {max} characters. | strings:form.checkout.err.required / too_long |
| src/modules/shop/checkout-schema.ts:13 | error | Add a phone number we can call, e.g. 01700 000000. | strings:form.checkout.err.phone |
| src/modules/shop/checkout-schema.ts:14 | error | Add a valid email: your receipt and any downloads go there. | strings:form.checkout.err.email |
| src/modules/shop/checkout-schema.ts:28 | error | Your cart could not be read. Reload the page. | strings:shop.cart.err.unreadable |
| src/modules/shop/checkout-schema.ts:32 | error | Your cart is empty. | strings:shop.cart.empty |
| src/modules/shop/checkout-schema.ts:39-40 | error | Use the order number from your email, like SX-7K2P9QXA. / Add the email or phone number you ordered with. | strings:form.track.err.* |
| src/modules/shop/cart.ts:72-84 | status | An item is no longer available and was removed. / {name} sold out and was removed. / Only {n} of {name} left, so the quantity was lowered. | strings:shop.cart.change.* |
| src/modules/shop/orders.ts:35-48 | error | Your cart changed. Please check it and try again. / Your cart is empty. / Add a delivery address. / Choose a delivery area. / The total changed since you opened checkout… | strings:form.checkout.err.* |
| src/modules/shop/orders.ts:97-98 | body | Order placed. Free. / Order placed. Cash on delivery. / Order placed. Awaiting payment. / Free download: access granted. (order history notes, shown on order page) | strings:shop.history.* |
| src/modules/shop/orders.ts:144 | error | Not enough stock for {name} ({variant}): {n} left. | strings:form.checkout.err.stock |
| src/modules/shop/orders.ts:209-211 | body | Cash collected. / Payment confirmed. / Access granted. (history notes) | strings:shop.history.* |
| src/modules/shop/money.ts:3 | option | BDT / USD / EUR / GBP | code — currency codes |

---

## 5. Errors

CMS target: `global:errors` (404 and generic error page copy). Gap: there is **no `error.tsx` or `global-error.tsx`** in `src/app`, so runtime errors show the Next.js default page; a CMS-driven 500 page needs a new `error.tsx` (with a hard-coded fallback, since the DB may be the thing that failed).

| file:line | kind | string | target |
|---|---|---|---|
| src/app/not-found.tsx:7 | meta | Page not found | global:errors |
| src/app/not-found.tsx:12-15 | link | Suggested: Services / Work / Insights / Contact | global:errors |
| src/app/not-found.tsx:28-31 | heading | This page / is not here. | global:errors |
| src/app/not-found.tsx:34 | body | It may have moved, or the link has a typo. These are a good place to start. | global:errors |
| src/app/not-found.tsx:35 | aria | Suggested pages | global:errors |
| src/app/not-found.tsx:37 | button | Back home | global:errors |
| (none) error.tsx / global-error.tsx | — | missing: no 500 copy exists | global:errors |

---

## 6. Emails (shared layout, footer, brand)

CMS target: footer brand line, unsubscribe line and fallback-link text → `global:footer` (email variant) or `strings:email.*`; colours → `theme` (email needs plain hex, so the CMS theme must export resolved hex for email); per-template footer notes → `strings:email.footer.<template>`. Per-template body copy and subjects are outside this audit's scope.

| file:line | kind | string | target |
|---|---|---|---|
| emails/_components/layout.tsx:48 | alt | shakilxvs home (logo) | strings:email.logo_alt |
| emails/_components/layout.tsx:53 | body | shakilxvs (header wordmark) | code — brand wordmark |
| emails/_components/layout.tsx | body | Unsubscribe · Privacy (wording editable in Shared footer) | strings:email.unsubscribe_line |
| emails/_components/layout.tsx:92 | body | shakilxvs · A product and technology studio · {domain} | global:footer |
| emails/_components/layout.tsx:149 | body | If the button doesn't work, paste this link into your browser: | strings:email.button_fallback |
| emails/_components/brand.ts:3-11 | token | Light: ink #14112B, violet #5B4BC8, paper #FAF8FF, white #FFFFFF, muted #5E5A78, line #E6E1F5, tint #EFECFB | theme |
| emails/_components/brand.ts:16-23 | token | Dark: paper #0F0D20, card #1C1838, ink #F3F1FF, muted #C4BFDD, line #2E2950, tint #25204A, link #B9AFFF, violet #9D90F2 | theme |
| emails/_components/brand.ts:45-46 | token | fontStack: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, Helvetica, Arial, sans-serif | theme |
| emails/_components/brand.ts:56 | fact | https://shakilxvs.com (fallback origin) | code — deploy config |
| emails/_components/brand.ts:61 | fact | /icons/icon-192.png (logo) | code — asset path |
| emails/_components/layout.tsx:63-69 | token | card radius 14px, padding 32px 28px, 3px violet rule | theme |
| emails/application-received.tsx:15, application-status.tsx:38, interview-invite.tsx:24 | body | You're getting this because you applied on shakilxvs.com/careers. | strings:email.footer.applicant |
| emails/inquiry-received.tsx:16 | body | You're getting this because you sent a project brief on shakilxvs.com. | strings:email.footer.inquiry |
| emails/inquiry-alert.tsx:23 | body | Admin alert. Reply to this email to answer the client directly. | strings:email.footer.inquiry_alert |
| emails/invoice-issued.tsx:24, invoice-reminder.tsx:18, payment-proof-received.tsx:17, payment-proof-rejected.tsx:18 | body | You're getting this because you're a shakilxvs client. | strings:email.footer.client |
| emails/payment-receipt.tsx:22 | body | Keep this email for your records. | strings:email.footer.receipt |
| emails/payment-proof-alert.tsx:22 | body | Admin alert. The invoice stays unpaid until you confirm the money has arrived. | strings:email.footer.proof_alert |
| emails/magic-link.tsx:14 | body | You're getting this because someone asked for a sign-in link for this address. | strings:email.footer.magic_link |
| emails/password-reset.tsx:13 | body | You're getting this because someone asked to reset the password for this address. | strings:email.footer.password_reset |
| emails/security-alert.tsx:33, totp-enabled.tsx:17 | body | Security notice. We send these for every change to how you sign in. | strings:email.footer.security |
| emails/offer.tsx:20 | body | You're getting this because you interviewed with shakilxvs. | strings:email.footer.offer |
| emails/team-invite.tsx:17 | body | You're getting this because a shakilxvs admin invited this address. | strings:email.footer.invite |
| emails/subscribe-confirm.tsx:16 | body | You're getting this because this address was entered to receive shakilxvs updates. | strings:email.footer.subscribe |
| emails/shop-order-placed.tsx:26, shop-order-status.tsx:16 | body | You're getting this because you placed an order in the shakilxvs shop. | strings:email.footer.shop_order |
| emails/shop-download-ready.tsx:21 | body | You're getting this because you ordered a digital product in the shakilxvs shop. | strings:email.footer.shop_download |
| emails/announcement.tsx:21 | body | footerNote = audienceNote (per broadcast) | entity |
| emails/work-activity.tsx:18 | body | Owner activity alert. Turn these off in Work settings. | strings:email.footer.work_activity |
| emails/work-deadline-digest.tsx:20 | body | Private owner reminder. Time zone: {tz}. | strings:email.footer.work_digest |
| emails/work-comment.tsx:14 | body | You're getting this because you're on this task. | strings:email.footer.work_comment |
| emails/work-task-assigned.tsx:15 | body | You're getting this because you use shakilxvs Work. | strings:email.footer.work |
| emails/work-task-update.tsx:29 | body | You're getting this because your address is on the {business} notification list. | strings:email.footer.work_update |

---

## 7. Theme tokens

CMS target: `theme token` for every row. `--mix` and motion tokens could stay `code` but are listed for completeness. Dark values are declared twice (`:root[data-theme="dark"]` at globals.css:54-78 and the `prefers-color-scheme` fallback at :81-106); a CMS theme must write both (or generate them from one source).

### 7.1 Colours: src/app/globals.css

| file:line | kind | token | light (:root, 11-51) | dark (:root[data-theme=dark] 54-78, duplicated 81-106) | target |
|---|---|---|---|---|---|
| src/app/globals.css:13 | token | --bg | #faf8ff | #0f0d20 | theme |
| src/app/globals.css:14 | token | --bg2 | #f1eefb | #17142e | theme |
| src/app/globals.css:15 | token | --surface | #ffffff | #1c1838 | theme |
| src/app/globals.css:16 | token | --ink | #14112b | #f3f1ff | theme |
| src/app/globals.css:17 | token | --ink2 | #4a4566 | #c4bfdd | theme |
| src/app/globals.css:18 | token | --ink3 | #625c7e | #a49ec2 | theme |
| src/app/globals.css:19 | token | --line | #ddd8ee | #2e2950 | theme |
| src/app/globals.css:20 | token | --accent | #5b4bc8 | #9d90f2 | theme |
| src/app/globals.css:21 | token | --accent-ink | #ffffff | #14112b | theme |
| src/app/globals.css:22 | token | --accent-soft | #ece8ff | #25204a | theme |
| src/app/globals.css:23 | token | --thread | #6a5acd | #9d90f2 | theme |
| src/app/globals.css:24 | token | --ok | #1f7a4d | #6fd3a0 | theme |
| src/app/globals.css:25 | token | --warn | #8a5200 | #f2b866 | theme |
| src/app/globals.css:26 | token | --danger | #b3261e | #ff8a80 | theme |
| src/app/globals.css:27 | token | --tint | #efebff | #25214c | theme |
| src/app/globals.css:28 | token | --deep | #14112b | #07061a | theme |
| src/app/globals.css:29 | token | --deep2 | #1f1b3f | #15122e | theme |
| src/app/globals.css:30 | token | --on-deep | #f5f3ff | (inherits light) | theme |
| src/app/globals.css:31 | token | --on-deep2 | #c9c3e6 | (inherits light) | theme |
| src/app/globals.css:32 | token | --deep-line | #3a3466 | #2e2950 | theme |
| src/app/globals.css:33 | token | --lilac | #9d90f2 | (inherits light) | theme |
| src/app/globals.css:34 | token | --edge | transparent | #2e2950 | theme |
| src/app/globals.css:37 | token | --p1 (pastel, practice 1) | #e0b0ff | (inherits) | theme |
| src/app/globals.css:38 | token | --p2 | #f7d9bc | (inherits) | theme |
| src/app/globals.css:39 | token | --p3 | #a8c3bc | (inherits) | theme |
| src/app/globals.css:40 | token | --p4 | #adebb3 | (inherits) | theme |
| src/app/globals.css:41 | token | --p5 | #ffffc5 | (inherits) | theme |
| src/app/globals.css:42 | token | --p6 | #ffb5c0 | (inherits) | theme |
| src/app/globals.css:43 | token | --mix (pastel mix strength) | 72% | 17% | theme |

### 7.2 Radius, shadow, motion: src/app/globals.css

| file:line | kind | token | value | target |
|---|---|---|---|---|
| src/app/globals.css:44 | token | --r1 | 12px | theme |
| src/app/globals.css:45 | token | --r2 | 20px | theme |
| src/app/globals.css:46 | token | --r3 | 28px | theme |
| src/app/globals.css:47 | token | --r4 | 40px | theme |
| src/app/globals.css:35 | token | --sh1 | light: 0 1px 2px rgba(20,17,43,.06), 0 10px 30px -8px rgba(20,17,43,.14); dark (75): 0 1px 2px rgba(0,0,0,.4), 0 12px 30px -10px rgba(0,0,0,.6) | theme |
| src/app/globals.css:36 | token | --sh2 | light: 0 40px 90px -30px rgba(10,8,30,.55); dark (76): 0 40px 90px -30px rgba(0,0,0,.8) | theme |
| src/app/globals.css:48 | token | --ease | cubic-bezier(0.2, 0.7, 0.1, 1) | code — motion system |
| src/app/globals.css:49-51 | token | --d1 / --d2 / --d3 | 160ms / 240ms / 850ms | code — motion system |
| src/app/globals.css:158-159 | token | body font-size / line-height | 17px / 1.6 | theme |
| src/app/globals.css:168-171 | token | :focus-visible outline | 3px solid var(--accent), offset 3px, radius 6px | code — a11y |

### 7.3 Tailwind v4 mapping: src/app/globals.css `@theme inline` (110-147)

| file:line | kind | token | value | target |
|---|---|---|---|---|
| src/app/globals.css:111-137 | token | --color-{bg,bg2,surface,ink,ink2,ink3,line,accent,accent-ink,accent-soft,thread,ok,warn,danger,tint,deep,deep2,on-deep,on-deep2,deep-line,lilac,p1..p6} | var(--…) aliases | code — Tailwind mapping (follows the raw tokens) |
| src/app/globals.css:138 | token | --font-sans | var(--font-inter), system-ui, sans-serif | theme |
| src/app/globals.css:139 | token | --font-display | var(--font-sora), var(--font-inter), system-ui, sans-serif | theme |
| src/app/globals.css:140-143 | token | --radius-r1..r4 | var(--r1..r4) | code — Tailwind mapping |
| src/app/globals.css:144-145 | token | --shadow-sh1 / --shadow-sh2 | var(--sh1/--sh2) | code — Tailwind mapping |
| src/app/globals.css:146 | token | --ease-brand | var(--ease) | code — Tailwind mapping |

### 7.4 Fonts: next/font

Fonts are loaded at build time by `next/font/google`; switching families from the CMS needs a fixed shortlist of pre-loaded families (a runtime-picked Google font cannot be self-hosted by `next/font`).

| file:line | kind | token | value | target |
|---|---|---|---|---|
| src/app/layout.tsx:2,7 | token | Sora → --font-sora (display) | subsets latin, display swap | theme |
| src/app/layout.tsx:2,8 | token | Inter → --font-inter (body) | subsets latin, display swap | theme |
| src/lib/seo/og.tsx:55 | token | OG image font: Sora | bundled for ImageResponse | theme |
| emails/_components/brand.ts:45 | token | email fontStack (system stack incl. Inter) | see section 6 | theme |

### 7.5 Hard-coded colours outside the token block (brief)

| file:line | kind | value | context | target |
|---|---|---|---|---|
| src/app/layout.tsx:20-21 | token | #FAF8FF / #0F0D20 | viewport themeColor (= --bg light/dark) | theme |
| src/app/manifest.ts:10-11 | token | #FAF8FF / #14112B | manifest background/theme colour | theme |
| src/lib/seo/og.tsx:9 | token | #E0B0FF #F7D9BC #A8C3BC #ADEBB3 #FFFFC5 #FFB5C0 | OG pastels (= --p1..p6) | theme |
| src/lib/seo/og.tsx:25,35,48 | token | #FAF8FF / #14112B | OG background, ink, mark | theme |
| src/lib/seo/og.tsx:40 | token | rgba(255,255,255,0.7) | OG kicker chip | theme |
| src/app/globals.css:277,280 | token | #14112b / #ffffff | `.bl` lilac button text and hover bg | theme |
| src/app/globals.css:555,559 | token | rgba(31,122,77,.1) / rgba(180,110,0,.14) | `.p-ok` / `.p-w` pill tints (ok/warn at alpha) | theme |
| src/app/globals.css:823 | token | #14112b | `.phn` phone mock bezel | code — mock styling |
| src/components/site/newsletter-form.tsx:54 | token | #FFB4AB | newsletter error text on dark footer | theme |
| src/app/shop/shop.module.css:653 | token | #b42318 | fallback for var(--danger) | theme |
| src/app/(site)/contact/contact.module.css:211 | token | rgba(179,38,30,.1) | error tint (= --danger at alpha) | theme |
| src/app/(site)/log/log.module.css:127-128 | token | rgba(20,17,43,.78) / #ffffff | media overlay chip | theme |
| src/app/(site)/log/log.module.css:187 | token | rgba(157,144,242,.18) | lilac tint (= --lilac at alpha) | theme |
| src/app/(site)/log/log.module.css:238 | token | #000000 | video letterbox background | code — media backdrop |

---

## 8. Findings worth acting on

1. **Contact email is read from three places.** `site_settings.contactEmail` exists, but the footer hard-codes `hey@shakilxvs.com` (site-footer.tsx:57-60), and contact, pay, pay/[ref], privacy, terms, careers apply, services/[slug], team, team/[handle], the CTA panel and llms.txt read `SITE.email` from `src/lib/site.ts`. Route all of them through `global:contact`.
2. **Footer services column duplicates practice names** (site-footer.tsx:22-27). A renamed or new practice will not appear. Build it from the `services` entity.
3. **Service extras never touch the DB.** `getServiceExtras()` returns the `PROCESS`, `FAQS` and `ADVISORY` code constants even when `CONTENT_SOURCE=db`. The same goes for `HIRING_STEPS` and `APPLICATION_PIPELINE` (recruitment), `DISCIPLINES` (people) and `DEPARTMENTS` (recruitment).
4. **No `error.tsx` / `global-error.tsx`.** A CMS-editable 500 page needs a new file with a built-in fallback.
5. **Repeated microcopy.** These strings each appear several times and should share one key: "Start a project", "See our work", "Sample", "min read", "All" (filters), "Tags", "(opens in a new tab)", "Something went wrong. Please try again.", "Some answers need a look." / "Some details need a look.", "Your cart is empty.", "The shop is closed right now.", and the stock labels (buy-box.tsx:10 duplicates display.ts:9-12).
6. **Dark tokens are declared twice** (globals.css:54-78 and :81-106). A theme editor must write both, or generate both from one source.
7. **Brand hex is hard-coded outside globals.css.** OG images, the manifest, viewport themeColor and email `brand.ts` all repeat the palette. A CMS theme change will not reach them unless they read resolved theme values.
8. **The "Legal" pages are draft copy** ("Draft, needs legal review"). Terms has an unfilled governing-law placeholder (terms/page.tsx:81).
