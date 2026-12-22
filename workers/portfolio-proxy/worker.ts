/**
 * Cloudflare Worker on the route `*.shakilxvs.com/*` (zone shakilxvs.com, free plan).
 * Serves member portfolios: `<name>.shakilxvs.com` → `https://shakilxvs.com/u/<name>`.
 *
 * Only hosts with no DNS record of their own reach it, through the proxied wildcard record
 * (`AAAA * 100::`). www, shop, task and the mail records are DNS-only and never pass through here.
 * Deploy: see workers/portfolio-proxy/README.md.
 */
import { APEX, mapPortfolioRequest } from "../../src/modules/portfolio/proxy-map";

const ORIGIN = `https://${APEX}`;

type CfInit = RequestInit & { cf?: { cacheEverything?: boolean; cacheTtlByStatus?: Record<string, number> } };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const NOT_FOUND = (raw: string | null, name = raw && esc(raw)) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Nothing here yet · shakilxvs</title>
<style>
:root{color-scheme:light dark;--bg:#faf8ff;--ink:#14112b;--mute:#57506f;--panel:#e0b0ff}
@media (prefers-color-scheme:dark){:root{--bg:#0f0d20;--ink:#f4f1ff;--mute:#aba4cb}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}
main{width:100%;max-width:440px}
.card{background:var(--panel);color:#14112b;border-radius:30px;padding:120px 24px 24px;position:relative}
.dot{position:absolute;top:24px;right:24px;width:84px;height:84px;border-radius:24px;border:4px solid #fff;background:#fff8;transform:rotate(-4deg)}
h1{margin:0;font-size:44px;line-height:.95;letter-spacing:-.05em}
p{margin:18px 6px 0;color:var(--mute)}a{color:inherit;font-weight:600}
</style></head><body><main>
<div class="card"><span class="dot" aria-hidden="true"></span><h1>Nothing here yet</h1></div>
<p>${name ? `<strong>${name}.shakilxvs.com</strong> isn't anyone's page right now.` : "This address isn't anyone's page."} Meet the people behind the studio at <a href="${ORIGIN}/team">shakilxvs.com/team</a>.</p>
</main></body></html>`;

function notFound(name: string | null, method: string): Response {
  return new Response(method === "HEAD" ? null : NOT_FOUND(name), {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

const worker = {
  async fetch(request: Request): Promise<Response> {
    const target = mapPortfolioRequest(request.url, ORIGIN);
    const method = request.method.toUpperCase();
    if (target.kind === "not-found") return notFound(target.reason === "host" ? null : target.username, method);

    const page = target.kind === "portfolio";
    const readOnly = method === "GET" || method === "HEAD";
    // Pages and assets are read-only; the view beacon (/api/portfolio/hit) is the one POST.
    if (!readOnly && !(method === "POST" && new URL(target.url).pathname === "/api/portfolio/hit")) {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const headers = new Headers(request.headers);
    // Vercel routes on Host: it must be the apex, never the member's subdomain.
    headers.delete("host");
    headers.delete("cookie");
    headers.set("x-portfolio-proxy", "1");
    headers.set("x-forwarded-host", new URL(request.url).host);
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) headers.set("x-portfolio-visitor-ip", ip);

    // Cache public pages at the edge for a minute (saves on the app); never Next's RSC requests.
    const cacheable = page && readOnly && !request.headers.has("rsc") && !request.headers.has("next-router-prefetch");
    const init: CfInit = {
      method,
      headers,
      body: readOnly ? undefined : request.body,
      redirect: "manual",
      ...(cacheable ? { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 60, "404": 30, "500-599": 0 } } } : {}),
    };
    const res = await fetch(target.url, init);

    if (page && res.status === 404) return notFound(target.username, method);

    const out = new Response(res.body, res);
    out.headers.delete("set-cookie");
    // A redirect back to the main site's /u/<name> would loop; send it to the subdomain root.
    const loc = out.headers.get("location");
    if (page && loc && new URL(loc, ORIGIN).pathname.startsWith(`/u/${target.username}`)) out.headers.set("location", "/");
    return out;
  },
};

export default worker;
