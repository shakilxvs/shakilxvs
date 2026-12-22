"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { people } from "@/lib/db/schema";
import { audit } from "@/modules/audit";
import { requireAdmin } from "@/modules/admin/context";
import { fail, isUniqueViolation, ok, type ActionState } from "@/modules/admin/state";
import { portfolios } from "./db-schema";
import { usernameTaken } from "./queries";
import { revalidatePortfolio } from "./revalidate";
import { checkUsername, normalizeUsername } from "./username";

async function load(id: string) {
  const ctx = await requireAdmin("/admin/portfolios");
  if (!z.uuid().safeParse(id).success) return { ctx, row: null, handle: null };
  const [row] = await ctx.db
    .select({ p: portfolios, handle: people.handle })
    .from(portfolios)
    .leftJoin(people, eq(people.id, portfolios.personId))
    .where(eq(portfolios.id, id))
    .limit(1);
  return { ctx, row: row?.p ?? null, handle: row?.handle ?? null };
}

/** Takes a member's page offline (it 404s) whatever they do, until turned back on. */
export async function disablePortfolio(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx, row, handle } = await load(id);
  if (!row) return fail("That portfolio no longer exists.");
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 200);
  await ctx.db.update(portfolios).set({ disabledAt: new Date(), disabledReason: reason || null }).where(eq(portfolios.id, id));
  await audit(ctx.db, { actorId: ctx.actorId, action: "portfolio.disable", entity: "portfolio", entityId: id, diff: { username: row.username, reason }, ip: ctx.ip, userAgent: ctx.userAgent });
  revalidatePortfolio([row.username], handle);
  return ok(`${row.username}.shakilxvs.com is turned off.`);
}

export async function enablePortfolio(id: string): Promise<ActionState> {
  const { ctx, row, handle } = await load(id);
  if (!row) return fail("That portfolio no longer exists.");
  await ctx.db.update(portfolios).set({ disabledAt: null, disabledReason: null }).where(eq(portfolios.id, id));
  await audit(ctx.db, { actorId: ctx.actorId, action: "portfolio.enable", entity: "portfolio", entityId: id, diff: { username: row.username }, ip: ctx.ip, userAgent: ctx.userAgent });
  revalidatePortfolio([row.username], handle);
  return ok(row.published ? `${row.username}.shakilxvs.com is back on.` : "Turned back on. It goes live when the member publishes it.");
}

/** Changes a member's username (for example, an inappropriate or confusing one). */
export async function renamePortfolio(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const { ctx, row, handle } = await load(id);
  if (!row) return fail("That portfolio no longer exists.");
  const name = normalizeUsername(String(fd.get("username") ?? ""));
  const rule = checkUsername(name);
  if (!rule.ok) return fail(rule.message, { username: rule.message });
  if (name === row.username) return ok("No change.");
  if (await usernameTaken(ctx.db, name, id)) return fail("That name is taken.", { username: "That name is taken." });
  try {
    await ctx.db.update(portfolios).set({ username: name }).where(eq(portfolios.id, id));
  } catch (err) {
    if (isUniqueViolation(err)) return fail("That name is taken.", { username: "That name is taken." });
    throw err;
  }
  await audit(ctx.db, { actorId: ctx.actorId, action: "portfolio.rename", entity: "portfolio", entityId: id, diff: { from: row.username, to: name }, ip: ctx.ip, userAgent: ctx.userAgent });
  revalidatePortfolio([row.username, name], handle);
  return ok(`Renamed to ${name}.shakilxvs.com.`);
}
