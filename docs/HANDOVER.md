# shakilxvs.com: developer handover

For whoever maintains shakilxvs.com next. It describes the code on `next` as of the launch (2026-12-22, PR #20 `next` → `main`). The owner's own guide is [OWNER-GUIDE.md](OWNER-GUIDE.md).

Other docs in this folder: [QA-ADMIN.md](QA-ADMIN.md), [QA-PUBLIC.md](QA-PUBLIC.md) and [CMS-AUDIT.md](CMS-AUDIT.md). Local setup is also in [../DEVELOPING.md](../DEVELOPING.md). The planning docs (master plan, decisions, deployment, launch runbook, XVSTask migration) live outside the repo, in the owner's project folder `docs/`.

Ground rules that still apply:
- The brand is always lowercase **shakilxvs**.
- Never print or commit secret values. Env var **names** only.
- Never touch **Dais** (the owner's other project). Its DNS records sit in the same Cloudflare account.
- Never delete XVSTask (Render `taskxvs`) or its database. Suspend only.
- No paid service without the owner's approval.

---

## 1. Architecture

One Next.js app (App Router, React 19, TypeScript) on Vercel. One Postgres database (Neon) through Drizzle. Everything runs on free tiers.

| Layer | What |
|---|---|
| Framework | Next.js 16, React 19, Tailwind 4, Node 24 (`package.json` engines, `.nvmrc`) |
| Data | Neon Postgres + Drizzle ORM. Locally: PGlite (`.data/pglite`), no cloud needed |
| Auth | Better Auth: email + password, TOTP 2FA, magic link (clients), optional Google (team) |
| Email | Resend + React Email templates (`emails/`) |
| Media | Cloudinary (signed direct uploads; private `authenticated` assets for payment proofs and shop downloads) |
| Bot check | Vercel BotID on production POSTs; Cloudflare Turnstile if its keys are set |
| AI assistant | BM25 site search; optional free model (Cloudflare Workers AI, Vercel AI Gateway or any OpenAI-style API) |

Request flow:
- **Public pages** are static/ISR. They read the CMS tables when `DATABASE_URL` is set, else the typed seed files. A DB read error falls back to the seed and logs `content.db_read_failed` (D-016).
- **Saving in admin** writes through a server action (`requireAdmin()` + Zod + `audit_log`), then revalidates the content tags and `/`, so every public page rebuilds on its next visit.
- **`src/proxy.ts`** (Next's middleware) runs only on dynamic areas. It sets the per-request nonce CSP there, rewrites the `shop.` host to `/shop/*`, and sends `/shop` to `NEXT_PUBLIC_SHOP_URL` once that is set.

### Folder map

```
src/
  app/                 routes
    (site)/            public pages: /, services, work, insights, log, about, team, careers, contact, pay, privacy, terms, [slug] custom pages
    (auth)/            sign-in, two-factor, forgot/reset-password, join (team invite), join/client (portal invite)
    admin/             owner console (admin role + allow-list + TOTP)
    hub/               team hub: dashboard, profile
    portal/            client portal: invoices, pay links, projects
    shop/              shop pages (served on shop.shakilxvs.com via the proxy)
    account/           2FA setup
    api/               route handlers: auth, cron, webhooks, uploads/signing, assistant, CSV exports
    projects/[slug]/   legacy /projects/* redirects
    sitemap.ts, robots.ts, llms.txt/, og.png/
  modules/<domain>/    domain logic: queries, actions, schema, seed content
                       admin, assistant, audit, blog, content, email, forms, inquiries, legacy-import, log,
                       media, payments, people, portal, projects, recruitment, services, settings, shop,
                       showcase, site (page builder, globals, strings, theme)
  lib/
    auth/              Better Auth config, guards (requireRole/requireAdmin), roles rule
    db/                client, migrator, preview/prod setup, schema/ (auth, content, public, site)
    email/             send, queue, caps
    security/          CSP builder, allowed embed hosts
    theme/, seo/, copy/, legacy-redirects.ts, site-url.ts
  components/          admin/, site/, ui/, forms/, careers/, auth/, brand/, seo/, …
  env.ts               Zod env schema (read on first use, never at import)
  proxy.ts             route guard, nonce CSP, shop host rewrite
  instrumentation-client.ts   BotID client (production only)
emails/                React Email templates
drizzle/               SQL migrations 0000–0029 + meta/
scripts/               vercel-build, db-migrate, db-seed, db-local, grant-admin, legacy-import, e2e-db
tests/                 unit/ (Vitest, incl. PGlite integration), e2e/ (Playwright), fixtures/
```

Main admin areas (sidebar in `src/components/admin/nav.ts`): Inquiries, Payments (+ invoices), Clients, Email, Pages, Site, Texts, Theme, Services, **Case studies** (`/admin/projects`), Insights (`/admin/posts`), LogBook, Testimonials, Logos, Team (`/admin/people`), Careers (`/admin/jobs`), Shop, Applications, Forms, Announcements, Assistant, Media, Audit log, System, Settings.

---

## 2. Services and hosting

| Service | Name | Used for |
|---|---|---|
| GitHub | `shakilxvs/shakilxvs` | Code. CI in `.github/workflows/ci.yml` |
| Vercel | project `shakilxvs` (team `shakilxvs`, Hobby) | Hosting, Preview + Production, the daily cron |
| Neon | project `shakilxvs-platform` | Postgres. Production uses the `production` branch via the Vercel integration; previews get a branch per git branch |
| Cloudinary | cloud `shakilxvs` (renamed from `dot2ulzin`, D-021) | Images, CVs, member photos, payment proofs, shop files |
| Resend | domain `shakilxvs.com` | All email (free tier: 100/day, 3,000/month) |
| Cloudflare | `shakilxvs.com` zone | DNS. **Also hosts Dais: don't touch its records.** Optional: Workers AI for the assistant, Turnstile, a Worker cron for Work |
| Firebase | legacy project | The old site's backend. Read only by the one-time `legacy:import`. Remove its config after a stable week (D-006) |
| Render | `taskxvs` | XVSTask (old task tool), still running. Its data was copied into this app on 2026-12-22 and removed again by migration `0026_drop_task_data` (D-024, D-025); the source stays in the XVSTask Neon project. Suspend only, never delete |

Domains: `shakilxvs.com` → Vercel Production. `shop.shakilxvs.com` is **not set up yet** (see §9). `task.shakilxvs.com` still points at XVSTask.

---

## 3. Environment variables (names only)

Set in **Vercel → shakilxvs → Settings → Environment Variables**, per environment. Locally, put them in `.env.local` (git-ignored); `.env.example` lists them. CI (GitHub Actions) has **none** on purpose: the build must not need them. Check what's set with `vercel env ls --scope shakilxvs`.

The server schema is `src/env.ts`. On a deployed runtime, `DATABASE_URL`, `BETTER_AUTH_SECRET` and `ADMIN_EMAILS` are required, plus `RESEND_API_KEY` on Production. A missing one fails with an error naming the variable.

| Name | Where | Notes |
|---|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Vercel (Neon integration) | Pooled URL is what the app uses |
| `BETTER_AUTH_SECRET` | Vercel, per env | 32+ chars, different per environment |
| `BETTER_AUTH_URL` | Vercel Production | `https://shakilxvs.com`. Production defaults to it anyway |
| `ADMIN_EMAILS` | Vercel | Comma-separated admin allow-list |
| `RESEND_API_KEY` | Vercel | Without it nothing is sent |
| `RESEND_WEBHOOK_SECRET` | Vercel Production | `whsec_…`. **Not set yet**: webhook answers 503, statuses stay "sent" |
| `EMAIL_FROM` | optional | Default `shakilxvs <hey@shakilxvs.com>` |
| `CRON_SECRET` | Vercel | 16+ chars. Without it `/api/cron/email-queue` refuses every call |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Vercel | Signed uploads, private proofs/downloads |
| `CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | optional | Default `shakilxvs` |
| `CLOUDINARY_UPLOAD_FOLDER` | optional | Default `site` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | optional | Without them, production forms use BotID |
| `NEXT_PUBLIC_SHOP_URL` | Production, only when the shop opens | `https://shop.shakilxvs.com` |
| `NEXT_PUBLIC_SITE_URL` | optional | Overrides the site origin. Production is pinned to `https://shakilxvs.com` without it |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional | Google sign-in for team members. Never for admins |
| `ASSISTANT_PROVIDER`, `ASSISTANT_MODEL`, `CLOUDFLARE_AI_ACCOUNT_ID`, `CLOUDFLARE_AI_API_TOKEN`, `ASSISTANT_BASE_URL`, `ASSISTANT_API_KEY` | optional | Assistant model. Unset = site search only. `AI_GATEWAY_API_KEY` is for local dev only |
| `PORTFOLIO_SUBDOMAINS` | Production, only when portfolio subdomains go live | `on` = member pages at `<name>.shakilxvs.com` (§9a). Unset = `shakilxvs.com/u/<name>` |
| `PROD_DB_SETUP` | optional | `0` skips the production DB setup on build |
| `LEGACY_IMPORT_ON_BUILD` | Production | One-time Firestore import trigger. Now `done`, so it no longer runs |
| `FIREBASE_ADMIN_KEY` | Production (legacy) | Service account JSON, read only by the legacy import |
| `LEGACY_IMPORT_CONFIRM`, `FIREBASE_SERVICE_ACCOUNT` | local, for `legacy:import` only | |

**Never on Production:** `EMAIL_PREVIEW_LINKS`, `EMAIL_SINK`, `CONTENT_SOURCE`, `PGLITE_DIR`, `ADMIN_PASSWORD`.

No longer read by the app since Tasks was removed (D-024): `XVSTASK_DATABASE_URL`, `WORK_MIGRATE_ON_BUILD`, `WORK_CRON_SECRET`. Remove them from Vercel when convenient.

Legacy-only names still on Production (`NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_ADMIN_EMAIL`, `NEXT_PUBLIC_EMAILJS_*`, `PORTAL_JWT_SECRET`) are unused by the new app. Remove them together with the Firebase config once the owner agrees.

---

## 4. Build and deploy flow

Vercel runs `npm run vercel-build` (`scripts/vercel-build.ts`), not `build`:

1. **Preview** with a usable `DATABASE_URL`: migrate (Neon serverless driver), seed (insert-missing by slug/handle, never overwrites admin edits), make sure every `ADMIN_EMAILS` address exists as an admin **with no password**, then `next build`. Logged as `[preview-db]`. Any failure stops the build.
2. **Production** (D-023): the same idempotent setup, logged as `[prod-db]`, so the production DB URL never leaves Vercel. Migrations are forward-only. Opt out with `PROD_DB_SETUP=0`.
3. **One-time legacy import** (production only): runs `legacy-import.ts --confirm --rewrite-stored` only while `LEGACY_IMPORT_ON_BUILD=LEGACY-IMPORT`. It ran once at launch (304 legacy records) and the variable is now `done`. Re-runs are no-ops anyway.
4. Without a database (CI, local), it goes straight to `next build`. The build needs no secrets.

New admins get no password: they set one at `/forgot-password` (D-017), then set up TOTP.

---

## 5. Database: migrations and seeding

- Schema: `src/lib/db/schema/*`. The old `work` schema (XVSTask copy) was dropped by `0026_drop_task_data` (D-025).
- Migrations: `drizzle/0000_init` … `0015_job_offer_social_media` (adds `jobs.offer`, then inserts the Social Media & Marketing role and its form: a forward, idempotent data migration), `0016_home_content` (home content refresh: concept projects featured, picked testimonial, sample logo marks; data only), `0017_email_composer` (email signatures, drafts and saved templates, `scheduled`/`cancelled` log statuses, `email_log.recipient_count`; idempotent), `0018_sample_parity` (adds `people.sample`, hides the retired `[Team member]` slots, turns Show sample content on, adds the About team and Work testimonials sections, fixes the careers hub greeting; forward, idempotent), `0019_content_models` (project fields `role`, `challenges`, `solutions`, `gallery`, `repo_url`, `project_state`, `related_services`; service fields `category`, `image`, `faqs`, `related_projects`; then archives the published legacy "… Shopify Store" case studies, rule shared with `src/modules/projects/retired.ts`; idempotent, nothing deleted), `0020_contact_social` (inquiry types `client_support` and `project_support`, plus the Social presence block appended to the contact page; idempotent data step), `0022_directive_small` (data only: "ShakilXVS" → "shakilxvs" in LogBook and media alt texts; idempotent), `0023_portfolios` (member portfolios), `0024_careers_builder` (form field types dropdown, yes/no, rating and heading; `jobs.description`; CV help no longer repeats the file types; idempotent), `0027_public_no_sample_marks` (renames the seeded sample LogBook and shop slugs, drops their "this is a sample" copy, and rewrites the old careers hub-card tag and home-tab example.com captions in stored pages; data only, forward, idempotent), `0028_form_kinds` (form field types address, money and text block; `forms.template` for reusable form templates; idempotent), `0029_no_concept_marks` (plain slugs for the six studio explorations, with 301s in `src/lib/legacy-redirects.ts`; clears a "concept" client, swaps their "Concept." opening for "A studio exploration.", follows the rename in stored links and related projects, rewords the home work lead; data only, forward, idempotent), `0031_studio_build_tag` (project fields `studio_tag` and `show_studio_tag` for the "Studio build" tag on projects without a client, see `studioTagOf` in `src/modules/projects/types.ts`; moves the old built-in /work intro and search description to the honest copy where still unchanged; forward, idempotent), `0034_honest_roles_logos` (the six fictional sample roles move to drafts where still as seeded and never saved in the admin; the "Worked with" wall is switched off where it still shows only the seeded sample logos, and those marks are hidden; `site_settings.show_client_logos` now defaults to off; forward, idempotent). Make a new one with `npm run db:generate` and review the SQL in the PR.
- **Migration numbering trap:** Drizzle orders by the journal timestamp. If a PR preview applied a migration to a shared or per-branch DB and the migration is later renumbered on rebase, that preview DB breaks. Fix by resetting that Neon preview branch from its parent. Don't let a PR deploy a preview until its migration number is final.
- Seed: `npm run db:seed` inserts missing rows only. `--force` resets seeded rows to the seed values. A remote DB needs `--confirm`.
- By hand against a remote DB: `npm run db:migrate -- --confirm`, `npm run db:seed -- --confirm`, `npm run admin:grant -- <email>`. Not normally needed: the build does it.
- No hard deletes for content: archive instead (D-016).
- **Sample content (one rule).** "Published" in the admin always means on the live site. Sample items (team members, roles, LogBook posts, shop products and Drops) are ordinary published rows with `sample = true`. `site_settings.show_placeholders` (Settings → Show sample content, default on) shows or hides them on every deployment, production included: read it with `getShowSamples()`. `getShowPlaceholders()` (labelled bracket slots, draft tags) is retired and always false. **No public mark:** the sample flag and the Concept tag show only in the admin; public pages, slugs, alt text, JSON-LD, `llms.txt` and the assistant index never say sample, placeholder or concept (`tests/e2e/public-no-sample.spec.ts` crawls every public page). Old `concept-` slugs 301 to plain ones. Counts: `src/modules/samples/live.ts` (dashboard) must equal the public read API (`tests/unit/sample-parity.integration.test.ts`). Admin markers: `src/components/admin/samples.tsx`. "Remove all samples" archives sample posts, roles and shop items and hides sample people; nothing is deleted.

---

## 6. Running locally

```bash
npm install
npm run db:local          # migrate PGlite in .data/pglite
npm run db:seed
ADMIN_EMAILS=you@example.com npm run admin:grant -- you@example.com
CONTENT_SOURCE=db ADMIN_EMAILS=you@example.com npm run dev
```

- No cloud services needed. Without `RESEND_API_KEY`, the dev server logs the template name and any sign-in link instead of sending.
- PGlite allows one process per folder: stop `dev` before `db:local` or `admin:grant`.
- `npm run email` previews the email templates on port 3001.
- **Email composer** (`/admin/email/compose`, `_composer/`): To/Cc/Bcc to any address (max 50 in all), subject and preview text, a rich editor whose body is stored as JSON blocks (`src/modules/email/rich.ts`, validated and rendered on the server, pictures only from our Cloudinary library), signatures (`/admin/email/signatures`), saved templates (Templates → Your templates), attachments from the media library (≤10 files, ≤25 MB, public files only), drafts, send test to me, and scheduling up to 30 days ahead through Resend `scheduled_at` (cancel from the Scheduled list; not with attachments). Every recipient counts toward the 100/day cap. Every email uses the shared layout in `emails/_components/layout.tsx` (company details and socials from site settings). Email → Templates → Shared footer has switches (tagline, address, contact email, phone, social links) that leave a line out of emails only; they are stored as `"off"` in the `_layout` email text and applied in `loadEmailBrand` (`src/modules/email/footer.ts`). Invoices can be emailed from the Payments panel to any address with Cc, as the full invoice or just the pay link; this never changes the invoice status. Emails look like a plain letter (owner's choice): a white page, the logo mark and name at the top, text with no cards, facts as "Label: value" lines, at most one solid button and only when the email has one clear action (otherwise a plain link), and at most one classic highlight (`Highlight`: thin violet rule on a light-grey panel) for a reference, amount due or deadline. Every email ends "Best regards, / Shakil / @shakilxvs" (editable in Shared footer; letters with their own saved signature skip it) and a small grey footer: the reason line, the contact email, Privacy (plus Unsubscribe on broadcasts). Tagline, address, phone and socials are footer switches that default to off; a switch is stored only when it differs from its default. Some emails carry one small line drawing (`illustration` on `EmailLayout`): originals in `emails/illustrations/*.svg`, rendered to 2x PNG in `public/email/illus/` by `npx tsx scripts/gen-email-illustrations.ts`, each on a white card so they hold up in dark mode. Every template has one except announcements and composer letters (the owner writes those); a declined application gets a seedling, and each security event its own (padlock, key or shield).
- **Contact routes**: `/contact` is the project brief; `/contact/general`, `/contact/partnership`, `/contact/consultation`, `/contact/client-support` and `/contact/project-support` use one short form (`src/modules/inquiries/routes.ts` for the routes and their fields, `contact-schema.ts` for Zod, `contact-actions.ts` for the action). `/contact?type=<route or type>` goes to the route's URL. Every route saves to Inquiries with its own type (filter by type in the inbox) and sends `contact-received` (support wording for the two support routes) and `contact-alert`.
- **Social profiles**: `getSocialProfiles()` (`src/modules/settings`) returns the ordered {label, href, platform} list from Settings → Social links (https only), falling back to `SITE.socials`. The footer, the "Social presence" page-builder block (`social_presence`), Organization JSON-LD `sameAs` and the email footer all read it.
- `EMAIL_SINK=1` (local/e2e only) accepts mail without sending, to test queues and broadcasts.
- The shop: `http://shop.localhost:3000` or any page with `?shop=1`.

---

## 7. Tests and CI

| Command | What |
|---|---|
| `npm run typecheck` | `next typegen` + `tsc` |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit + PGlite integration tests (`tests/unit`) |
| `npm run build` then `npm run e2e` | Playwright on the production build, against a fresh PGlite DB in `.data/e2e`: public smoke, axe accessibility (light and dark), and admin flows (TOTP sign-in, CMS, payments, shop, email, recruitment, portal, assistant) |

CI (`.github/workflows/ci.yml`, job **`verify`**) runs all of these on every PR and every push to `next`, with no secrets and no database. The CMS e2e flows run last as their own Playwright project, because they change shared content.

---

## 8. Branches, releases and rollback

- **`next` = staging.** Every push builds a Vercel Preview (behind Vercel deployment protection, `noindex`).
- **`main` = production.** Vercel deploys Production from `main` only.
- **Work on a feature branch → PR into `next`.** Merge when `verify` and the preview are green. Release by a PR from `next` into `main` (merge commit, no squash).
- The old site is tagged **`legacy-main-2026-12`**.

**Rollback (instant, code only):**
1. Vercel → shakilxvs → Deployments → the last good Production deployment → **Promote to Production**, or `vercel promote <deployment-url> --scope shakilxvs`.
2. Then revert the bad change on `main` in a PR (`git revert -m 1 <merge sha>` for a merge), so the next push doesn't redeploy it.

Rolling code back does **not** undo database migrations. They are additive, so older code keeps working, but check before promoting a build older than a migration that dropped or renamed anything.

Emergency only: the legacy site's deployment `shakilxvs-xguvrjn4l` can still be promoted. It reads Firebase, not Postgres.

---

## 9. Opening the shop (`shop.` subdomain)

The shop is built and off (`site_settings.shop_enabled`). It is public only while it is **visible** (`getShopVisible()` in `src/modules/shop/queries.ts`): switched on **and** at least one published product (labelled samples count only while Show sample content is on; the sitemap, `llms.txt` and the assistant index count real products only). Until then the footer link, sitemap, `llms.txt`, the assistant index and the shop pages all behave as if it were off. When the owner wants it open:

1. Vercel → shakilxvs → Domains → add `shop.shakilxvs.com`.
2. Cloudflare → `shakilxvs.com` → DNS → add **one** record: `CNAME shop → cname.vercel-dns.com`, **DNS only (grey cloud)**. Edit nothing else. Dais records stay exactly as they are.
3. Wait until Vercel shows the domain as Valid.
4. Set `NEXT_PUBLIC_SHOP_URL=https://shop.shakilxvs.com` on Production, redeploy.
5. Owner presses **Open the shop** in `/admin/shop`.

Check (after the first product is published): `shop.shakilxvs.com` shows the shop, `shakilxvs.com/shop` 308s there, and the sitemap lists shop URLs. Rollback: close the shop, remove the variable, redeploy, delete only that CNAME.

---

## 9a. Member portfolios (`<name>.shakilxvs.com`)

Team members build a link-in-bio page in **Hub → My portfolio** (`/hub/portfolio`); the public page is `/u/<name>` (ISR, 5 min, own layout, no site header). Admin moderation: `/admin/portfolios` (turn off with a reason, rename). Code: `src/modules/portfolio/`. Views and link clicks are daily counts in `portfolio_stats` (no cookies, no personal data).

Subdomains come from a Cloudflare Worker, not Vercel (moving nameservers is not an option):

| On Cloudflare | Value |
|---|---|
| Worker script | `portfolio-proxy` (source `workers/portfolio-proxy/`) |
| Route | `*.shakilxvs.com/*` → `portfolio-proxy` |
| DNS | `AAAA * 100::`, proxied. Names with their own records (www, shop, task, mail) are untouched |

**Live** since 2026-12-22: a Bypass Access app covers `*.shakilxvs.com` and `PORTFOLIO_SUBDOMAINS=on` is set on Production. Rollback: unset the variable; delete the route, the `*` record and the script.

The owner's page is live by default: the founder (or a member whose account is an admin) with no saved page gets one at `/u/<handle>` made from their team profile (name, role, bio, photo, socials, the studio links and featured case studies). In the hub it shows as Live; their first save keeps it live and becomes their own page (then publish and unpublish work as for everyone). An admin whose account isn't linked to a team profile edits from the founder's.

Members choose links (order, thumbnails, schedules), social icons, featured work, a contact button, avatar, cover, theme (preset, light/dark, name-card, button and page-background colours, font, button shape and style) and the order and visibility of the sections under the bio. Unknown, unpublished and turned-off names show a branded 404 that links to shakilxvs.com, on `/u/<name>` and on the subdomain. Reserved names (`www`, `shop`, `mail`, `api`, `admin`…) are never a portfolio and are never redirected to a subdomain.

---

## 10. Backups and restore

- **Neon point-in-time restore:** Neon console → `shakilxvs-platform` → Branches → `production` → **Restore** to a time, or to another branch. How far back you can go depends on the Neon plan's history window: check it in the project settings before you rely on it.
- **Before anything risky** (a big data change, a manual migration, an import), create a branch of `production` from "now" in the Neon console. Restoring from it is the rollback.
- Content edits are also kept as revisions (20 per page) and the audit log records every admin write.
- Cloudinary holds the media files. The database stores only their paths and URLs.
- XVSTask: its old database is kept read-only for at least 90 days after the move (D-015). The copy this app held was dropped by `0026_drop_task_data` after the owner took a spreadsheet export (D-025).

---

## 11. Scheduled jobs

| Job | Schedule | What |
|---|---|---|
| `/api/cron/email-queue` | Daily 03:00 UTC (`vercel.json`) | Bearer `CRON_SECRET`. Marks late invoices overdue and sends reminders, then sends mail queued past the Resend daily cap |
| Assistant index | On build and on publish | `/api/assistant/index` is static and rebuilt when published content changes |

Vercel Hobby allows only daily crons. That is why finer schedules go through a Cloudflare Worker (D-009).

---

## 12. Security notes

- **Admin access** needs all three: the `admin` role, an email on `ADMIN_EMAILS`, and TOTP 2FA turned on (`src/lib/auth/roles.ts`). Without TOTP, `/admin` sends you to `/account/two-factor`. A wrong role gets a 404, so protected areas don't reveal themselves.
- Google sign-in is refused for any `ADMIN_EMAILS` address. Sign-up is off everywhere: accounts come only from invites, the allow-list or `admin:grant`.
- **Sessions:** 12 h idle, 7 days absolute. Sensitive actions need a session under 10 minutes old.
- **Clients** sign in by magic link only (10 minutes, one use). Team and client invites are single-use and last 72 hours.
- **CSP:** public pages get a static CSP (`script-src 'self' 'unsafe-inline'`, no framing). Dynamic areas (`/admin`, `/hub`, `/portal`, `/account`, sign-in pages) get a per-request nonce CSP with `'strict-dynamic'` from the proxy. All routes send HSTS (2 years, preload), `nosniff`, `X-Frame-Options: DENY`, a referrer policy, Permissions-Policy and COOP. Previews also send `X-Robots-Tag: noindex`.
- **Bots:** public forms have a honeypot, DB-backed rate limits, and Turnstile if keyed, else **Vercel BotID** on production POSTs (fails closed).
- **Payments:** a client's proof never pays an invoice (D-019). Only the admin's Verify or Record payment writes a payment. Proof files are private Cloudinary assets, opened through a logged 5-minute signed link.
- **Audit log:** `audit_log` records every admin write and export (sign-ins aren't audited: open sessions are listed on `/admin/system`). It is append-only in the app; viewer and CSV at `/admin/audit`. Applications export as CSV from `/admin/applications` (audited with the row count and filters, never the search text).
- Uploads are signed server-side with a fixed folder. Proofs and photos are size- and type-checked on the server.
- Production origin is pinned to `https://shakilxvs.com` for canonicals, the sitemap and robots.

---

## 13. Open items at handover

- **Tasks removed (D-024):** the owner manages tasks in another app. The XVSTask data copied in on 2026-12-22 was then dropped from this database by `0026_drop_task_data` (D-025), after the owner took a spreadsheet export; the source stays in XVSTask's own Neon project. `/admin/work` and `/hub/work` 301 to `/admin` and `/hub`. Render `taskxvs` and its Neon project are untouched: suspend only, never delete.
- **Resend webhook secret** not set. Statuses stay at "sent" until it is.
- **Google Search Console** not set up.
- **Turnstile** optional (BotID covers production).
- **Shop subdomain:** only when the owner opens the shop (§9).
- **Portfolio subdomains:** live (§9a).
- **Editable since 0032** (D-022): shop and /payment microcopy, role page headings, form and guard errors and 404/500 words are in Site editor → Texts; JSON-LD name, description and extra sameAs, the title suffix and the site-wide share card or image are in Settings → Search and sharing; system email wording in Email center → Templates; the assistant's sources and provider status in Assistant. Still in code: the full-page crash screen (`global-error.tsx`), the careers share image's alt text, and admin-only messages.
- Owner content gaps: see "Your to-do list" in [OWNER-GUIDE.md](OWNER-GUIDE.md).

---

## 14. Decisions index (D-001 to D-025)

The full log is `docs/DECISIONS.md` in the owner's project folder (outside the repo).

| ID | Decision |
|---|---|
| D-001 | Brand is always lowercase **shakilxvs** / **@shakilxvs** |
| D-002 | Logo v2 "the weave" wordmark (later replaced by D-013) |
| D-003 | Legacy repos are reference only. The rebuild is a new codebase |
| D-004 | XVSTask keeps running until its features are rebuilt; WhatsApp retired; data preserved |
| D-005 | Neon Postgres is the single platform DB; XVSTask data moves into its own schema |
| D-006 | Canonical repo `shakilxvs/shakilxvs`, rebuild on `next`, merged at launch; `gfgsdf` archived after cut-over |
| D-007 | Legacy security hotfixes (SPF merged, code fixes by PR, console changes by the owner) |
| D-008 | No Render for anything new; XVSTask leaves Render after the cut-over |
| D-009 | Vercel Hobby; static/ISR public pages; finer crons via a Cloudflare Worker; code kept portable |
| D-010 | Stack: Next.js + TypeScript, Neon + Drizzle, Better Auth (admin TOTP), Resend, Cloudinary signed, Turnstile |
| D-011 | Team profiles at `/team/<handle>`, not subdomains |
| D-012 | Six-practice service catalogue; "product & technology studio" positioning |
| D-013 | Logo is the owner-supplied hat-figure silhouette. IP risk noted; one file (`brand/v4/mark.svg`) swaps it everywhere |
| D-014 | Preview DB migrations run inside the Vercel preview build |
| D-015 | XVSTask fold-in: `/hub/work` for members, `/admin/work` for the owner, Google sign-in, direct Cloudinary attachments, Render suspended not deleted, old DB read-only 90+ days |
| D-016 | CMS: DB or seed content source, full revalidation on publish, no hard deletes, insert-missing seed, markdown subset |
| D-017 | First admin password via a one-time reset link, not a bootstrap secret |
| D-018 | Email wiring: daily cron drains the queue; contact form confirmation and alert emails |
| D-019 | Payments: proofs are claims, only the admin marks paid; money in integer minor units; `/pay/<ref>` links |
| D-020 | Shop on `shop.shakilxvs.com` in the same app; groups called Drops; COD-first; footer link only |
| D-021 | Cloudinary cloud renamed `dot2ulzin` → `shakilxvs` on launch day; cloud name from env only |
| D-022 | Everything on the public site is editable from admin; no hard-coded public copy |
| D-023 | Production DB setup on deploy; one-time legacy import gated by a variable; BotID by default |
| D-024 | Tasks removed from the app (owner's choice) |
| D-025 | The copied XVSTask data is dropped from this database too (`0026_drop_task_data`); the owner has a spreadsheet export and the XVSTask Neon project keeps the source |
