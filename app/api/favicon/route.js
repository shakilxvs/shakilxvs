import { NextResponse } from 'next/server';
import { lookup } from 'node:dns/promises';
import net from 'node:net';

export const dynamic = 'force-dynamic';
export const runtime  = 'nodejs';

/*
  GET /api/favicon?url=https://messifyxvs.vercel.app
  → { ok: true, faviconUrl: "https://messifyxvs.vercel.app/icon.abc123.png" }
  → { ok: true, faviconUrl: null }   when the target has no discoverable favicon

  Why this endpoint exists:
  Modern apps (including every Next.js 13+ app on Vercel) declare their favicon
  via <link rel="icon" href="/something.png"> in the HTML <head> — NOT at the
  legacy /favicon.ico path. A browser tab shows the right icon because the
  browser parses the HTML. Other origins can't do the same from the client
  (CORS blocks cross-origin HTML reads). So the favicon has to be resolved
  server-side where there's no CORS restriction, then handed back to the
  client as a plain URL the browser can load directly.
*/

// In-memory cache for the lifetime of this serverless instance. Vercel
// warm instances reuse this Map so repeat lookups for the same URL don't
// re-fetch. Cold starts reset it. 1-hour TTL keeps it fresh enough that
// updated favicons propagate within an hour without any manual cache bust.
const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) { cache.delete(key); return null; }
  return entry.value;
}
const CACHE_MAX_ENTRIES = 500;
function setCached(key, value) {
  // Bound memory: drop the oldest entry once the cap is reached.
  if (cache.size >= CACHE_MAX_ENTRIES && !cache.has(key)) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, { value, at: Date.now() });
}

/* ─── SSRF guards ──────────────────────────────────────────────
  This endpoint is public, so it must never be usable to reach internal
  infrastructure (cloud metadata at 169.254.169.254, localhost, private
  networks). Every URL we fetch — the initial one and every redirect hop —
  must be http(s) on a default port, with a hostname that resolves ONLY to
  public unicast addresses.
*/
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 5000;
const MAX_URL_LENGTH = 2048;

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}
function inV4Cidr(ip, base, bits) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}
const BLOCKED_V4 = [
  ['0.0.0.0', 8],        // "this" network
  ['10.0.0.0', 8],       // private
  ['100.64.0.0', 10],    // carrier-grade NAT
  ['127.0.0.0', 8],      // loopback
  ['169.254.0.0', 16],   // link-local (cloud metadata)
  ['172.16.0.0', 12],    // private
  ['192.0.0.0', 24],     // IETF protocol assignments
  ['192.0.2.0', 24],     // TEST-NET-1
  ['192.168.0.0', 16],   // private
  ['198.18.0.0', 15],    // benchmarking
  ['198.51.100.0', 24],  // TEST-NET-2
  ['203.0.113.0', 24],   // TEST-NET-3
  ['224.0.0.0', 4],      // multicast
  ['240.0.0.0', 4],      // reserved + broadcast
];

function isPrivateAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) {
    return BLOCKED_V4.some(([base, bits]) => inV4Cidr(ip, base, bits));
  }
  if (family === 6) {
    const v6 = ip.toLowerCase();
    // IPv4-mapped / -compatible (::ffff:a.b.c.d, ::a.b.c.d)
    const mapped = v6.match(/^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    // Same, in the hex form WHATWG URL normalizes to (::ffff:7f00:1).
    const mappedHex = v6.match(/^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16), lo = parseInt(mappedHex[2], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (v6 === '::' || v6 === '::1') return true;            // unspecified / loopback
    if (/^f[cd]/.test(v6)) return true;                       // fc00::/7 unique-local
    if (/^fe[89ab]/.test(v6)) return true;                    // fe80::/10 link-local
    if (/^fe[c-f]/.test(v6)) return true;                     // fec0::/10 site-local (deprecated)
    if (/^ff/.test(v6)) return true;                          // multicast
    if (v6.startsWith('64:ff9b:')) return true;               // NAT64 (may embed private v4)
    if (v6.startsWith('2001:db8:')) return true;              // documentation
    return false;
  }
  return true; // not an IP at all → treat as unsafe
}

function isBlockedHostname(host) {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true;
  if (h === 'metadata.google.internal') return true;
  // Bare single-label names (e.g. "intranet") only resolve on private DNS.
  if (!net.isIP(h) && !h.includes('.')) return true;
  return false;
}

// Returns a URL object if `raw` is safe to fetch, otherwise null.
async function validatePublicUrl(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_URL_LENGTH) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;

  // URL.hostname keeps IPv6 literals in brackets.
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) return null;

  if (net.isIP(host)) {
    return isPrivateAddress(host) ? null : u;
  }
  let addrs;
  try { addrs = await lookup(host, { all: true, verbatim: true }); } catch { return null; }
  if (!addrs.length) return null;
  if (addrs.some(a => isPrivateAddress(a.address))) return null;
  return u;
}

// fetch() with manual redirect handling: every hop is re-validated.
async function safeFetch(startUrl, signal) {
  let current = await validatePublicUrl(startUrl);
  if (!current) return null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current.href, {
      signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; shakilxvs-favicon-bot/1.0; +https://shakilxvs.com)',
        'Accept':     'text/html,application/xhtml+xml',
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      try { res.body?.cancel(); } catch { /* ignore */ }
      if (!location) return null;
      let nextRaw;
      try { nextRaw = new URL(location, current).href; } catch { return null; }
      current = await validatePublicUrl(nextRaw);
      if (!current) return null;
      continue;
    }
    return { response: res, finalUrl: current.href };
  }
  return null; // too many redirects
}

// Only hand back http(s) URLs for the browser to load as an <img>.
function toSafeIconUrl(href) {
  try {
    const u = new URL(href);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null;
  } catch { return null; }
}

// Browser-side cache hint. With server-side Map + browser cache together,
// the same app URL won't re-trigger an HTML fetch for an hour. If an app's
// favicon changes, the worst case is a 1-hour stale window, which is fine
// for a rarely-updated thing like a site favicon.
const BROWSER_CACHE = { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' };

/*
  Parse HTML for favicon declarations, in priority order:
    1. apple-touch-icon — typically the highest-quality version (180x180+)
    2. icon            — standard favicon declaration
    3. shortcut icon   — legacy but still common
  Each pattern is tried twice — once with rel-before-href, once with
  href-before-rel — because authoring tools and frameworks emit both forms.
  Returns resolved absolute URL or null.
*/
function parseFaviconFromHtml(html, baseUrl) {
  const patterns = [
    /<link\s[^>]*rel\s*=\s*["'](?:apple-touch-icon[^"']*)["'][^>]*href\s*=\s*["']([^"']+)["']/i,
    /<link\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["'](?:apple-touch-icon[^"']*)["']/i,
    /<link\s[^>]*rel\s*=\s*["']icon["'][^>]*href\s*=\s*["']([^"']+)["']/i,
    /<link\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["']icon["']/i,
    /<link\s[^>]*rel\s*=\s*["']shortcut\s+icon["'][^>]*href\s*=\s*["']([^"']+)["']/i,
    /<link\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["']shortcut\s+icon["']/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && match[1]) {
      try {
        // Resolve relative paths ("/icon.png") against the app's base URL.
        return new URL(match[1], baseUrl).href;
      } catch {
        // Malformed href — skip and keep trying.
      }
    }
  }
  return null;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = (searchParams.get('url') || '').trim();

  if (!targetUrl) {
    return NextResponse.json({ ok: false, error: 'missing url' }, { status: 400 });
  }
  // Only public http(s) URLs. Blocks javascript:, data:, file:, etc.
  if (!/^https?:\/\//i.test(targetUrl) || targetUrl.length > MAX_URL_LENGTH) {
    return NextResponse.json({ ok: true, faviconUrl: null }, { headers: BROWSER_CACHE });
  }

  // Cache hit — skip the fetch.
  const cached = getCached(targetUrl);
  if (cached !== null) {
    return NextResponse.json({ ok: true, faviconUrl: cached }, { headers: BROWSER_CACHE });
  }

  // Overall timeout covers DNS checks, every redirect hop and the body read.
  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), TOTAL_TIMEOUT_MS);
  try {
    const result = await safeFetch(targetUrl, controller.signal);
    if (!result) {
      // Blocked (private/loopback/etc.), bad redirect, or too many redirects.
      setCached(targetUrl, null);
      return NextResponse.json({ ok: true, faviconUrl: null }, { headers: BROWSER_CACHE });
    }
    const { response, finalUrl } = result;

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml+xml');
    if (!response.ok || !response.body || !isHtml) {
      try { response.body?.cancel(); } catch { /* ignore */ }
      setCached(targetUrl, null);
      return NextResponse.json({ ok: true, faviconUrl: null }, { headers: BROWSER_CACHE });
    }

    // Read just the first ~50 KB — enough to see the full <head> on any sane
    // site, avoids downloading the entire page (which could be megabytes).
    const reader  = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let html      = '';
    let bytesRead = 0;
    const MAX_BYTES = 50_000;
    while (bytesRead < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      html      += decoder.decode(value, { stream: true });
      bytesRead += value.length;
      // Stop as soon as </head> appears — everything after it is irrelevant.
      if (html.includes('</head>')) break;
    }
    try { reader.cancel(); } catch { /* ignore */ }

    // Primary: parse <link rel="icon"> etc. from the HTML head.
    // Fallback: default /favicon.ico — many older sites only have this.
    // Only http(s) URLs are ever returned; the browser loads the icon itself
    // (this endpoint never proxies image bytes).
    const parsedUrl  = toSafeIconUrl(parseFaviconFromHtml(html, finalUrl));
    const defaultUrl = new URL('/favicon.ico', finalUrl).href;
    const faviconUrl = parsedUrl || defaultUrl;

    setCached(targetUrl, faviconUrl);
    return NextResponse.json({ ok: true, faviconUrl }, { headers: BROWSER_CACHE });
  } catch {
    // Network error, timeout, DNS failure — all resolve to null so the
    // client falls through to the letter fallback.
    setCached(targetUrl, null);
    return NextResponse.json({ ok: true, faviconUrl: null }, { headers: BROWSER_CACHE });
  } finally {
    clearTimeout(timeoutId);
  }
}
