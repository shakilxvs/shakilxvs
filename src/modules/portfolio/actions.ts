"use server";

import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { audit } from "@/modules/audit";
import { isUniqueViolation } from "@/modules/admin/state";
import { mediaConfig } from "@/modules/media/config";
import { imagePaths, portfolioDataSchema, type PortfolioData, type PortfolioImage } from "./data";
import { portfolios } from "./db-schema";
import { isOwnPortfolioPath, verifyUpload } from "./images";
import { getMyPortfolio, getPersonForMember, usernameTaken } from "./queries";
import { revalidatePortfolio } from "./revalidate";
import { checkUsername, normalizeUsername } from "./username";

export type SaveResult =
  | { status: "ok"; message: string; published: boolean; username: string }
  | { status: "error"; message: string; field?: string };

export type UsernameStatus = { ok: boolean; username: string; message: string };

/** Live check while the member types a username. */
export async function checkUsernameAction(input: string): Promise<UsernameStatus> {
  const session = await requireRole("team", "/hub/portfolio");
  const name = normalizeUsername(String(input ?? ""));
  const rule = checkUsername(name);
  if (!rule.ok) return { ok: false, username: name, message: rule.message };
  const db = getDb();
  const mine = await getMyPortfolio(db, session.user.id);
  if (await usernameTaken(db, name, mine?.id)) return { ok: false, username: name, message: "That name is taken. Try another." };
  return { ok: true, username: name, message: `${name}.shakilxvs.com is yours if you save.` };
}

/** Checks an image the member just uploaded and returns it for the editor's state. */
export async function verifyPortfolioImage(raw: unknown): Promise<{ ok: true; image: PortfolioImage } | { ok: false; message: string }> {
  const session = await requireRole("team", "/hub/portfolio");
  return verifyUpload(session.user.id, raw);
}

/**
 * Saves the member's portfolio and, with intent "publish" or "unpublish", changes whether it is
 * live. Only the member's own row is written. Images must be their own uploads, their team photo,
 * or images already on the saved page.
 */
export async function savePortfolio(input: { username: string; data: unknown; intent: "save" | "publish" | "unpublish" }): Promise<SaveResult> {
  const session = await requireRole("team", "/hub/portfolio");
  const db = getDb();
  const intent = input?.intent === "publish" || input?.intent === "unpublish" ? input.intent : "save";

  const name = normalizeUsername(String(input?.username ?? ""));
  const rule = checkUsername(name);
  if (!rule.ok) return { status: "error", message: rule.message, field: "username" };

  const parsed = portfolioDataSchema.safeParse(input?.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { status: "error", message: issue?.message ?? "Some fields need a look.", field: String(issue?.path[0] ?? "") };
  }
  const data: PortfolioData = parsed.data;

  const isAdmin = session.roles.includes("admin");
  const [mine, person] = await Promise.all([getMyPortfolio(db, session.user.id), getPersonForMember(db, session.user.id, isAdmin)]);
  if (mine?.disabledAt) return { status: "error", message: "Your page was turned off by the studio. Ask the owner to turn it back on." };

  // Images: own uploads, the team photo, or already saved.
  const cfg = mediaConfig();
  const allowed = new Set<string>([...(mine ? imagePaths(mine.data) : []), ...(person?.photo ? [person.photo.path] : [])]);
  for (const p of imagePaths(data)) {
    if (!allowed.has(p) && !isOwnPortfolioPath(p, cfg.folder, session.user.id)) {
      return { status: "error", message: "One of the images isn't yours to use. Upload it again." };
    }
  }

  if (await usernameTaken(db, name, mine?.id)) return { status: "error", message: "That name is taken. Try another.", field: "username" };

  // The owner's page is live by default (it already is, from their team profile), so their first
  // save keeps it live; everyone else's first save is a draft.
  const staff = isAdmin || Boolean(person?.isFounder);
  const published = intent === "publish" ? true : intent === "unpublish" ? false : (mine?.published ?? staff);
  const now = new Date();
  let row;
  try {
    if (mine) {
      [row] = await db
        .update(portfolios)
        .set({ username: name, data, published, personId: person?.id ?? mine.personId, ...(intent === "publish" ? { publishedAt: now } : {}) })
        .where(eq(portfolios.id, mine.id))
        .returning();
    } else {
      [row] = await db
        .insert(portfolios)
        .values({ userId: session.user.id, personId: person?.id ?? null, username: name, data, published, publishedAt: published ? now : null })
        .returning();
    }
  } catch (err) {
    if (isUniqueViolation(err)) return { status: "error", message: "That name is taken. Try another.", field: "username" };
    throw err;
  }

  await audit(db, {
    actorId: session.user.id,
    action: intent === "save" ? "portfolio.save" : `portfolio.${intent}`,
    entity: "portfolio",
    entityId: row.id,
    diff: { username: name, ...(mine && mine.username !== name ? { from: mine.username } : {}), published },
  });
  // The handle too: a default page there gives way to the saved one.
  revalidatePortfolio([name, mine?.username, person?.handle], person?.handle);
  const message =
    intent === "publish" ? "Published. Your page is live." : intent === "unpublish" ? "Unpublished. Your page is offline." : published ? "Saved. Your live page is updated." : "Saved as a draft.";
  return { status: "ok", message, published, username: name };
}
