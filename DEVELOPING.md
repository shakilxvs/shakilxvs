# Developing shakilxvs (`next` branch)

The live site is the legacy app on `main`. This branch is the rebuild (see `../docs/` in the project folder for the plans).

```sh
npm install
npm run db:local                       # migrate the local PGlite database (.data/pglite)
npm run db:seed                        # load the site content into the CMS tables (idempotent)
ADMIN_EMAILS=you@example.com npm run admin:grant -- you@example.com   # first admin (asks for a password)
CONTENT_SOURCE=db ADMIN_EMAILS=you@example.com npm run dev            # http://localhost:3000
```

- No cloud services are needed locally: the database is PGlite, and without `RESEND_API_KEY` nothing is emailed. The dev server logs the template name, the recipient domain and any sign-in link instead. `npm run email` previews the templates in `emails/` on port 3001.
- Stop `npm run dev` before `db:local` or `admin:grant`: PGlite allows one process per data folder.
- Public pages read the seed files (`src/modules/<name>/content.ts`) unless `CONTENT_SOURCE=db` or `DATABASE_URL` is set; then they read the CMS tables edited in `/admin`.
- `/admin` needs the admin role, an email on `ADMIN_EMAILS`, and TOTP 2FA (set up at `/account/two-factor` on first sign-in).
- `/admin/email` is the email center: activity and usage against the Resend free tier (100 a day, 3,000 a month), template previews, compose, broadcasts to opted-in people and suppressions. `EMAIL_SINK=1` (local and e2e only, ignored on Vercel) accepts mail without sending it, so queue and broadcast flows can be tried without a key.

| Script | What it does |
|---|---|
| `npm run typecheck` / `lint` / `test` | TypeScript, ESLint, Vitest (unit + PGlite integration) |
| `npm run build` then `npm run e2e` | Production build, then Playwright: public smoke tests, plus the admin flow (TOTP sign-in, publish a service) on a fresh PGlite DB in `.data/e2e` |
| `npm run db:seed` | Insert missing seed rows into the CMS tables (`--force` resets them; remote DB needs `--confirm`) |
| `npm run db:generate` | New SQL migration from `src/lib/db/schema` (review it in the PR) |
| `npm run db:migrate -- --confirm` | Apply migrations to the Neon DB in `DATABASE_URL` (owner only) |

Layout: `src/app` routes, `src/modules/<domain>` domain logic, `src/lib/{auth,db,email,security,theme}`, `src/env.ts` env schema, `src/proxy.ts` route guard + nonce CSP.
