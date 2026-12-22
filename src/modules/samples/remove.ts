import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { jobs, logPosts, people } from "@/lib/db/schema";
import { drops, products } from "@/modules/shop/schema";

export type RemovedSamples = { log: number; jobs: number; people: number; products: number; drops: number };

/**
 * Takes every sample off the site in one go. Nothing is deleted (D-016): posts, products and Drops
 * are archived, roles closed as archived, sample people hidden and marked former. Real content is
 * never touched: every update is limited to rows with `sample = true`.
 */
export async function removeAllSamples(db: Db, actorId: string | null): Promise<RemovedSamples> {
  const now = new Date();
  return db.transaction(async (tx) => {
    const log = await tx
      .update(logPosts)
      .set({ status: "archived", updatedAt: now, updatedBy: actorId })
      .where(and(eq(logPosts.sample, true), ne(logPosts.status, "archived")))
      .returning({ id: logPosts.id });
    const job = await tx
      .update(jobs)
      .set({ status: "archived", updatedAt: now, updatedBy: actorId })
      .where(and(eq(jobs.sample, true), ne(jobs.status, "archived")))
      .returning({ id: jobs.id });
    const person = await tx
      .update(people)
      .set({ status: "former", visibility: "hidden", updatedAt: now, updatedBy: actorId })
      .where(and(eq(people.sample, true), inArray(people.status, ["active", "pending"])))
      .returning({ id: people.id });
    const product = await tx
      .update(products)
      .set({ status: "archived", updatedAt: now, updatedBy: actorId })
      .where(and(eq(products.sample, true), ne(products.status, "archived")))
      .returning({ id: products.id });
    const drop = await tx
      .update(drops)
      .set({ status: "archived", updatedAt: now, updatedBy: actorId })
      .where(and(eq(drops.sample, true), ne(drops.status, "archived")))
      .returning({ id: drops.id });
    return { log: log.length, jobs: job.length, people: person.length, products: product.length, drops: drop.length };
  });
}
