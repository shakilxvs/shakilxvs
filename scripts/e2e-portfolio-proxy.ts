/**
 * E2E stand-in for Cloudflare in front of the portfolio Worker: serves `<name>.localhost:<port>`
 * through workers/portfolio-proxy/worker.ts, with the e2e app as its origin. Started by
 * playwright.config.ts next to the app server.
 */
import { createServer } from "node:http";
import worker from "../workers/portfolio-proxy/worker";

const PORT = Number(process.env.E2E_PROXY_PORT ?? 3101);
const ORIGIN = process.env.E2E_ORIGIN ?? "http://localhost:3100";
/** Marks requests that came through this "edge". */
const EDGE = "x-e2e-edge";
/** Hop-by-hop headers: Cloudflare drops them before a Worker sees the request (and fetch() refuses some). */
const HOP = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "te", "trailer", "expect", "content-length"]);

createServer(async (req, res) => {
  try {
    // The Worker hands a reserved name back to its own host. Here, as on Cloudflare for a name with
    // only the wildcard record, there is no origin behind it.
    if (req.headers[EDGE]) {
      res.writeHead(530, { "content-type": "text/plain" }).end("no origin");
      return;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && !HOP.has(k)) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    headers.set(EDGE, "1");
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const method = req.method ?? "GET";
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
    });
    const out = await worker.fetch(request, { ORIGIN, APEX: "localhost" });
    const head = new Headers(out.headers);
    // fetch() already decoded the body; its length and encoding no longer apply.
    for (const h of ["content-encoding", "content-length", "transfer-encoding"]) head.delete(h);
    res.writeHead(out.status, Object.fromEntries(head));
    res.end(method === "HEAD" ? undefined : Buffer.from(await out.arrayBuffer()));
  } catch (err) {
    res.writeHead(502, { "content-type": "text/plain" }).end(String(err));
  }
}).listen(PORT, () => console.log(`portfolio proxy on *.localhost:${PORT} → ${ORIGIN}`));
