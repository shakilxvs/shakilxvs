"use server";

import { ilike, or } from "drizzle-orm";
import { inquiries, jobs, logPosts, people, posts, projects, services } from "@/lib/db/schema";
import { requireAdmin } from "./context";

export type SearchHit = { kind: string; title: string; href: string };

/** Command-palette search across content titles and inquiries. Admin only. */
export async function searchAdmin(query: string): Promise<SearchHit[]> {
  const { db } = await requireAdmin();
  const q = String(query ?? "").trim().slice(0, 80);
  if (q.length < 2) return [];
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const [s, p, a, l, t, j, i] = await Promise.all([
    db.select({ id: services.id, t: services.name }).from(services).where(ilike(services.name, like)).limit(5),
    db.select({ id: projects.id, t: projects.title }).from(projects).where(or(ilike(projects.title, like), ilike(projects.client, like))).limit(5),
    db.select({ id: posts.id, t: posts.title }).from(posts).where(ilike(posts.title, like)).limit(5),
    db.select({ id: logPosts.id, t: logPosts.title }).from(logPosts).where(ilike(logPosts.title, like)).limit(5),
    db.select({ id: people.id, t: people.name }).from(people).where(ilike(people.name, like)).limit(5),
    db.select({ id: jobs.id, t: jobs.title }).from(jobs).where(ilike(jobs.title, like)).limit(5),
    db
      .select({ id: inquiries.id, t: inquiries.name, ref: inquiries.ref })
      .from(inquiries)
      .where(or(ilike(inquiries.name, like), ilike(inquiries.email, like), ilike(inquiries.ref, like), ilike(inquiries.company, like)))
      .limit(5),
  ]);
  return [
    ...s.map((r) => ({ kind: "Service", title: r.t, href: `/admin/services/${r.id}` })),
    ...p.map((r) => ({ kind: "Project", title: r.t, href: `/admin/projects/${r.id}` })),
    ...a.map((r) => ({ kind: "Insight", title: r.t, href: `/admin/posts/${r.id}` })),
    ...l.map((r) => ({ kind: "LogBook", title: r.t || "Untitled", href: `/admin/log/${r.id}` })),
    ...t.map((r) => ({ kind: "Team", title: r.t, href: `/admin/people/${r.id}` })),
    ...j.map((r) => ({ kind: "Role", title: r.t, href: `/admin/jobs/${r.id}` })),
    ...i.map((r) => ({ kind: `Inquiry ${r.ref}`, title: r.t, href: `/admin/inquiries/${r.id}` })),
  ];
}
