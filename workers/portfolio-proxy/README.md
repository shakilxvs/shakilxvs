# portfolio-proxy (Cloudflare Worker)

Serves member portfolios at `<username>.shakilxvs.com` by proxying to `https://shakilxvs.com/u/<username>`.
The mapping (which hosts, paths and names are allowed) is `src/modules/portfolio/proxy-map.ts`, unit-tested in
`tests/unit/portfolio.test.ts` and bundled into the Worker. The e2e suite runs this same Worker on
`<name>.localhost` (`scripts/e2e-portfolio-proxy.ts`) in front of the test app.

## What is on Cloudflare (zone `shakilxvs.com`, free plan)

| Thing | Value |
|---|---|
| Worker script | `portfolio-proxy` (account `shakilxvs`) |
| Route | `*.shakilxvs.com/*` → `portfolio-proxy` |
| DNS | `AAAA *` → `100::`, **proxied** (Cloudflare's address for Worker-only hosts) |

Nothing else in the zone was changed. `www`, `shop`, `task`, the apex and the mail records are DNS-only
records of their own, so the wildcard never answers for them and the Worker never sees their traffic.
The `dais` Worker is unrelated: never touch it.

## Going live (done 2026-12-22)

Both steps below are done: a Bypass Access app covers `*.shakilxvs.com`, and `PORTFOLIO_SUBDOMAINS=on`
is set on Production.

1. **Cloudflare Access.** The account has an Access app "All Workers" (destination: all Workers,
   policy: Cloudflare account members only). It also covers this Worker's route, so today every
   `*.shakilxvs.com` visitor gets a Cloudflare login page. To make portfolios public, add a
   self-hosted Access application for `*.shakilxvs.com` with one **Bypass / Everyone** policy
   (Zero Trust → Access → Applications → Add → Self-hosted), the same way the Dais Shopify app
   is exempted. That leaves "All Workers" untouched for every other Worker.
2. **App switch.** In Vercel (production), set `PORTFOLIO_SUBDOMAINS=on` and redeploy. Until then
   the app shows and shares `shakilxvs.com/u/<name>` and never redirects to a subdomain.

Check: `https://test.shakilxvs.com` shows the "Nothing here yet" card; a published member's
`https://<name>.shakilxvs.com` shows their page.

## Build and deploy

```bash
npx esbuild workers/portfolio-proxy/worker.ts --bundle --format=esm --target=es2022 --outfile=.data/portfolio-proxy.js
```

Upload `.data/portfolio-proxy.js` as the module `worker.js` of script `portfolio-proxy`
(`PUT /accounts/<account>/workers/scripts/portfolio-proxy`, metadata `{"main_module":"worker.js","compatibility_date":"2026-12-01"}`),
or paste it in the dashboard (Workers → portfolio-proxy → Edit code). Route and DNS record stay as they are.

## What it does

- Reserved names (`www`, `shop`, `mail`, `task`, `api`, `admin`… see `src/modules/portfolio/username.ts`) are never a
  portfolio: the request goes to that host's own origin untouched. They are DNS-only today, so the Worker never sees
  them; if one only has the wildcard record (no origin), the visitor gets the branded 404.
- Invalid names and unknown paths: a branded 404 ("Nothing here yet", with a link to shakilxvs.com), no call to the app.
- `/`, `/vcard`, `/opengraph-image` → `/u/<name>/…`. An app 404 (no such page, unpublished, turned off) becomes the same branded 404.
- `/_next/*`, `/fonts/*`, `/icons/*`, `/api/portfolio/*` (the view counter, the only POST) and Vercel BotID files pass through unchanged.
- Sends `x-portfolio-proxy: 1` (so production doesn't redirect `/u/<name>` back here), `x-forwarded-host`,
  and the visitor's IP as `x-portfolio-visitor-ip` (used, hashed, only to rate-limit the counter). Cookies are not forwarded.
- Pages are cached at Cloudflare's edge for 60 s, so an edit shows within about a minute.

## Roll back

Delete the route `*.shakilxvs.com/*`, then the `AAAA *` record, then the script. Nothing else depends on them.
