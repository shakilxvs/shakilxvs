import { createHash } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { contentFromDb } from "@/modules/content/source";
import { clientIp, limit } from "@/modules/forms/guard";
import { portfolios } from "@/modules/portfolio/db-schema";
import { bumpStat, dayKey } from "@/modules/portfolio/queries";
import { checkUsername } from "@/modules/portfolio/username";

export const dynamic = "force-dynamic";

const body = z.object({
  u: z.string().max(30),
  k: z.enum(["v", "c"]),
  t: z.string().regex(/^[a-z0-9:]{1,24}$/).optional(),
});

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python|httpclient/i;
const done = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * View and click counter for member portfolios. Stores daily totals only. The visitor's IP is
 * used, hashed with the day, just to rate-limit; it is never stored or logged.
 * On a portfolio subdomain the Worker passes the visitor's IP as x-portfolio-visitor-ip.
 */
export async function POST(req: Request) {
  if (!contentFromDb()) return done();
  if (BOTS.test(req.headers.get("user-agent") ?? "")) return done();
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 512) return done();
  let parsed;
  try {
    parsed = body.safeParse(JSON.parse(await req.text()));
  } catch {
    return done();
  }
  if (!parsed.success || !checkUsername(parsed.data.u).ok) return done();
  const { u, k, t } = parsed.data;
  if (k === "c" && !t) return done();

  const ip = req.headers.get("x-portfolio-visitor-ip") ?? (await clientIp());
  const who = createHash("sha256").update(`${dayKey(new Date())}|${ip}`).digest("hex").slice(0, 24);
  // Per visitor and page, and per page overall (the forwarded IP can be spoofed).
  const [mine, all] = await Promise.all([limit(`pf:${u}:${who}`, 40, 10 * 60_000), limit(`pf:${u}`, 3000, 60 * 60_000)]);
  if (!mine.ok || !all.ok) return done();

  const db = getDb();
  const [row] = await db
    .select({ id: portfolios.id })
    .from(portfolios)
    .where(and(eq(portfolios.username, u), eq(portfolios.published, true), isNull(portfolios.disabledAt)))
    .limit(1);
  if (!row) return done();
  await bumpStat(db, row.id, k === "v" ? "view" : "click", k === "c" ? t : "");
  return done();
}
